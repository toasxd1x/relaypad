import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { createClient } from "@supabase/supabase-js";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
  LAMPORTS_PER_SOL,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";

// 1. Initialize Helius RPC & Supabase Admin Client
const RPC_URL = process.env.NEXT_PUBLIC_HELIUS_RPC_URL;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!RPC_URL || !SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing Helius or Supabase keys in .env.local");
  process.exit(1);
}

const connection = new Connection(RPC_URL, "confirmed");
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// 2. Engine Config (Add your dedicated Treasury Hot Wallet & $RELAY Mint in .env.local when ready)
const ENGINE_PRIVATE_KEY = process.env.ENGINE_WALLET_PRIVATE_KEY || "";
const TEAM_WALLET_ADDRESS = process.env.TEAM_WALLET_ADDRESS || "";
const RELAY_MINT_ADDRESS = process.env.NEXT_PUBLIC_RELAY_MINT_ADDRESS || "";
const MIN_CLAIM_THRESHOLD_SOL = 0.05; // Minimum SOL needed to trigger a 15/35/50 split

// 3. Fetch Top $RELAY Holders via Helius RPC
async function getRelayHolders() {
  if (!RELAY_MINT_ADDRESS) return [];
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "relay-holders",
      method: "getTokenAccounts",
      params: { mint: RELAY_MINT_ADDRESS, limit: 100 },
    }),
  });
  const data = await res.json();
  const accounts = data?.result?.token_accounts || [];
  const validHolders = accounts
    .filter((acc) => Number(acc.amount) > 0 && acc.owner !== TEAM_WALLET_ADDRESS)
    .map((acc) => ({ owner: acc.owner, amount: Number(acc.amount) }));

  const totalSupplyHeld = validHolders.reduce((sum, h) => sum + h.amount, 0);
  return validHolders.map((h) => ({
    owner: h.owner,
    share: totalSupplyHeld > 0 ? h.amount / totalSupplyHeld : 0,
  }));
}

// 4. Claim Pump.fun Creator Fees via PumpPortal
async function claimCreatorFees(engineKeypair) {
  try {
    const res = await fetch("https://pumpportal.fun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        publicKey: engineKeypair.publicKey.toBase58(),
        action: "collectCreatorFee",
        priorityFee: 0.0005,
      }),
    });
    if (!res.ok) return 0;

    const beforeBal = await connection.getBalance(engineKeypair.publicKey);
    const txBytes = new Uint8Array(await res.arrayBuffer());
    const tx = VersionedTransaction.deserialize(txBytes);
    tx.sign([engineKeypair]);

    const sig = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    await connection.confirmTransaction(sig, "confirmed");

    const afterBal = await connection.getBalance(engineKeypair.publicKey);
    const claimedSol = Math.max(0, (afterBal - beforeBal) / LAMPORTS_PER_SOL);
    if (claimedSol > 0) {
      console.log(`Claimed ${claimedSol.toFixed(4)} SOL creator fees | Tx: ${sig}`);
    }
    return claimedSol;
  } catch (err) {
    console.error("Creator fee claim skipped:", err.message);
    return 0;
  }
}

// 5. Auto-Buy 3/3 Smart-Money Token via PumpPortal (50% Pool)
async function autoBuySmartMoneyToken(engineKeypair, tokenMint, solAmount) {
  const res = await fetch("https://pumpportal.fun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      publicKey: engineKeypair.publicKey.toBase58(),
      action: "buy",
      mint: tokenMint,
      denominatedInSol: "true",
      amount: Number(solAmount.toFixed(4)),
      slippage: 15,
      priorityFee: 0.0005,
      pool: "pump",
    }),
  });
  if (!res.ok) throw new Error(`PumpPortal buy failed: ${res.status}`);

  const txBytes = new Uint8Array(await res.arrayBuffer());
  const tx = VersionedTransaction.deserialize(txBytes);
  tx.sign([engineKeypair]);

  const sig = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  await connection.confirmTransaction(sig, "confirmed");
  console.log(`Auto-bought ${solAmount.toFixed(4)} SOL of ${tokenMint} | Tx: ${sig}`);
  return sig;
}

