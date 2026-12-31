import { Connection, Keypair, PublicKey, VersionedTransaction } from "@solana/web3.js";

export interface LaunchInput {
  name: string;
  symbol: string;
  description: string;
  image: File;
  devBuySol: number;
  twitter?: string;
}

interface LaunchArgs {
  connection: Connection;
  publicKey: PublicKey;
  signTransaction: (tx: VersionedTransaction) => Promise<VersionedTransaction>;
  input: LaunchInput;
  onStatus?: (status: string) => void;
}

export interface LaunchResult {
  mint: string;
  signature: string;
  confirmed: boolean;
}

async function uploadMetadata(input: LaunchInput): Promise<string> {
  const body = new FormData();
  body.append("file", input.image);
  for (const key of ["name", "symbol", "description", "twitter"] as const) {
    body.append(key, input[key] ?? "");
  }
  const res = await fetch("/api/metadata", { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.metadataUri) {
    throw new Error(data.error ?? `Metadata upload failed (${res.status})`);
  }
  return data.metadataUri;
}

export async function launchToken({
  connection, publicKey, signTransaction, input, onStatus,
}: LaunchArgs): Promise<LaunchResult> {
  if (!Number.isFinite(input.devBuySol) || input.devBuySol < 0) {
    throw new Error("Dev buy must be 0 or more SOL");
  }

  onStatus?.("Uploading image and metadata");
  const uri = await uploadMetadata(input);
  const mint = await Keypair.generate();

  onStatus?.("Building transaction");
  const res = await fetch("https://pumpportal.fun/api/trade-local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      publicKey: publicKey.toBase58(),
      action: "create",
      tokenMetadata: { name: input.name, symbol: input.symbol, uri },
      mint: mint.publicKey.toBase58(),
      denominatedInSol: "true",
      amount: input.devBuySol,
      slippage: 10,
      priorityFee: 0.0005,
      pool: "pump",
    }),
  });
  if (!res.ok) throw new Error(`PumpPortal error ${res.status}: ${await res.text()}`);

  const tx = VersionedTransaction.deserialize(new Uint8Array(await res.arrayBuffer()));

  // A third party built this, so check who pays and who signs before prompting.
  const { header, staticAccountKeys } = tx.message;
  const signers = staticAccountKeys.slice(0, header.numRequiredSignatures);
  if (
    signers.length !== 2 ||
    !signers[0].equals(publicKey) ||
    !signers[1].equals(mint.publicKey)
  ) {
    throw new Error("Unexpected signers in transaction. Launch stopped.");
  }

  const simulation = await connection.simulateTransaction(tx, { sigVerify: false });
  if (simulation.value.err) {
    console.error(simulation.value.logs);
    throw new Error("Simulation failed. Check your SOL balance and the console logs.");
  }

  onStatus?.("Approve in your wallet");
  // Wallet signs first, then the mint key (the order Phantom prefers).
  const signed = await signTransaction(tx);
  await signed.sign([mint]);

  onStatus?.("Sending");
  const signature = await connection.sendRawTransaction(signed.serialize(), { maxRetries: BigInt(3) });

  onStatus?.("Confirming");
  const result = { mint: mint.publicKey.toBase58(), signature, confirmed: false };
  for (let i = 0; i < 45; i++) {
    const { value } = await connection
      .getSignatureStatuses([signature])
      .catch(() => ({ value: [null] }));
    const status = value[0];
    if (status?.err) throw new Error(`Transaction failed: https://solscan.io/tx/${signature}`);
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") {
      return { ...result, confirmed: true };
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return result; // Sent but unconfirmed: check Solscan before retrying.
}