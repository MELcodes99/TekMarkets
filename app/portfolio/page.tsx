"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Thumb, statusLabel, timeLeft } from "@/components/MarketCard";
import { postJson, signText, explorerTx } from "@/lib/clientTx";
import { authMessage, fmtUsdc } from "@/lib/rules";
import { CLUSTER } from "@/lib/publicConfig";

type Row = {
  market: { id: string; title: string; image_url: string; options: string[]; status: string; end_ts: string; winning_option: number | null; creator_fee_bps: number; creator_fee: number };
  pools: number[]; total_pool: number; mine: number[]; staked: number; claimable: number;
  claim: { amount: number; status: string; signature: string | null } | null;
};

export default function PortfolioPage() {
  const wallet = useWallet();
  const { setVisible } = useWalletModal();
  const me = wallet.publicKey?.toBase58() || "";
  const [data, setData] = useState<{ positions: Row[]; created: Row[] } | null>(null);
  const [tab, setTab] = useState<"positions" | "created">("positions");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!me) return setData(null);
    const res = await fetch(`/api/portfolio?wallet=${me}`, { cache: "no-store" });
    const d = await res.json();
    if (res.ok) setData(d); else setError(d.error);
  }, [me]);
  useEffect(() => { load(); }, [load]);

  async function cashOut(r: Row) {
    setError(""); setMsg(""); setBusy(r.market.id);
    try {
      const ts = Date.now();
      const signature = await signText(wallet, authMessage.claim(r.market.id, ts));
      const out = await postJson<{ amount: number }>(`/api/markets/${r.market.id}/claim`, { wallet: me, ts, signature }, 0);
      setMsg(`Cashed out ${fmtUsdc(out.amount)} USDC to your wallet.`);
      await load();
    } catch (e) { setError((e as Error).message); }
    setBusy("");
  }

  if (!me) {
    return (
      <main className="wrap" style={{ padding: "34px 24px 70px" }}>
        <h1 className="page-title">Portfolio</h1>
        <p className="page-sub">Your bets, winnings and the markets you created, all in one place.</p>
        <div className="empty"><b>Connect your wallet to see your portfolio</b><div style={{ marginTop: 14 }}><button className="btn" onClick={() => setVisible(true)}>Connect wallet</button></div></div>
      </main>
    );
  }

  const positions = data?.positions || [];
  const created = data?.created || [];
  const staked = positions.filter((p) => p.market.status === "open").reduce((s, p) => s + p.staked, 0);
  const claimable = positions.reduce((s, p) => s + p.claimable, 0);
  const won = positions.reduce((s, p) => s + (p.claim?.status === "paid" ? Number(p.claim.amount) : 0), 0);
  const earned = created.reduce((s, c) => s + (c.market.status === "resolved" ? c.market.creator_fee : 0), 0);
  const rows = tab === "positions" ? positions : created;

  return (
    <main className="wrap" style={{ padding: "34px 24px 70px" }}>
      <h1 className="page-title">Portfolio</h1>
      <p className="page-sub">Your bets, winnings and the markets you created.</p>

      <div className="statband">
        <div><div className="stat-k">In open markets</div><div className="stat-v">{fmtUsdc(staked)}<small>USDC</small></div></div>
        <div><div className="stat-k">Ready to cash out</div><div className="stat-v" style={{ color: claimable ? "var(--teal)" : undefined }}>{fmtUsdc(claimable)}<small>USDC</small></div></div>
        <div><div className="stat-k">Cashed out</div><div className="stat-v">{fmtUsdc(won)}<small>USDC</small></div></div>
        <div><div className="stat-k">Creator earnings</div><div className="stat-v">{fmtUsdc(earned)}<small>USDC</small></div></div>
      </div>

      <div className="section">
        <div className="section-head">
          <div className="seg">
            <button className={tab === "positions" ? "on" : ""} onClick={() => setTab("positions")}>My bets ({positions.length})</button>
            <button className={tab === "created" ? "on" : ""} onClick={() => setTab("created")}>Created ({created.length})</button>
          </div>
          {msg && <span className="success" style={{ margin: 0 }}>{msg}</span>}
          {error && <span className="err" style={{ margin: 0 }}>{error}</span>}
        </div>

        {data === null ? <div className="empty">Loading your portfolio</div>
          : rows.length === 0 ? <div className="empty"><b>{tab === "positions" ? "No bets yet" : "You haven't created a market yet"}</b>{tab === "positions" ? <>Find a market on the <Link href="/markets" style={{ color: "var(--blue-hi)" }}>markets page</Link>.</> : <>Turn a post into one on the <Link href="/create" style={{ color: "var(--blue-hi)" }}>create page</Link>.</>}</div>
          : (
          <div className="panel" style={{ overflow: "hidden" }}>
            <table className="table">
              <thead><tr><th>Market</th><th className="hide-sm">{tab === "positions" ? "Your stake" : "Your fee"}</th><th className="r">Pot</th><th className="r">{tab === "positions" ? "Result" : "Status"}</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const s = statusLabel(r.market.status, r.market.end_ts);
                  const stakeText = r.market.options.map((o, i) => (r.mine[i] ? `${fmtUsdc(r.mine[i])} on ${o}` : "")).filter(Boolean).join(", ");
                  return (
                    <tr key={r.market.id}>
                      <td><Link href={`/market/${r.market.id}`} className="mkt"><Thumb src={r.market.image_url} /><span>{r.market.title}</span></Link></td>
                      <td className="hide-sm muted">{tab === "positions" ? stakeText : `${r.market.creator_fee_bps / 100}%${r.market.status === "resolved" ? `, earned ${fmtUsdc(r.market.creator_fee)} USDC` : ""}`}</td>
                      <td className="r money">{fmtUsdc(r.total_pool)}</td>
                      <td className="r">
                        {tab === "positions" && r.claimable > 0 ? (
                          <button className="btn small" disabled={!!busy} onClick={() => cashOut(r)}>{busy === r.market.id ? "Sending" : `Cash out ${fmtUsdc(r.claimable)}`}</button>
                        ) : tab === "positions" && r.claim ? (
                          r.claim.signature ? <a href={explorerTx(r.claim.signature, CLUSTER)} target="_blank" className="pill resolved"><i />Paid {fmtUsdc(Number(r.claim.amount))}</a> : <span className="pill waiting"><i />Processing</span>
                        ) : r.market.status === "resolved" && tab === "positions" ? (
                          <span className="pill"><i />Lost</span>
                        ) : (
                          <span className={`pill ${s.cls}`}><i />{s.cls === "open" ? timeLeft(r.market.end_ts) : s.text}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
