"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { payUsdc, postJson, compressImage } from "@/lib/clientTx";
import { validateMarket, MarketInput } from "@/lib/validate";
import { MAX_OPTIONS, MIN_SEED, fmtUsdc, memoFor, seedFee, toUnits } from "@/lib/rules";
import { TREASURY_ADDRESS, FEE_WALLET_ADDRESS } from "@/lib/publicConfig";
import { Odds, timeLeft } from "@/components/MarketCard";
import { MarketImage } from "@/components/Visuals";
import { CATEGORIES } from "@/lib/categories";

type Suggestion = { title: string; type: "yes_no" | "multiple"; options: string[]; why: string; category: string };
type Tweet = { url: string; author: string; text: string };
type Details = {
  title: string; description: string; rules: string; options: string[];
  start_date: string; end_date: string; resolution_source: string; category: string;
};

const toLocal = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : "");
const evenSplit = (n: number, total = 5) => Array(n).fill((Math.ceil((total / n) * 100) / 100).toFixed(2));

function CreateInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { connection } = useConnection();
  const wallet = useWallet();
  const { setVisible } = useWalletModal();

  const [tweetUrl, setTweetUrl] = useState(params.get("tweet") || "");
  const [tweet, setTweet] = useState<Tweet | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("");
  const [options, setOptions] = useState<string[]>(["Yes", "No"]);
  const [seeds, setSeeds] = useState<string[]>(evenSplit(2));
  const [start, setStart] = useState(toLocal(new Date().toISOString()));
  const [end, setEnd] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [feePct, setFeePct] = useState(5);
  const [category, setCategory] = useState<string>("Other");

  async function suggest(url = tweetUrl) {
    setError(""); setLoading("Reading the tweet and drafting markets...");
    setSuggestions([]); setPicked(null); setShowForm(false);
    try {
      const d = await postJson<{ tweet: Tweet; suggestions: Suggestion[] }>("/api/suggest", { tweetUrl: url }, 0);
      setTweet(d.tweet); setSuggestions(d.suggestions);
    } catch (e) { setError((e as Error).message); }
    setLoading("");
  }

  useEffect(() => { if (params.get("tweet")) suggest(params.get("tweet")!); /* eslint-disable-next-line */ }, []);

  async function pick(i: number) {
    setPicked(i); setError(""); setLoading("Writing the full market...");
    try {
      const { details } = await postJson<{ details: Details }>("/api/details", { tweetUrl: tweet?.url || tweetUrl, suggestion: suggestions[i] }, 0);
      setTitle(details.title); setDescription(details.description); setRules(details.rules);
      setOptions(details.options); setSeeds(evenSplit(details.options.length));
      setStart(toLocal(details.start_date) || toLocal(new Date().toISOString()));
      setEnd(toLocal(details.end_date)); setSourceUrl(details.resolution_source || ""); setCategory(details.category || "Other");
      setShowForm(true);
      setTimeout(() => document.getElementById("form")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) { setError((e as Error).message); }
    setLoading("");
  }

  async function upload(file: File) {
    setError(""); setLoading("Uploading image...");
    try {
      const fd = new FormData(); fd.append("file", await compressImage(file));
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setImageUrl(d.url);
    } catch (e) { setError((e as Error).message); }
    setLoading("");
  }

  const seedUnits = seeds.map((s) => toUnits(Number(s) || 0));
  const totalSeed = seedUnits.reduce((a, b) => a + b, 0);
  const fee = seedFee(totalSeed);

  const input: MarketInput = useMemo(() => ({
    title, description, rules, options, image_url: imageUrl, source_url: sourceUrl.trim(),
    tweet_url: tweet?.url || "", start_ts: fromLocal(start), end_ts: fromLocal(end),
    creator_fee_bps: Math.round(feePct * 100), seeds: seedUnits, category,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [title, description, rules, options, imageUrl, sourceUrl, tweet, start, end, feePct, seeds, category]);

  async function create() {
    setError("");
    const problem = validateMarket(input);
    if (problem) return setError(problem);
    if (!wallet.publicKey) return setVisible(true);
    if (!TREASURY_ADDRESS || !FEE_WALLET_ADDRESS) return setError("App is missing treasury or fee wallet settings");
    try {
      const nonce = crypto.randomUUID();
      setLoading("Approve the USDC payment in your wallet...");
      const signature = await payUsdc(connection, wallet, [
        { to: TREASURY_ADDRESS, amount: totalSeed },
        { to: FEE_WALLET_ADDRESS, amount: fee },
      ], memoFor.create(nonce));
      setLoading("Confirming your seed and launching the market...");
      const { id } = await postJson<{ id: string }>("/api/markets", { ...input, signature, nonce });
      router.push(`/market/${id}`);
    } catch (e) { setError((e as Error).message); setLoading(""); }
  }

  const setOpt = (i: number, v: string) => setOptions(options.map((o, j) => (j === i ? v : o)));
  const setSeed = (i: number, v: string) => setSeeds(seeds.map((s, j) => (j === i ? v : s)));
  const addOpt = () => { if (options.length < MAX_OPTIONS) { setOptions([...options, ""]); setSeeds([...seeds, "1"]); } };
  const delOpt = (i: number) => { if (options.length > 2) { setOptions(options.filter((_, j) => j !== i)); setSeeds(seeds.filter((_, j) => j !== i)); } };

  const step = showForm ? 3 : suggestions.length ? 2 : 1;
  const previewPools = seedUnits.length === options.length ? seedUnits : options.map(() => 0);

  return (
    <main className="wrap" style={{ paddingTop: 34 }}>
      <h1 className="page-title">Create a market</h1>
      <p className="page-sub">Start from a post on X and TekMarkets drafts the market for you, or build one from scratch.</p>
      <div className="stepper">
        <span className={step === 1 ? "on" : ""}>1. Paste a post</span>
        <span className={step === 2 ? "on" : ""}>2. Pick a market</span>
        <span className={step === 3 ? "on" : ""}>3. Review and launch</span>
      </div>

      <div className="create-grid">
        <div>
          <form className="compose" style={{ maxWidth: "none" }} onSubmit={(e) => { e.preventDefault(); suggest(); }}>
            <input aria-label="Post link" placeholder="https://x.com/username/status/..." value={tweetUrl} onChange={(e) => setTweetUrl(e.target.value)} />
            <button className="btn" disabled={!!loading || !tweetUrl.trim()}>Draft markets</button>
          </form>
          {!showForm && (
            <p className="note" style={{ marginTop: 10 }}>
              No post? <a href="#" style={{ color: "var(--blue-hi)" }} onClick={(e) => { e.preventDefault(); setShowForm(true); }}>Build a market from scratch</a>
            </p>
          )}

          {tweet && <div className="tweetbox"><b>{tweet.author}</b>{tweet.text}</div>}

          {suggestions.length > 0 && (
            <div className="section" style={{ marginTop: 22 }}>
              <div className="section-head"><h2 className="section-title">Pick a market</h2><span className="note">5 drafts from this post</span></div>
              <div className="sugg">
                {suggestions.map((s, i) => (
                  <button key={i} className={picked === i ? "on" : ""} onClick={() => pick(i)} disabled={!!loading}>
                    <div className="q">{s.title}</div>
                    <div className="note">{s.options.join(" / ")}. {s.why}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && <p className="success">{loading}</p>}
          {error && <p className="err">{error}</p>}

          {showForm && (
            <div id="form" className="panel" style={{ marginTop: 24 }}>
              <div className="panel-head"><h3>Market details</h3><span className="note">Everything here is editable</span></div>
              <div className="panel-body" style={{ paddingTop: 0 }}>
                <label className="lbl">Question</label>
                <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Will ... by ...?" />

                <label className="lbl">Category</label>
                <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>

                <label className="lbl">Description</label>
                <textarea className="field" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Context bettors need to understand the market" />

                <label className="lbl">Resolution rules <span className="hint">how each outcome wins</span></label>
                <textarea className="field" value={rules} onChange={(e) => setRules(e.target.value)} placeholder="Resolves YES if ... Resolves NO if ..." />

                <label className="lbl">Outcomes and seed <span className="hint">USDC per outcome, at least 5 in total</span></label>
                {options.map((o, i) => (
                  <div key={i} className={`optrow c${i % 6}`}>
                    <span className="sw" />
                    <input className="field" value={o} onChange={(e) => setOpt(i, e.target.value)} placeholder={`Outcome ${i + 1}`} />
                    <input className="field" type="number" min="0" step="0.5" value={seeds[i]} onChange={(e) => setSeed(i, e.target.value)} aria-label={`Seed for outcome ${i + 1}`} />
                    <button className="btn ghost small" onClick={() => delOpt(i)} disabled={options.length <= 2} type="button" aria-label="Remove outcome">✕</button>
                  </div>
                ))}
                {options.length < MAX_OPTIONS && <button className="btn ghost small" type="button" onClick={addOpt}>Add outcome</button>}

                <div className="two">
                  <div><label className="lbl">Betting opens</label><input className="field" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></div>
                  <div><label className="lbl">Betting closes</label><input className="field" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
                </div>

                <label className="lbl">Resolution source <span className="hint">where the result will be checked</span></label>
                <input className="field" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://..." />

                <label className="lbl">Image <span className="hint">from your device or gallery</span></label>
                <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />

                <label className="lbl">Creator fee: {feePct}% of the final pot <span className="hint">up to 20%</span></label>
                <input type="range" min={0} max={20} step={0.5} value={feePct} onChange={(e) => setFeePct(Number(e.target.value))} />

                <div className="summary">
                  <div><span>Seed across outcomes</span><span>{fmtUsdc(totalSeed)} USDC</span></div>
                  <div><span>Seed fee (0.5%)</span><span>{fmtUsdc(fee)} USDC</span></div>
                  <div className="total"><span>You pay now</span><span>{fmtUsdc(totalSeed + fee)} USDC</span></div>
                </div>
                <p className="note" style={{ marginTop: 10 }}>
                  When you resolve, you receive {feePct}% of the pot, less 1% of that fee for TekMarkets. Your seed counts as your own bets.
                  If you don&apos;t resolve within 7 days of the close, the market is voided and everyone is refunded.
                </p>
                {totalSeed < MIN_SEED && <p className="err">Total seed must be at least 5 USDC.</p>}

                <button className="btn block" style={{ marginTop: 16 }} onClick={create} disabled={!!loading}>
                  {wallet.publicKey ? `Launch market for ${fmtUsdc(totalSeed + fee)} USDC` : "Connect wallet to launch"}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside>
          <div className="note" style={{ marginBottom: 8 }}>Preview</div>
          <div className="card mcard" style={{ pointerEvents: "none" }}>
            <div className="top">
              <MarketImage src={imageUrl} category={category} seed={title || "preview"} />
              <h3>{title || "Your market question appears here"}</h3>
            </div>
            <div className="body"><Odds options={options.map((o, i) => o || `Outcome ${i + 1}`)} pools={previewPools} total={totalSeed} /></div>
            <div className="foot"><span><b className="money">{fmtUsdc(totalSeed)}</b> USDC pot</span><span className="pill open"><i />{end ? timeLeft(fromLocal(end)) : "Set a close date"}</span></div>
          </div>
          <div className="panel" style={{ marginTop: 14 }}>
            <div className="panel-body">
              <dl className="kv" style={{ gridTemplateColumns: "110px 1fr" }}>
                <dt>Category</dt><dd>{category}</dd>
                <dt>Creator fee</dt><dd>{feePct}% of the pot</dd>
                <dt>Source</dt><dd>{sourceUrl ? sourceUrl.replace(/^https?:\/\//, "").slice(0, 40) : "Not set"}</dd>
                <dt>From post</dt><dd>{tweet ? tweet.author : "None"}</dd>
              </dl>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}

export default function CreatePage() {
  return <Suspense fallback={<main className="wrap"><p className="note">Loading...</p></main>}><CreateInner /></Suspense>;
}
