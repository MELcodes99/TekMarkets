// Values safe to expose in the browser.
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://api.mainnet-beta.solana.com";
export const USDC_MINT =
  process.env.NEXT_PUBLIC_USDC_MINT || "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const TREASURY_ADDRESS = process.env.NEXT_PUBLIC_TREASURY_ADDRESS || "";
export const FEE_WALLET_ADDRESS = process.env.NEXT_PUBLIC_FEE_WALLET_ADDRESS || "";
export const CLUSTER = process.env.NEXT_PUBLIC_CLUSTER || "mainnet-beta";
