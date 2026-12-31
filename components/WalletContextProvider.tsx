"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import type { WalletError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";

const FALLBACK_RPC = ["https://", "api.mainnet-beta", ".solana.com"].join("");

// Empty on purpose: Wallet Standard wallets register themselves.
const wallets: never[] = [];

export default function WalletContextProvider({ children }: { children: ReactNode }) {
  const endpoint = useMemo(() => {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/api/rpc`;
    }
    return FALLBACK_RPC;
  }, []);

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
