"use client";
import { useMemo, useState } from "react";
import MarketCard, { isLive } from "@/components/MarketCard";
import { useMarkets } from "@/components/useMarkets";

type Status = "live" | "ended" | "all";
type Sort = "volume" | "ending" | "newest";

export default function MarketsPage() {
  const { markets, error } = useMarkets();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status>("live");
  const [sort, setSort] = useState<Sort>("volume");

  const shown = useMemo(() => {
    let l = (markets || []).filter((m) => (status === "all" ? true : status === "live" ? isLive(m) : !isLive(m)));
    if (q.trim()) l = l.filter((m) => (m.title + " " + m.options.join(" ")).toLowerCase().includes(q.trim().toLowerCase()));
    return [...l].sort((a, b) =>
      sort === "volume" ? b.total_pool - a.total_pool
      : sort === "ending" ? Date.parse(a.end_ts) - Date.parse(b.end_ts)
      : Date.parse(b.created_at || "") - Date.parse(a.created_at || ""));
  }, [markets, q, status, sort]);

  return (
    <main className="wrap" style={{ padding: "34px 24px 70px" }}>
      <h1 className="page-title">Markets</h1>
      <p className="page-sub">Every market here started as a post on X. Pick an outcome, bet in USDC, and cash out if you're right.</p>
      <div className="toolbar">
        <input className="field search" placeholder="Search markets or outcomes" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="seg">
          {(["live", "ended", "all"] as Status[]).map((s) => <button key={s} className={status === s ? "on" : ""} onClick={() => setStatus(s)}>{s === "live" ? "Live" : s === "ended" ? "Ended" : "All"}</button>)}
        </div>
        <select className="field" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="volume">Largest pot</option>
          <option value="ending">Ending soonest</option>
          <option value="newest">Newest</option>
        </select>
      </div>
      {error && <p className="err">{error}</p>}
      {markets === null ? <div className="empty">Loading markets</div>
        : shown.length === 0 ? <div className="empty"><b>No markets match</b>Try another search or filter, or create one from a post.</div>
        : <div className="grid">{shown.map((m) => <MarketCard key={m.id} m={m} />)}</div>}
    </main>
  );
}
