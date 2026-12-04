"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fmtUsdc } from "@/lib/rules";
import type { Point } from "@/lib/history";
import { Gauge, MarketImage, Sparkline, colorFor, isBinary, YES, NO } from "./Visuals";

export type MarketSummary = {
  id: string; title: string; image_url: string; options: string[];
  pools: number[]; total_pool: number; end_ts: string; status: string;
  created_at?: string; creator?: string; category?: string; creator_fee_bps?: number;
  winning_option?: number | null; bettors?: number; history?: Point[];
};

export const pctOf = (m: { pools: number[]; total_pool: number }, i: number) => (m.total_pool ? (m.pools[i] / m.total_pool) * 100 : 0);
export const multiplier = (m: { pools: number[]; total_pool: number; creator_fee_bps?: number }, i: number) =>
  m.pools[i] ? ((m.total_pool * (1 - (m.creator_fee_bps || 0) / 10_000)) / m.pools[i]) : 0;
export const fmtX = (x: number) => (x ? `${x >= 10 ? x.toFixed(0) : x.toFixed(2)}x` : "");

export function Odds({ options, pools, total, winner, limit }: { options: string[]; pools: number[]; total: number; winner?: number | null; limit?: number }) {
  const shown = options.map((_, i) => i).slice(0, limit || options.length);
  return (
    <div>
      {shown.map((i) => {
        const pct = total ? Math.round((pools[i] / total) * 100) : 0;
        const c = colorFor(options, i);
        return (
          <div className={`opt${winner === i ? " win" : ""}`} key={i} style={{ ["--c" as string]: c }}>
            <div className="row"><span className="name">{winner === i ? "Won: " : ""}{options[i]}</span><span className="pct">{pct}%</span></div>
            <div className="bar"><div style={{ width: `${pct}%` }} /></div>
          </div>
        );
      })}
    </div>
  );
}

export function statusLabel(status: string, endTs: string) {
  if (status === "open" && Date.now() >= Date.parse(endTs)) return { cls: "waiting", text: "Awaiting result" };
  if (status === "open") return { cls: "open", text: "Live" };
  if (status === "resolved") return { cls: "resolved", text: "Resolved" };
  if (status === "voided") return { cls: "voided", text: "Voided" };
  return { cls: "waiting", text: "Settling" };
}

export function timeLeft(endTs: string) {
  const ms = Date.parse(endTs) - Date.now();
  if (ms <= 0) return "Ended";
  const d = Math.floor(ms / 86_400_000), h = Math.floor((ms % 86_400_000) / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export const isLive = (m: { status: string; end_ts: string }) => m.status === "open" && Date.parse(m.end_ts) > Date.now();

export function topOutcome(m: MarketSummary) {
  const i = m.pools.indexOf(Math.max(...m.pools));
  return { i, name: m.options[i], pct: Math.round(pctOf(m, i)) };
}

/** Yes/No style buy buttons that open the market with that outcome selected. */
export function BuyButtons({ m, compact }: { m: MarketSummary; compact?: boolean }) {
  const live = isLive(m);
  return (
    <div className={`buy2${compact ? " compact" : ""}`}>
      {[0, 1].map((i) => (
        <Link key={i} href={`/market/${m.id}?o=${i}`} className={`buy ${i === 0 ? "yes" : "no"}${live ? "" : " off"}`} onClick={(e) => e.stopPropagation()}>
          <span>{m.options[i]}</span>
          <b>{Math.round(pctOf(m, i))}%</b>
          {!compact && <em>{fmtX(multiplier(m, i))}</em>}
        </Link>
      ))}
    </div>
  );
}

export default function MarketCard({ m }: { m: MarketSummary }) {
  const router = useRouter();
  const s = statusLabel(m.status, m.end_ts);
  const binary = isBinary(m.options);
  const order = m.options.map((_, i) => i).sort((a, b) => m.pools[b] - m.pools[a]).slice(0, 3);
  return (
    <div className="card mcard" role="link" tabIndex={0} onClick={() => router.push(`/market/${m.id}`)} onKeyDown={(e) => e.key === "Enter" && router.push(`/market/${m.id}`)}>
      <div className="top">
        <MarketImage src={m.image_url} category={m.category} seed={m.id} />
        <h3>{m.title}</h3>
        {binary && <Gauge pct={pctOf(m, 0)} size={58} />}
      </div>
      <div className="body">
        {binary ? (<><BuyButtons m={m} /><Trend m={m} /></>) : (
          <div className="mrows">
            {order.map((i) => (
              <div className="mrow" key={i}>
                <span className="dotc" style={{ background: colorFor(m.options, i) }} />
                <span className="nm">{m.options[i]}</span>
                <span className="pc">{Math.round(pctOf(m, i))}%</span>
                <Link href={`/market/${m.id}?o=${i}`} className={`chip-buy${isLive(m) ? "" : " off"}`} onClick={(e) => e.stopPropagation()}>{fmtX(multiplier(m, i)) || "Bet"}</Link>
              </div>
            ))}
            {m.options.length > 3 && <div className="note">+{m.options.length - 3} more outcomes</div>}
          </div>
        )}
      </div>
      <div className="foot">
        <span className="vol"><b className="money">{fmtUsdc(m.total_pool)}</b> USDC vol</span>
        {m.category && <span className="cat">{m.category}</span>}
        <span className={`pill ${s.cls}`}><i />{s.cls === "open" ? timeLeft(m.end_ts) : s.text}</span>
      </div>
    </div>
  );
}

/** Small market image, falling back to a generated cover. */
export function Thumb({ src, category, seed = "" }: { src?: string; category?: string; seed?: string }) {
  return <MarketImage src={src} category={category} seed={seed || src || "x"} />;
}

/** Change in the Yes odds since the first bet, with a sparkline. */
export function Trend({ m }: { m: MarketSummary }) {
  const h = m.history || [];
  if (h.length < 2) return <div className="trend"><span>New market</span><span>{m.bettors || 0} bettors</span></div>;
  const d = Math.round(((h[h.length - 1].p[0] || 0) - (h[0].p[0] || 0)) * 100);
  return (
    <div className="trend">
      <span>Yes <b className={d >= 0 ? "up" : "down"}>{d >= 0 ? "+" : ""}{d} pts</b> · {m.bettors || 0} bettors</span>
      <Sparkline history={h} idx={0} color={d >= 0 ? YES : NO} w={110} h={26} />
    </div>
  );
}
