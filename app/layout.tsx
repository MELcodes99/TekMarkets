import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "./globals.css";
import Providers from "@/components/Providers";
import WalletButton from "@/components/WalletButton";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: "TekMarkets: prediction markets from any post",
  description: "Turn any post on X into a prediction market. Bet and cash out in USDC on Solana.",
  icons: { icon: "/logo.svg" },
};

const cluster = process.env.NEXT_PUBLIC_CLUSTER || "mainnet-beta";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <header className="top">
            <div className="wrap">
              <Link href="/" className="logo"><img src="/logo.svg" alt="" />TekMarkets</Link>
              <Suspense fallback={<nav className="links" />}><Nav /></Suspense>
              <div className="right">
                <span className="net"><i /> {cluster === "mainnet-beta" ? "Solana mainnet" : `Solana ${cluster}`}</span>
                <WalletButton />
              </div>
            </div>
            <Suspense fallback={null}><Nav mobile /></Suspense>
          </header>
          {children}
          <footer className="foot">
            <div className="wrap">
              <Link href="/" className="logo" style={{ fontSize: 15 }}><img src="/logo.svg" alt="" style={{ width: 22 }} />TekMarkets</Link>
              <nav>
                <Link href="/markets">Markets</Link>
                <Link href="/how-it-works">Fees and rules</Link>
                <Link href="/leaderboard">Leaderboard</Link>
              </nav>
              <span>Markets settle in USDC on Solana</span>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
