import { db } from "@/lib/supabase";
import { readDeposit } from "@/lib/solana";
import { validateMarket, MarketInput } from "@/lib/validate";
import { memoFor, seedFee } from "@/lib/rules";
import { ok, fail, errMsg } from "@/lib/http";
import { oddsHistory } from "@/lib/history";
import { normCategory } from "@/lib/categories";


// List markets with their pool totals.
export async function GET() {
  try {
    const sb = db();
    const { data: markets, error } = await sb
      .from("markets")
      .select("id, creator, title, image_url, options, end_ts, status, creator_fee_bps, created_at, category, winning_option")
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) return fail(error.message, 500);
    const ids = (markets || []).map((m) => m.id);
    const { data: bets } = ids.length
      ? await sb.from("bets").select("market_id, wallet, option_index, amount, created_at").in("market_id", ids).order("created_at", { ascending: true })
      : { data: [] as { market_id: string; wallet: string; option_index: number; amount: number; created_at: string }[] };
    const list = (markets || []).map((m) => {
      const pools = (m.options as string[]).map((_, i) =>
        (bets || []).filter((b) => b.market_id === m.id && b.option_index === i).reduce((s, b) => s + Number(b.amount), 0)
      );
      const mine = (bets || []).filter((b) => b.market_id === m.id);
      return { ...m, pools, total_pool: pools.reduce((a, b) => a + b, 0), bettors: new Set(mine.map((b) => b.wallet)).size, history: oddsHistory(m.options.length, mine, 24) };
    });
    return ok({ markets: list });
  } catch (e) {
    return fail(errMsg(e), 500);
  }
}

// Create a market after the creator's seed + fee deposit is confirmed on chain.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as MarketInput & { signature: string; nonce: string };
    const problem = validateMarket(body);
    if (problem) return fail(problem);
    if (!body.signature || !body.nonce) return fail("Missing deposit signature");

    const dep = await readDeposit(body.signature);
    const totalSeed = body.seeds.reduce((a, b) => a + b, 0);
    const fee = seedFee(totalSeed);
    if (dep.memo !== memoFor.create(body.nonce)) return fail("Deposit memo does not match this market");
    if (dep.toTreasury !== totalSeed) return fail("Seed deposit amount does not match");
    if (dep.toFee < fee) return fail("Seed fee not paid");

    const sb = db();
    const used = await sb.from("used_signatures").insert({ signature: body.signature, kind: "create" });
    if (used.error) return fail("This deposit was already used");

    const { data: market, error } = await sb
      .from("markets")
      .insert({
        creator: dep.sender,
        title: body.title.trim(),
        description: body.description || "",
        rules: body.rules || "",
        options: body.options.map((o) => o.trim()),
        image_url: body.image_url || "",
        source_url: body.source_url || "",
        tweet_url: body.tweet_url || "",
        start_ts: new Date(body.start_ts).toISOString(),
        end_ts: new Date(body.end_ts).toISOString(),
        creator_fee_bps: body.creator_fee_bps,
        category: normCategory(body.category),
        total_seed: totalSeed,
        seed_fee: dep.toFee,
      })
      .select("id")
      .single();
    if (error || !market) {
      console.error("MARKET INSERT FAILED AFTER DEPOSIT", body.signature, error);
      return fail(`Deposit received but saving failed. Keep this signature for a refund: ${body.signature}`, 500);
    }

    await sb.from("bets").insert(
      body.seeds.map((amount, i) => ({
        market_id: market.id,
        wallet: dep.sender,
        option_index: i,
        amount,
        signature: body.signature,
        is_seed: true,
      }))
    );
    return ok({ id: market.id });
  } catch (e) {
    return fail(errMsg(e));
  }
}
