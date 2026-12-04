"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { statusLabel, timeLeft, multiplier, fmtX } from "@/components/MarketCard";
import { OddsChart, MarketImage, colorFor } from "@/components/Visuals";
import { oddsHistory } from "@/lib/history";
import { payUsdc, postJson, signText, shortAddr, explorerTx } from "@/lib/clientTx";
import { authMessage, fmtUsdc, memoFor, toUnits, MIN_BET, RESOLVE_GRACE_MS } from "@/lib/rules";
import { TREASURY_ADDRESS, CLUSTER } from "@/lib/publicConfig";

type Market = {
  id: string; creator: string; title: string; description: string; rules: string; options: string[];
  image_url: string; source_url: string; tweet_url: string; start_ts: string; end_ts: string;
  creator_fee_bps: number; status: string; winning_option: number | null; payout_pool: number;
  creator_fee: number; resolve_signatures: string[]; category?: string;
};
type Bet = { wallet: string; option_index: number; amount: number; is_seed: boolean; created_at: string; signature: string };
type Claim = { wallet: string; amount: number; status: string; signature: string | null };
type Data = { market: Market; bets: Bet[]; pools: number[]; totalPool: number; claims: Claim[] };

export default function MarketPage() {
  return <Suspense fallback={<main className="wrap" style={{ padding: 40 }}><p className="note">Loading...</p></main>}><MarketInner /></Suspense>;
}

