"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MarketCard, { BuyButtons, MarketSummary, isLive, multiplier, fmtX, pctOf, timeLeft } from "@/components/MarketCard";
import { MarketImage, OddsChart, colorFor, isBinary } from "@/components/Visuals";
import { useMarkets, useActivity, ago } from "@/components/useMarkets";
import { HowItWorks, EarningsCalc, EndingSoon, TopPeople, HomeFaq } from "@/components/HomeSections";
import { CATEGORIES } from "@/lib/categories";
import { fmtUsdc } from "@/lib/rules";
import { shortAddr } from "@/lib/clientTx";

const VIEWS = ["Trending", "New", "Ending soon"] as const;

function Featured({ list }: { list: MarketSummary[] }) {
  const router = useRouter();
  const [k, setK] = useState(0);
  const m = list[k % list.length];
  const order = m.options.map((_, i) => i).sort((a, b) => m.pools[b] - m.pools[a]);
  return (
    <div className="panel featured">
      <div className="f-head">
        <MarketImage src={m.image_url} category={m.category} seed={m.id} className="thumb lg" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="f-meta"><span className="cat">{m.category || "Other"}</span><span className="muted">{fmtUsdc(m.total_pool)} USDC vol · {m.bettors || 0} bettors · {timeLeft(m.end_ts)} left</span></div>
          <h2 className="f-title" onClick={() => router.push(`/market/${m.id}`)}>{m.title}</h2>
        </div>
        {list.length > 1 && (
          <div className="f-nav">
            <button className="btn ghost small" aria-label="Previous market" onClick={() => setK((k + list.length - 1) % list.length)}>‹</button>
            <span className="muted num">{(k % list.length) + 1}/{list.length}</span>
            <button className="btn ghost small" aria-label="Next market" onClick={() => setK((k + 1) % list.length)}>›</button>
          </div>
        )}
      </div>
      <div className="f-body">
        <div className="f-chart">
          <div className="legend">
            {order.slice(0, 4).map((i) => <span key={i}><i style={{ background: colorFor(m.options, i) }} />{m.options[i]} <b>{Math.round(pctOf(m, i))}%</b></span>)}
          </div>
          <OddsChart history={m.history || []} options={m.options} height={250} />
        </div>
        <div className="f-side">
          {isBinary(m.options) ? <BuyButtons m={m} /> : (
            <div className="mrows">
              {order.slice(0, 4).map((i) => (
                <div className="mrow" key={i}>
                  <span className="dotc" style={{ background: colorFor(m.options, i) }} />
                  <span className="nm">{m.options[i]}</span>
                  <span className="pc">{Math.round(pctOf(m, i))}%</span>
                  <Link href={`/market/${m.id}?o=${i}`} className="chip-buy">{fmtX(multiplier(m, i)) || "Bet"}</Link>
                </div>
              ))}
            </div>
          )}
          <Link href={`/market/${m.id}`} className="btn ghost block" style={{ marginTop: 12 }}>Open market</Link>
        </div>
      </div>
    </div>
  );
}

function ActivityFeed() {
  const items = useActivity();
  return (
    <div className="panel feed">
      <div className="panel-head"><h3><span className="live-dot" /> Live activity</h3><Link href="/leaderboard" className="note">Leaderboard</Link></div>
      <div className="feed-list">
        {items === null ? <div className="note" style={{ padding: 18 }}>Loading</div>
          : items.length === 0 ? <div className="note" style={{ padding: 18 }}>Bets show up here the moment they land on chain.</div>
          : items.map((a) => (
            <Link href={`/market/${a.market_id}`} className="feed-row" key={a.signature + a.option_index}>
              <MarketImage src={a.image_url} category={a.category} seed={a.market_id} className="thumb sm" />
              <div className="fr-main">
                <div className="fr-top"><b>{shortAddr(a.wallet)}</b> bet <b className="money">{fmtUsdc(a.amount)}</b> on <b className="fr-out">{a.outcome}</b></div>
                <div className="fr-title">{a.title}</div>
              </div>
              <span className="fr-ago">{ago(a.created_at)}</span>
            </Link>
          ))}
      </div>
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const [tweet, setTweet] = useState("");
  const [view, setView] = useState<string>("Trending");
  const { markets } = useMarkets();
  const list = markets || [];
  const live = list.filter(isLive);

  const featured = [...live].sort((a, b) => b.total_pool - a.total_pool).slice(0, 5);
  const shown = useMemo(() => {
    if (view === "New") return [...list].sort((a, b) => Date.parse(b.created_at || "") - Date.parse(a.created_at || ""));
    if (view === "Ending soon") return [...live].sort((a, b) => Date.parse(a.end_ts) - Date.parse(b.end_ts));
    if (view === "Trending") return [...live].sort((a, b) => b.total_pool - a.total_pool);
    return list.filter((m) => (m.category || "Other") === view).sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || b.total_pool - a.total_pool);
  }, [view, list, live]);

  const volume = list.reduce((s, m) => s + m.total_pool, 0);

  return (
    <main className="wrap home">
      <form className="postbar" onSubmit={(e) => { e.preventDefault(); if (tweet.trim()) router.push(`/create?tweet=${encodeURIComponent(tweet.trim())}`); }}>
        <div className="pb-copy">
          <h1>Turn any post into a market</h1>
          <p>Paste a link from X. We draft five markets, you seed one and earn up to 20% of the pot.</p>
        </div>
        <div className="pb-input">
          <input aria-label="Post link" placeholder="https://x.com/username/status/..." value={tweet} onChange={(e) => setTweet(e.target.value)} />
          <button className="btn" type="submit">Draft markets</button>
        </div>
      </form>

      <div className="catbar" role="tablist">
        {VIEWS.map((v) => <button key={v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{v}</button>)}
        <span className="sep" />
        {CATEGORIES.map((c) => <button key={c} className={view === c ? "on" : ""} onClick={() => setView(c)}>{c}</button>)}
        <span className="catbar-stat">{live.length} live · {fmtUsdc(volume)} USDC volume</span>
      </div>

      <div className="top-split">
        {markets === null ? <div className="panel featured skeleton" />
          : featured.length ? <Featured list={featured} />
          : <div className="panel featured empty-f"><b>No live markets yet</b><p className="muted">Paste a post above and launch the first one. It takes about a minute.</p><Link href="/create" className="btn">Create a market</Link></div>}
        <ActivityFeed />
      </div>

      <section className="section">
        <div className="section-head"><h2 className="section-title">{view === "Trending" ? "Trending markets" : view === "New" ? "New markets" : view === "Ending soon" ? "Ending soon" : view}</h2><Link className="more" href="/markets">All markets</Link></div>
        {markets === null ? <div className="grid">{[0, 1, 2].map((i) => <div key={i} className="card mcard skeleton" style={{ height: 210 }} />)}</div>
          : shown.length === 0 ? <div className="empty"><b>Nothing here yet</b>Be the first to launch a {CATEGORIES.includes(view as never) ? view.toLowerCase() : ""} market.</div>
          : <div className="grid">{shown.slice(0, 12).map((m) => <MarketCard key={m.id} m={m} />)}</div>}
      </section>

      <HowItWorks />
      <EndingSoon markets={list} />
      <EarningsCalc />
      <TopPeople />
      <HomeFaq />

      <div className="band">
        <div><h3>Your next post could be a market</h3><p>Paste a link, pick a draft, and launch in about a minute.</p></div>
        <Link href="/create" className="btn">Create a market</Link>
      </div>
    </main>
  );
}
