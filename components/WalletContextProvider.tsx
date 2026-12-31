"use client";

import { useCallback, type ReactNode } from "react";
import type { WalletError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";

const endpoint = process.env.NEXT_PUBLIC_HELIUS_RPC_URL;
// Empty on purpose: Wallet Standard wallets register themselves.
const wallets: never[] = [];

export default function WalletContextProvider({ children }: { children: ReactNode }) {
  if (!endpoint) throw new Error("NEXT_PUBLIC_HELIUS_RPC_URL is not set");

  const onError = useCallback((error: WalletError) => {
    console.error("Wallet error:", error.name, error.message);
  }, []);

  return (
    <ConnectionProvider endpoint={endpoint} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} onError={onError} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}