// 6. Execute 15% Team / 35% SOL / 50% Smart-Money Mirror Split
async function executePayoutCycle() {
  if (!ENGINE_PRIVATE_KEY || !TEAM_WALLET_ADDRESS) {
    console.log("Waiting for ENGINE_WALLET_PRIVATE_KEY & TEAM_WALLET_ADDRESS in .env.local...");
    return;
  }

  const engineKeypair = Keypair.fromSecretKey(bs58.decode(ENGINE_PRIVATE_KEY));
  await claimCreatorFees(engineKeypair);

  const balanceLamports = await connection.getBalance(engineKeypair.publicKey);
  const availableSol = balanceLamports / LAMPORTS_PER_SOL - 0.015; // Keep 0.015 SOL gas reserve

  if (availableSol < MIN_CLAIM_THRESHOLD_SOL) {
    console.log(`Treasury balance (${Math.max(0, availableSol).toFixed(4)} SOL) below ${MIN_CLAIM_THRESHOLD_SOL} SOL threshold.`);
    return;
  }

  const teamSol = availableSol * 0.15;
  const blueChipSol = availableSol * 0.35;
  const mirrorSol = availableSol * 0.50;

  // A. Send 15% Team Split
  const teamTx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: engineKeypair.publicKey,
      toPubkey: new PublicKey(TEAM_WALLET_ADDRESS),
      lamports: Math.floor(teamSol * LAMPORTS_PER_SOL),
    })
  );
  const teamSig = await sendAndConfirmTransaction(connection, teamTx, [engineKeypair]);
  await supabase.from("sol_distributions").insert({
    recipient_wallet: TEAM_WALLET_ADDRESS,
    sol_amount: Number(teamSol.toFixed(4)),
    split_type: "15% Team",
    tx_signature: teamSig,
  });

  // B. Distribute 35% Liquid SOL Blue-Chip Pool to Top $RELAY Holders
  const holders = await getRelayHolders();
  for (const holder of holders.slice(0, 25)) {
    const payout = blueChipSol * holder.share;
    if (payout < 0.001) continue;

    const solTx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: engineKeypair.publicKey,
        toPubkey: new PublicKey(holder.owner),
        lamports: Math.floor(payout * LAMPORTS_PER_SOL),
      })
    );
    const sig = await sendAndConfirmTransaction(connection, solTx, [engineKeypair]);
    await supabase.from("sol_distributions").insert({
      recipient_wallet: holder.owner,
      sol_amount: Number(payout.toFixed(4)),
      split_type: "35% Blue-Chip SOL",
      tx_signature: sig,
    });
  }

  // C. 50% Smart-Money Mirror Auto-Buy on Latest 3/3 Signal
  const { data: topSignal } = await supabase
    .from("signals")
    .select("*")
    .gte("wallet_entries", 3)
    .eq("auto_buy_status", "ready")
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (topSignal) {
    const buySig = await autoBuySmartMoneyToken(engineKeypair, topSignal.token_mint, mirrorSol);
    await supabase
      .from("signals")
      .update({ auto_buy_status: "executed" })
      .eq("id", topSignal.id);

    await supabase.from("token_airdrops").insert({
      recipient_wallet: holders[0]?.owner || TEAM_WALLET_ADDRESS,
      token_mint: topSignal.token_mint,
      token_symbol: topSignal.token_symbol,
      token_amount: 0,
      tx_signature: buySig,
    });
  }

  console.log(`Completed 15/35/50 cycle for ${availableSol.toFixed(4)} SOL!`);
}

// Run every 5 minutes
console.log("RelayPad 15/35/50 Smart-Money Mirror Engine started...");
executePayoutCycle();
setInterval(executePayoutCycle, 5 * 60 * 1000);
