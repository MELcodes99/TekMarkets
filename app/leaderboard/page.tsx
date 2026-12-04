"use client";
import { useEffect, useState } from "react";
import { shortAddr } from "@/lib/clientTx";
import { fmtUsdc } from "@/lib/rules";

type Creator = { wallet: string; markets: number; volume: number; earned: number };
type Trader = { wallet: string; bets: number; volume: number; won: number };

export default function LeaderboardPage() {
  const [data, setData] = useState<{ creators: Creator[]; traders: Trader[] } | null>(null);
  const [tab, setTab] = useState<"creators" | "traders">("creators");
  useEffect(() => { fetch("/api/leaderboard").then((r) => r.json()).then(setData).catch(() => setData({ creators: [], traders: [] })); }, []);
  const solscan = (w: string) => `https://solscan.io/account/${w}`;

  return (
    <main className="wrap" style={{ padding: "34px 24px 70px" }}>
      <h1 className="page-title">Leaderboard</h1>
      <p className="page-sub">The creators drawing the biggest pots and the traders putting the most USDC to work.</p>
      <div className="section-head">
        <div className="seg">
          <button className={tab === "creators" ? "on" : ""} onClick={() => setTab("creators")}>Creators</button>
          <button className={tab === "traders" ? "on" : ""} onClick={() => setTab("traders")}>Traders</button>
        </div>
      </div>
      {data === null ? <div className="empty">Loading leaderboard</div> : (
        <div className="panel" style={{ overflow: "hidden" }}>
          <table className="table">
            {tab === "creators" ? (
              <>
                <thead><tr><th className="rank">#</th><th>Wallet</th><th className="r hide-sm">Markets</th><th className="r">Pot volume</th><th className="r hide-sm">Fees earned</th></tr></thead>
                <tbody>
                  {data.creators.length === 0 && <tr><td colSpan={5} className="muted" style={{ textAlign: "center", padding: 30 }}>No creators yet.</td></tr>}
                  {data.creators.map((c, i) => (
                    <tr key={c.wallet}><td className="rank num">{i + 1}</td><td><a href={solscan(c.wallet)} target="_blank">{shortAddr(c.wallet)}</a></td><td className="r num hide-sm">{c.markets}</td><td className="r money">{fmtUsdc(c.volume)} <span className="muted">USDC</span></td><td className="r money hide-sm">{fmtUsdc(c.earned)}</td></tr>
                  ))}
                </tbody>
              </>
            ) : (
              <>
                <thead><tr><th className="rank">#</th><th>Wallet</th><th className="r hide-sm">Bets</th><th className="r">Volume</th><th className="r hide-sm">Cashed out</th></tr></thead>
                <tbody>
                  {data.traders.length === 0 && <tr><td colSpan={5} className="muted" style={{ textAlign: "center", padding: 30 }}>No traders yet.</td></tr>}
                  {data.traders.map((t, i) => (
                    <tr key={t.wallet}><td className="rank num">{i + 1}</td><td><a href={solscan(t.wallet)} target="_blank">{shortAddr(t.wallet)}</a></td><td className="r num hide-sm">{t.bets}</td><td className="r money">{fmtUsdc(t.volume)} <span className="muted">USDC</span></td><td className="r money hide-sm">{fmtUsdc(t.won)}</td></tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
        </div>
      )}
    </main>
  );
}
