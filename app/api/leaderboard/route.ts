import { db } from "@/lib/supabase";
import { ok, fail, errMsg } from "@/lib/http";

// Top creators by pot volume and top traders by USDC bet and won.
export async function GET() {
  try {
    const sb = db();
    const [{ data: markets }, { data: bets }, { data: claims }] = await Promise.all([
      sb.from("markets").select("id, creator, status, creator_fee").limit(5000),
      sb.from("bets").select("market_id, wallet, amount, is_seed").limit(50000),
      sb.from("claims").select("wallet, amount, status").eq("status", "paid").limit(50000),
    ]);

    const potByMarket = new Map<string, number>();
    for (const b of bets || []) potByMarket.set(b.market_id, (potByMarket.get(b.market_id) || 0) + Number(b.amount));

    const creators = new Map<string, { wallet: string; markets: number; volume: number; earned: number }>();
    for (const m of markets || []) {
      const c = creators.get(m.creator) || { wallet: m.creator, markets: 0, volume: 0, earned: 0 };
      c.markets += 1;
      c.volume += potByMarket.get(m.id) || 0;
      if (m.status === "resolved") c.earned += Number(m.creator_fee || 0);
      creators.set(m.creator, c);
    }

    const traders = new Map<string, { wallet: string; bets: number; volume: number; won: number }>();
    for (const b of bets || []) {
      if (b.is_seed) continue;
      const t = traders.get(b.wallet) || { wallet: b.wallet, bets: 0, volume: 0, won: 0 };
      t.bets += 1;
      t.volume += Number(b.amount);
      traders.set(b.wallet, t);
    }
    for (const c of claims || []) {
      const t = traders.get(c.wallet);
      if (t) t.won += Number(c.amount);
    }

    return ok({
      creators: [...creators.values()].sort((a, b) => b.volume - a.volume).slice(0, 25),
      traders: [...traders.values()].sort((a, b) => b.volume - a.volume).slice(0, 25),
    });
  } catch (e) {
    return fail(errMsg(e), 500);
  }
}
