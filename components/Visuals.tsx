"use client";
import { useEffect, useRef, useState } from "react";
import type { Point } from "@/lib/history";

export const OUTCOME_COLORS = ["#16d3a0", "#4a80ff", "#8b5cff", "#f5b544", "#ff7eb6", "#5ad1ff"];
export const YES = "#16d3a0";
export const NO = "#ff5b6e";
export const isBinary = (options: string[]) =>
  options.length === 2 && options[0].trim().toLowerCase() === "yes" && options[1].trim().toLowerCase() === "no";
export const colorFor = (options: string[], i: number) => (isBinary(options) ? (i === 0 ? YES : NO) : OUTCOME_COLORS[i % 6]);

const CAT: Record<string, [string, string]> = {
  Crypto: ["#0f766e", "#1d4ed8"], Tech: ["#1e40af", "#6d28d9"], Sports: ["#b45309", "#be123c"], Culture: ["#be185d", "#6d28d9"],
  Business: ["#047857", "#0f766e"], Politics: ["#1e3a8a", "#9f1239"], Science: ["#0e7490", "#4338ca"], Other: ["#334155", "#1e293b"],
};

function Glyph({ category }: { category: string }) {
  const s = { stroke: "rgba(255,255,255,.85)", strokeWidth: 2.2, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (category) {
    case "Crypto": return <g {...s}><polygon points="24,9 37,16.5 37,31.5 24,39 11,31.5 11,16.5" /><path d="M24 17v14M19 21h8a3 3 0 0 1 0 6h-8" /></g>;
    case "Tech": return <g {...s}><rect x="14" y="14" width="20" height="20" rx="3" /><path d="M19 10v4M24 10v4M29 10v4M19 34v4M24 34v4M29 34v4M10 19h4M10 29h4M34 19h4M34 29h4" /></g>;
    case "Sports": return <g {...s}><circle cx="24" cy="24" r="13" /><path d="M24 11c-5 6-5 20 0 26M24 11c5 6 5 20 0 26M11 24h26" /></g>;
    case "Culture": return <g {...s}><path d="M24 11l3.8 8.2 9 .9-6.7 6 1.9 8.8L24 30.4l-8 4.5 1.9-8.8-6.7-6 9-.9z" /></g>;
    case "Business": return <g {...s}><path d="M12 36h24M15 32v-8M21 32V18M27 32v-6M33 32V13" /></g>;
    case "Politics": return <g {...s}><path d="M11 18l13-7 13 7M13 18h22M15 22v10M21 22v10M27 22v10M33 22v10M11 36h26" /></g>;
    case "Science": return <g {...s}><ellipse cx="24" cy="24" rx="14" ry="5.5" /><ellipse cx="24" cy="24" rx="14" ry="5.5" transform="rotate(60 24 24)" /><ellipse cx="24" cy="24" rx="14" ry="5.5" transform="rotate(120 24 24)" /><circle cx="24" cy="24" r="1.6" fill="#fff" /></g>;
    default: return <g {...s}><path d="M14 16h20l-4 4H10zM22 20h4v14h-4zM14 26v8M18 24v10M30 24v10" /></g>;
  }
}

/** Generated cover for markets without an uploaded image. */
export function Cover({ category = "Other", seed = "" }: { category?: string; seed?: string }) {
  const [a, b] = CAT[category] || CAT.Other;
  const h = [...seed].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rot = h % 360;
  const id = `g${h}`;
  return (
    <svg viewBox="0 0 48 48" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientTransform={`rotate(${rot} .5 .5)`}><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <pattern id={`p${h}`} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="rgba(255,255,255,.07)" strokeWidth="1" /></pattern>
      </defs>
      <rect width="48" height="48" fill={`url(#${id})`} />
      <rect width="48" height="48" fill={`url(#p${h})`} />
      <Glyph category={category} />
    </svg>
  );
}

export function MarketImage({ src, category, seed, className = "thumb" }: { src?: string; category?: string; seed: string; className?: string }) {
  return <div className={className}>{src ? <img src={src} alt="" /> : <Cover category={category} seed={seed} />}</div>;
}

/** Half-circle probability gauge for yes/no markets. */
export function Gauge({ pct, size = 64 }: { pct: number; size?: number }) {
  const r = 26, c = Math.PI * r, v = Math.max(0, Math.min(100, pct));
  const color = v >= 50 ? YES : NO;
  return (
    <div className="gauge" style={{ width: size }}>
      <svg viewBox="0 0 64 38" width={size} height={size * 0.6}>
        <path d="M6 34a26 26 0 0 1 52 0" stroke="#22314d" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M6 34a26 26 0 0 1 52 0" stroke={color} strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} />
      </svg>
      <div className="gv" style={{ color, top: size * 0.6 * 0.5 - 6 }}>{Math.round(v)}%</div>
      <div className="gl">chance</div>
    </div>
  );
}

/** Tiny line of the leading outcome's odds. */
export function Sparkline({ history, idx, color, w = 120, h = 34 }: { history: Point[]; idx: number; color: string; w?: number; h?: number }) {
  if (!history || history.length < 2) return <svg width={w} height={h} />;
  const xs = history.map((_, i) => (i / (history.length - 1)) * w);
  const ys = history.map((p) => h - 3 - (p.p[idx] || 0) * (h - 6));
  const d = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)},${ys[i].toFixed(1)}`).join("");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={`${d}L${w},${h}L0,${h}Z`} fill={color} opacity=".12" />
      <path d={d} stroke={color} strokeWidth="1.8" fill="none" strokeLinejoin="round" />
    </svg>
  );
}

/** Full odds chart for every outcome over time. */
export function OddsChart({ history, options, height = 240 }: { history: Point[]; options: string[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const H = height, pl = 4, pr = 40, pt = 10, pb = 24;
  if (!history || history.length < 1) return <div className="chart-empty">The chart fills in as bets come in.</div>;
  if (!W) return <div ref={ref} className="chart-box" style={{ height: H }} />;
  const pts = history.length === 1 ? [history[0], { ...history[0], t: Date.now() }] : [...history, { ...history[history.length - 1], t: Date.now() }];
  const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, t0 + 1);
  const x = (t: number) => pl + ((t - t0) / (t1 - t0)) * (W - pl - pr);
  const y = (p: number) => pt + (1 - p) * (H - pt - pb);
  const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return (
    <div ref={ref} className="chart-box">
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="chart">
      {[0, 0.25, 0.5, 0.75, 1].map((g) => (
        <g key={g}>
          <line x1={pl} x2={W - pr} y1={y(g)} y2={y(g)} stroke="#1a2740" strokeDasharray={g === 0 || g === 1 ? "" : "3 4"} />
          <text x={W - pr + 8} y={y(g) + 4} fill="#7f8ea8" fontSize="11">{Math.round(g * 100)}%</text>
        </g>
      ))}
      <text x={pl} y={H - 6} fill="#7f8ea8" fontSize="11">{fmt(t0)}</text>
      <text x={W - pr} y={H - 6} fill="#7f8ea8" fontSize="11" textAnchor="end">Now</text>
      {options.map((_, i) => {
        // step line: odds hold until the next bet
        let d = "";
        pts.forEach((p, k) => {
          const X = x(p.t).toFixed(1), Y = y(p.p[i] || 0).toFixed(1);
          d += k === 0 ? `M${X},${Y}` : `H${X}V${Y}`;
        });
        const last = pts[pts.length - 1];
        return (
          <g key={i}>
            <path d={d} stroke={colorFor(options, i)} strokeWidth="2.2" fill="none" />
            <circle cx={x(last.t)} cy={y(last.p[i] || 0)} r="3.5" fill={colorFor(options, i)} />
          </g>
        );
      })}
    </svg>
    </div>
  );
}
