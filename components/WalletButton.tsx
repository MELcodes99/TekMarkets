"use client";
import dynamic from "next/dynamic";
// Loaded on the client only to avoid hydration mismatches.
export default dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false }
);
