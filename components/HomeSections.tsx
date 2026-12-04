"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MarketSummary, isLive, pctOf, timeLeft } from "./MarketCard";
import { MarketImage, colorFor } from "./Visuals";
import { shortAddr } from "@/lib/clientTx";
import { fmtUsdc, settlement, toUnits } from "@/lib/rules";

/* ---------- How it works: post to payout ---------- */
export function HowItWorks() {
  return (
    <section className="section">
      <div className="section-head"><h2 className="section-title">From a post to a payout</h2><Link className="more" href="/how-it-works">Full rules and fees</Link></div>
      <div className="flow">
        <div className="flow-step">
          <div className="flow-n">1</div>
          <h4>Paste a post</h4>
          <p>Drop any public link from X.</p>
          <div className="mini mini-post"><div className="mp-av" /><div><b>@orbitlabs</b><span>Mainnet goes live next Thursday.</span></div></div>
        </div>
        <div className="flow-step">
          <div className="flow-n">2</div>
          <h4>Pick a draft</h4>
          <p>The agent writes five markets with rules and dates.</p>
          <div className="mini mini-drafts">
            <div className="on">Will mainnet launch by Thursday?</div>
            <div>Will it slip past Friday?</div>
            <div>How many delays before launch?</div>
          </div>
        </div>
        <div className="flow-step">
          <div className="flow-n">3</div>
          <h4>Seed and share</h4>
          <p>Seed 5 USDC or more and set your fee.</p>
          <div className="mini mini-bets"><span className="y">Yes 64%</span><span className="n">No 36%</span></div>
        </div>
        <div className="flow-step">
          <div className="flow-n">4</div>
          <h4>Resolve and get paid</h4>
          <p>Pick the result. Your fee lands instantly, winners cash out.</p>
          <div className="mini mini-pay"><span>Creator fee</span><b>+49.50 USDC</b></div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Earnings calculator ---------- */
export function EarningsCalc() {
  const [pot, setPot] = useState(1000);
  const [fee, setFee] = useState(10);
  const s = settlement(toUnits(pot), Math.round(fee * 100));
  const share = s.payoutPool ? s.payoutPool / toUnits(pot) : 0;
  return (
    <section className="section">
      <div className="calc panel">
        <div className="calc-copy">
          <h2 className="section-title">What could your market earn?</h2>
          <p className="muted">Creators set their own fee, from 0% to 20% of the final pot. It&apos;s paid to your wallet the moment you resolve.</p>
          <label className="lbl">Final pot <span className="hint">{fmtUsdc(toUnits(pot))} USDC</span></label>
          <input type="range" min={50} max={20000} step={50} value={pot} onChange={(e) => setPot(Number(e.target.value))} aria-label="Final pot in USDC" />
          <label className="lbl">Your creator fee <span className="hint">{fee}%</span></label>
          <input type="range" min={0} max={20} step={0.5} value={fee} onChange={(e) => setFee(Number(e.target.value))} aria-label="Creator fee percent" />
        </div>
        <div className="calc-out">
          <div className="calc-big"><span>You earn</span><b className="money">{fmtUsdc(s.creatorTake)}</b><em>USDC</em></div>
          <div className="calc-split">
            <div className="split-bar">
              <div style={{ width: `${share * 100}%`, background: "var(--teal)" }} />
              <div style={{ width: `${(s.creatorTake / toUnits(pot)) * 100}%`, background: "var(--blue-hi)" }} />
              <div style={{ width: `${Math.max(0.6, (s.platformCut / toUnits(pot)) * 100)}%`, background: "var(--violet)" }} />
            </div>
            <div className="split-legend">
              <span><i style={{ background: "var(--teal)" }} />Winners <b className="money">{fmtUsdc(s.payoutPool)}</b></span>
              <span><i style={{ background: "var(--blue-hi)" }} />You <b className="money">{fmtUsdc(s.creatorTake)}</b></span>
              <span><i style={{ background: "var(--violet)" }} />Platform <b className="money">{fmtUsdc(s.platformCut)}</b></span>
            </div>
          </div>
          <Link href="/create" className="btn block" style={{ marginTop: 18 }}>Create a market</Link>
        </div>
      </div>
    </section>
  );
}

/* ---------- Ending soon strip ---------- */
export function EndingSoon({ markets }: { markets: MarketSummary[] }) {
  const list = markets.filter(isLive).sort((a, b) => Date.parse(a.end_ts) - Date.parse(b.end_ts)).slice(0, 6);
  if (list.length === 0) return null;
  return (
    <section className="section">
      <div className="section-head"><h2 className="section-title">Closing soon</h2><span className="note">Last chance to get in</span></div>
      <div className="strip">
        {list.map((m) => {
          const lead = m.pools.indexOf(Math.max(...m.pools));
          return (
            <Link key={m.id} href={`/market/${m.id}`} className="strip-card">
              <div className="sc-top"><MarketImage src={m.image_url} category={m.category} seed={m.id} className="thumb sm" /><span className="sc-time">{timeLeft(m.end_ts)}</span></div>
              <div className="sc-title">{m.title}</div>
              <div className="sc-lead"><span style={{ color: colorFor(m.options, lead) }}>{Math.round(pctOf(m, lead))}%</span> {m.options[lead]}</div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- Leaderboard preview ---------- */
type Creator = { wallet: string; markets: number; volume: number; earned: number };
type Trader = { wallet: string; bets: number; volume: number; won: number };

export function TopPeople() {
  const [d, setD] = useState<{ creators: Creator[]; traders: Trader[] } | null>(null);
  useEffect(() => { fetch("/api/leaderboard").then((r) => r.json()).then(setD).catch(() => setD({ creators: [], traders: [] })); }, []);
  const Board = ({ title, rows, metric }: { title: string; rows: { wallet: string; a: string; b: number }[]; metric: string }) => (
    <div className="panel">
      <div className="panel-head"><h3>{title}</h3><Link href="/leaderboard" className="note">See all</Link></div>
      {rows.length === 0 ? <div className="note" style={{ padding: 18 }}>No one here yet. This spot is open.</div> : rows.map((r, i) => (
        <div className="lb-row" key={r.wallet}>
          <span className={`lb-rank r${i + 1}`}>{i + 1}</span>
          <span className="lb-av" style={{ background: `hsl(${[...r.wallet].reduce((x, c) => x + c.charCodeAt(0), 0) % 360} 55% 42%)` }} />
          <div className="lb-main"><b>{shortAddr(r.wallet)}</b><span className="note">{r.a}</span></div>
          <span className="lb-val money">{fmtUsdc(r.b)} <span className="muted">{metric}</span></span>
        </div>
      ))}
    </div>
  );
  return (
    <section className="section">
      <div className="section-head"><h2 className="section-title">Top of the board</h2></div>
      <div className="two-col">
        <Board title="Top creators" metric="vol" rows={(d?.creators || []).slice(0, 5).map((c) => ({ wallet: c.wallet, a: `${c.markets} market${c.markets === 1 ? "" : "s"}`, b: c.volume }))} />
        <Board title="Top traders" metric="bet" rows={(d?.traders || []).slice(0, 5).map((t) => ({ wallet: t.wallet, a: `${t.bets} bet${t.bets === 1 ? "" : "s"}`, b: t.volume }))} />
      </div>
    </section>
  );
}

/* ---------- FAQ ---------- */
const FAQ = [
  ["Who decides the result?", "The creator resolves the market after it closes, using the rules and resolution source on the market page. Read them before you bet."],
  ["What if the creator disappears?", "If a market isn't resolved within 7 days of closing, it's voided automatically and everyone gets their full stake back."],
  ["How are winnings paid?", "The creator's fee comes out of the pot first. The rest is split between everyone who backed the winning outcome, in proportion to their stake, and sent in USDC."],
  ["What do I need to bet?", "A Solana wallet such as Phantom, Solflare or Backpack, some USDC, and a little SOL for network fees."],
];

export function HomeFaq() {
  return (
    <section className="section">
      <div className="faq-grid">
        <div>
          <h2 className="section-title">Questions</h2>
          <p className="muted" style={{ marginTop: 8 }}>The short version. Everything else is on the <Link href="/how-it-works" style={{ color: "var(--blue-hi)" }}>how it works</Link> page.</p>
        </div>
        <div className="panel">{FAQ.map(([q, a]) => <details className="faq" key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </div>
    </section>
  );
}