function MarketInner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const { connection } = useConnection();
  const wallet = useWallet();
  const { setVisible } = useWalletModal();
  const [data, setData] = useState<Data | null>(null);
  const [option, setOption] = useState(Number(sp.get("o")) || 0);
  const [amount, setAmount] = useState("5");
  const [resolveChoice, setResolveChoice] = useState<string>("0");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/markets/${id}`, { cache: "no-store" });
    const d = await res.json();
    if (res.ok) setData(d); else setError(d.error);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <main className="wrap" style={{ padding: 40 }}>{error ? <p className="err">{error}</p> : <p className="note">Loading...</p>}</main>;
  const { market: m, bets, pools, totalPool, claims } = data;
  const me = wallet.publicKey?.toBase58() || "";
  const now = Date.now();
  const live = m.status === "open" && now >= Date.parse(m.start_ts) && now < Date.parse(m.end_ts);
  const ended = now >= Date.parse(m.end_ts);
  const s = statusLabel(m.status, m.end_ts);
  const feePct = m.creator_fee_bps / 100;

  const myBets = bets.filter((b) => b.wallet === me);
  const myByOpt = m.options.map((_, i) => myBets.filter((b) => b.option_index === i).reduce((a, b) => a + Number(b.amount), 0));
  const myTotal = myByOpt.reduce((a, b) => a + b, 0);
  const myClaim = claims.find((c) => c.wallet === me);
  let claimable = 0;
  if (m.status === "voided") claimable = myTotal;
  if (m.status === "resolved" && m.winning_option !== null && pools[m.winning_option] > 0)
    claimable = Math.floor((myByOpt[m.winning_option] * Number(m.payout_pool)) / pools[m.winning_option]);

  const betUnits = toUnits(Number(amount) || 0);
  const estPayout = betUnits > 0
    ? Math.floor(((myByOpt[option] + betUnits) / (pools[option] + betUnits)) * (totalPool + betUnits) * (1 - m.creator_fee_bps / 10_000))
    : 0;

  async function run(label: string, fn: () => Promise<string>) {
    setError(""); setDone(""); setBusy(label);
    try { setDone(await fn()); await load(); } catch (e) { setError((e as Error).message); }
    setBusy("");
  }

  const bet = () => run("Approve the bet in your wallet...", async () => {
    if (!wallet.publicKey) { setVisible(true); return ""; }
    if (betUnits < MIN_BET) throw new Error("Minimum bet is 1 USDC");
    const sig = await payUsdc(connection, wallet, [{ to: TREASURY_ADDRESS, amount: betUnits }], memoFor.bet(m.id, option));
    setBusy("Confirming your bet...");
    await postJson(`/api/markets/${m.id}/bet`, { signature: sig, option });
    return `Bet placed: ${fmtUsdc(betUnits)} USDC on "${m.options[option]}"`;
  });

  const resolve = () => run("Sign to confirm the result...", async () => {
    const label = resolveChoice === "void" ? "VOID (refund everyone)" : `"${m.options[Number(resolveChoice)]}"`;
    if (!confirm(`Resolve this market as ${label}? This cannot be undone.`)) return "";
    const ts = Date.now();
    const signature = await signText(wallet, authMessage.resolve(m.id, resolveChoice, ts));
    setBusy("Settling the market and paying your fee...");
    const r = await postJson<{ status: string; creatorTake?: number }>(`/api/markets/${m.id}/resolve`, { wallet: me, choice: resolveChoice, ts, signature }, 0);
    return r.status === "voided" ? "Market voided. Everyone can now claim a refund." : `Resolved. Your fee of ${fmtUsdc(r.creatorTake || 0)} USDC was sent to your wallet.`;
  });

  const claim = () => run("Sign to cash out...", async () => {
    const ts = Date.now();
    const signature = await signText(wallet, authMessage.claim(m.id, ts));
    setBusy("Sending your USDC...");
    const r = await postJson<{ amount: number }>(`/api/markets/${m.id}/claim`, { wallet: me, ts, signature }, 0);
    return `${fmtUsdc(r.amount)} USDC sent to your wallet.`;
  });

  const bettors = new Set(bets.map((b) => b.wallet)).size;

  return (
    <main className="wrap">
      <div className="layout">
        <div>
          <div className="panel">
            <div className="panel-body">
              <div className="mhead">
                <MarketImage src={m.image_url} category={m.category} seed={m.id} className="thumb lg" />
                <div style={{ minWidth: 0 }}>
                  <div className="f-meta"><span className={`pill ${s.cls}`}><i />{s.cls === "open" ? `${timeLeft(m.end_ts)} left` : s.text}</span>{m.category && <span className="cat">{m.category}</span>}</div>
                  <h1 className="page-title" style={{ marginTop: 6 }}>{m.title}</h1>
                </div>
              </div>
              <div className="legend">
                {m.options.map((o, i) => <span key={i}><i style={{ background: colorFor(m.options, i) }} />{o} <b>{totalPool ? Math.round((pools[i] / totalPool) * 100) : 0}%</b></span>)}
              </div>
              <OddsChart history={oddsHistory(m.options.length, bets)} options={m.options} height={250} />
            </div>
            <div>
              {m.options.map((o, i) => {
                const pct = totalPool ? Math.round((pools[i] / totalPool) * 100) : 0;
                const x = multiplier({ pools, total_pool: totalPool, creator_fee_bps: m.creator_fee_bps }, i);
                return (
                  <div key={i} className={`orow${m.winning_option === i ? " win" : ""}`}>
                    <span className="dotc" style={{ background: colorFor(m.options, i) }} />
                    <div style={{ minWidth: 0 }}><div className="nm">{m.winning_option === i ? "Won: " : ""}{o}</div><div className="sub">{fmtUsdc(pools[i])} USDC staked</div></div>
                    <div className="pc" style={{ color: colorFor(m.options, i) }}>{pct}%</div>
                    <div className="ob">
                      {live ? <button className={`btn small ${option === i ? "" : "ghost"}`} onClick={() => { setOption(i); document.getElementById("betbox")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>Bet {o.length > 10 ? "" : o} {fmtX(x) && `· ${fmtX(x)}`}</button> : <span className="note">{fmtX(x) ? `${fmtX(x)} payout` : ""}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mstats">
              <div><div className="stat-k">Pot</div><div className="stat-v">{fmtUsdc(totalPool)}<small>USDC</small></div></div>
              <div><div className="stat-k">Bettors</div><div className="stat-v">{bettors}</div></div>
              <div><div className="stat-k">Creator fee</div><div className="stat-v">{feePct}%</div></div>
              <div><div className="stat-k">{ended ? "Closed" : "Closes"}</div><div className="stat-v" style={{ fontSize: 15, paddingTop: 4 }}>{new Date(m.end_ts).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div></div>
            </div>
          </div>

          {(m.description || m.rules) && (
            <div className="panel" style={{ marginTop: 14 }}>
              {m.description && (<><div className="panel-head"><h3>About this market</h3></div><div className="panel-body prose"><p>{m.description}</p></div></>)}
              {m.rules && (<><div className="panel-head" style={{ borderTop: m.description ? "1px solid var(--line-soft)" : 0 }}><h3>Resolution rules</h3></div><div className="panel-body prose"><p>{m.rules}</p></div></>)}
            </div>
          )}

          <div className="panel" style={{ marginTop: 14 }}>
            <div className="panel-head"><h3>Details</h3></div>
            <div className="panel-body">
              <dl className="kv">
                <dt>Creator</dt><dd><a href={`https://solscan.io/account/${m.creator}`} target="_blank">{shortAddr(m.creator)}</a></dd>
                <dt>Betting opens</dt><dd>{new Date(m.start_ts).toLocaleString()}</dd>
                <dt>Betting closes</dt><dd>{new Date(m.end_ts).toLocaleString()}</dd>
                {m.source_url && (<><dt>Resolution source</dt><dd><a href={m.source_url} target="_blank">{new URL(m.source_url).hostname}</a></dd></>)}
                {m.tweet_url && (<><dt>Original post</dt><dd><a href={m.tweet_url} target="_blank">View on X</a></dd></>)}
                {m.status === "open" && <><dt>Refund deadline</dt><dd>Voided with full refunds if not resolved by {new Date(Date.parse(m.end_ts) + RESOLVE_GRACE_MS).toLocaleDateString()}</dd></>}
              </dl>
            </div>
          </div>

          <div className="panel activity" style={{ marginTop: 14 }}>
            <div className="panel-head"><h3>Activity</h3><span className="note">{bets.length} transactions</span></div>
            {[...bets].reverse().slice(0, 30).map((b, i) => (
              <div className="r" key={i}>
                <span><a href={`https://solscan.io/account/${b.wallet}`} target="_blank" style={{ color: "var(--text-2)" }}>{shortAddr(b.wallet)}</a> {b.is_seed ? "seeded" : "bet on"} <b style={{ color: colorFor(m.options, b.option_index) }}>{m.options[b.option_index]}</b></span>
                <a href={explorerTx(b.signature, CLUSTER)} target="_blank" className="money">{fmtUsdc(Number(b.amount))} USDC</a>
              </div>
            ))}
          </div>
        </div>

        <aside>
          {live && (
            <div className="panel" id="betbox">
              <div className="panel-head"><h3>Place a bet</h3><span className="note">USDC</span></div>
              <div className="panel-body">
                <div className="choices">
                  {m.options.map((o, i) => (
                    <button key={i} className={option === i ? "on" : ""} style={{ ["--c" as string]: colorFor(m.options, i) }} onClick={() => setOption(i)}>
                      <span>{o}</span><span className="pct">{totalPool ? Math.round((pools[i] / totalPool) * 100) : 0}%</span>
                    </button>
                  ))}
                </div>
                <label className="lbl" style={{ marginTop: 6 }}>Amount</label>
                <input className="field" type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <div className="summary">
                  <div><span>You bet</span><span>{fmtUsdc(betUnits)} USDC</span></div>
                  <div className="total"><span>Payout if {m.options[option]} wins</span><span>{fmtUsdc(estPayout)} USDC</span></div>
                </div>
                <p className="note" style={{ marginTop: 8 }}>Estimate at current odds. The final payout depends on the pot when betting closes.</p>
                <button className="btn block" style={{ marginTop: 12 }} onClick={bet} disabled={!!busy}>
                  {wallet.publicKey ? `Bet ${amount || 0} USDC on ${m.options[option]}` : "Connect wallet to bet"}
                </button>
              </div>
            </div>
          )}

          {m.status === "open" && !live && !ended && <div className="panel"><div className="panel-body note">Betting opens {new Date(m.start_ts).toLocaleString()}.</div></div>}

          {m.status === "open" && ended && me === m.creator && (
            <div className="panel">
              <div className="panel-head"><h3>Resolve this market</h3></div>
              <div className="panel-body">
                <p className="note" style={{ marginTop: 0 }}>Pick the outcome that happened. Your {feePct}% fee is paid immediately, then winners can cash out.</p>
                <select className="field" value={resolveChoice} onChange={(e) => setResolveChoice(e.target.value)}>
                  {m.options.map((o, i) => <option key={i} value={String(i)}>{o}</option>)}
                  <option value="void">Void the market and refund everyone</option>
                </select>
                <button className="btn block" style={{ marginTop: 12 }} onClick={resolve} disabled={!!busy}>Resolve market</button>
              </div>
            </div>
          )}
          {m.status === "open" && ended && me !== m.creator && (
            <div className="panel"><div className="panel-body note">Betting has closed. The creator resolves this market next. If they don&apos;t by {new Date(Date.parse(m.end_ts) + RESOLVE_GRACE_MS).toLocaleDateString()}, everyone is refunded.</div></div>
          )}

          {me && myTotal > 0 && (
            <div className="panel">
              <div className="panel-head"><h3>Your position</h3></div>
              <div className="panel-body">
                {m.options.map((o, i) => myByOpt[i] > 0 && <div key={i} className="summary" style={{ margin: "0 0 6px", padding: "10px 14px" }}><div style={{ margin: 0 }}><span>{o}</span><span>{fmtUsdc(myByOpt[i])} USDC</span></div></div>)}
                {(m.status === "resolved" || m.status === "voided") && (
                  myClaim ? (
                    <p className="success">{myClaim.status === "paid" ? `Cashed out ${fmtUsdc(Number(myClaim.amount))} USDC` : "Payout processing"}
                      {myClaim.signature && <> · <a href={explorerTx(myClaim.signature, CLUSTER)} target="_blank">View transaction</a></>}</p>
                  ) : claimable > 0 ? (
                    <button className="btn block" style={{ marginTop: 8 }} onClick={claim} disabled={!!busy}>Cash out {fmtUsdc(claimable)} USDC</button>
                  ) : <p className="note">This position didn&apos;t win.</p>
                )}
              </div>
            </div>
          )}

          {busy && <p className="success">{busy}</p>}
          {done && <p className="success">{done}</p>}
          {error && <p className="err">{error}</p>}
        </aside>
        {live && (
          <div className="mbar">
            <div className="mbar-info"><span className="note">Betting on</span><b style={{ color: colorFor(m.options, option) }}>{m.options[option]}</b></div>
            <button className="btn" onClick={() => document.getElementById("betbox")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Place a bet</button>
          </div>
        )}
      </div>
    </main>
  );
}
