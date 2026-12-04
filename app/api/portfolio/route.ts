import { db } from "@/lib/supabase";
import { claimableFor, MarketRow, BetRow } from "@/lib/markets";
import { ok, fail, errMsg } from "@/lib/http";
import { PublicKey } from "@solana/web3.js";

// Everything one wallet has done: positions, winnings to cash out, and markets it created.
export async function GET(req: Request) {
  try {
    const wallet = new URL(req.url).searchParams.get("wallet") || "";
    try { new PublicKey(wallet); } catch { return fail("Invalid wallet address"); }
    const sb = db();

    const { data: myBets } = await sb.from("bets").select("market_id").eq("wallet", wallet);
    const { data: created } = await sb.from("markets").select("id").eq("creator", wallet);
    const ids = [...new Set([...(myBets || []).map((b) => b.market_id), ...(created || []).map((m) => m.id)])];
    if (ids.length === 0) return ok({ positions: [], created: [] });

    const [{ data: markets }, { data: bets }, { data: claims }] = await Promise.all([
      sb.from("markets").select("*").in("id", ids),
      sb.from("bets").select("market_id, wallet, option_index, amount, is_seed, created_at, signature").in("market_id", ids),
      sb.from("claims").select("market_id, amount, status, signature").eq("wallet", wallet).in("market_id", ids),
    ]);

    const rows = (markets || []).map((m: MarketRow) => {
      const mb = (bets || []).filter((b) => b.market_id === m.id) as (BetRow & { market_id: string })[];
      const pools = m.options.map((_, i) => mb.filter((b) => b.option_index === i).reduce((s, b) => s + Number(b.amount), 0));
      const mine = m.options.map((_, i) => mb.filter((b) => b.wallet === wallet && b.option_index === i).reduce((s, b) => s + Number(b.amount), 0));
      const claim = (claims || []).find((c) => c.market_id === m.id) || null;
      return {
        market: { id: m.id, title: m.title, image_url: m.image_url, options: m.options, status: m.status, end_ts: m.end_ts,
          winning_option: m.winning_option, creator: m.creator, creator_fee_bps: m.creator_fee_bps, creator_fee: Number(m.creator_fee),
          created_at: m.created_at },
        pools,
        total_pool: pools.reduce((a, b) => a + b, 0),
        mine,
        staked: mine.reduce((a, b) => a + b, 0),
        claimable: claim ? 0 : claimableFor(wallet, m, mb, pools),
        claim,
      };
    });

    return ok({
      positions: rows.filter((r) => r.staked > 0).sort((a, b) => Date.parse(b.market.end_ts) - Date.parse(a.market.end_ts)),
      created: rows.filter((r) => r.market.creator === wallet).sort((a, b) => Date.parse(b.market.created_at) - Date.parse(a.market.created_at)),
    });
  } catch (e) {
    return fail(errMsg(e), 500);
  }
}
