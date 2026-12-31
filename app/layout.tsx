import type { Metadata } from "next";
import type { ReactNode } from "react";
import WalletContextProvider from "../components/WalletContextProvider";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "RelayPad | Smart-Money Solana Launchpad",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <WalletContextProvider>{children}</WalletContextProvider>
      </body>
    </html>
  );
}