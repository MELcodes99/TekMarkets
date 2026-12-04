import Link from "next/link";

const faq = [
  ["Who decides the result?", "The creator resolves the market after it ends, using the resolution rules and source shown on the market page. Read those before you bet."],
  ["What if the creator never resolves?", "If a market isn't resolved within 7 days of its end date, it's voided automatically and everyone can withdraw their full stake."],
  ["How are winnings calculated?", "All bets go into one pot. When the market resolves, the creator's fee comes out first and the rest is split between everyone who backed the winning outcome, in proportion to how much each person bet."],
  ["What if nobody bet on the winning outcome?", "Every outcome is seeded by the creator, so there is always someone on each side. If a market is voided, all stakes are refunded in full."],
  ["Can I sell my bet before the end?", "Not yet. Bets stay in the pot until the market resolves or is voided."],
  ["Which wallets work?", "Any Solana wallet that supports the wallet standard, including Phantom, Solflare and Backpack. You need USDC to bet and a little SOL for network fees."],
];

export default function HowItWorks() {
  return (
    <main className="wrap" style={{ padding: "34px 24px 70px" }}>
      <h1 className="page-title">How TekMarkets works</h1>
      <p className="page-sub">From a post on X to a settled market in USDC. Here's every step, every fee, and every rule.</p>

      <div className="steps">
        <div className="card step"><div className="n">1</div><h4>Paste a post</h4><p>Drop a link from X. TekMarkets reads the post and drafts five markets people would want to bet on.</p></div>
        <div className="card step"><div className="n">2</div><h4>Set it up and seed it</h4><p>Edit the question, rules, outcomes and dates, add an image and a resolution source, then seed at least 5 USDC across the outcomes.</p></div>
        <div className="card step"><div className="n">3</div><h4>People bet</h4><p>Anyone with a Solana wallet can bet USDC on any outcome until betting closes. Odds move with every bet.</p></div>
        <div className="card step"><div className="n">4</div><h4>The creator resolves</h4><p>After the end date, the creator picks the outcome that happened. Their fee is paid to them straight away.</p></div>
        <div className="card step"><div className="n">5</div><h4>Winners cash out</h4><p>Everyone who backed the winning outcome withdraws their share of the pot to their wallet in USDC.</p></div>
        <div className="card step"><div className="n">6</div><h4>Or everyone is refunded</h4><p>If a market is voided by the creator, or not resolved within 7 days, every stake is returned in full.</p></div>
      </div>

      <div className="section">
        <div className="section-head"><h2 className="section-title">Fees</h2></div>
        <div className="panel" style={{ overflow: "hidden" }}>
          <table className="table">
            <thead><tr><th>Fee</th><th>Who pays</th><th className="r">Amount</th></tr></thead>
            <tbody>
              <tr><td>Seed fee</td><td className="muted">Creator, when launching</td><td className="r">0.5% of the seed</td></tr>
              <tr><td>Creator fee</td><td className="muted">Taken from the pot at resolution</td><td className="r">0% to 20%, set by the creator</td></tr>
              <tr><td>Platform share</td><td className="muted">Taken from the creator fee</td><td className="r">1% of the creator fee</td></tr>
              <tr><td>Betting</td><td className="muted">Bettors</td><td className="r">Free, plus Solana network fees</td></tr>
            </tbody>
          </table>
        </div>
        <p className="note" style={{ marginTop: 10 }}>Example: a 1,000 USDC pot with a 10% creator fee pays the creator 99 USDC, TekMarkets 1 USDC, and splits 900 USDC between the winners.</p>
      </div>

      <div className="section">
        <div className="section-head"><h2 className="section-title">Questions</h2></div>
        <div className="panel">
          {faq.map(([q, a]) => <details className="faq" key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </div>

      <div className="band">
        <div><h3>Ready to launch one?</h3><p>It takes about a minute, starting from any post on X.</p></div>
        <Link href="/create" className="btn">Create a market</Link>
      </div>
    </main>
  );
}
