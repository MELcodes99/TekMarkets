import { db } from "@/lib/supabase";
import { readDeposit } from "@/lib/solana";
import { loadMarket } from "@/lib/markets";
import { memoFor, MIN_BET } from "@/lib/rules";
import { ok, fail, errMsg } from "@/lib/http";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const { signature, option } = (await req.json()) as { signature: string; option: number };
    const data = await loadMarket(id);
    if (!data) return fail("Market not found", 404);
    const { market } = data;
    if (!Number.isInteger(option) || option < 0 || option >= market.options.length) return fail("Invalid option");

    const dep = await readDeposit(signature);
    if (dep.memo !== memoFor.bet(id, option)) return fail("Deposit memo does not match this bet");
    if (dep.toTreasury < MIN_BET) return fail("Minimum bet is 1 USDC");

    // Time and status are checked after reading the deposit so a late or invalid bet is refundable.
    const now = Date.now();
    const sb = db();
    const used = await sb.from("used_signatures").insert({ signature, kind: "bet" });
    if (used.error) return fail("This deposit was already used");

    const late = market.status !== "open" || now < Date.parse(market.start_ts) || now >= Date.parse(market.end_ts);
    if (late) {
      console.error("BET OUTSIDE WINDOW, NEEDS REFUND", id, signature, dep.sender, dep.toTreasury);
      return fail(`Betting is closed for this market. Keep this signature for a refund: ${signature}`);
    }

    const { error } = await sb.from("bets").insert({
      market_id: id,
      wallet: dep.sender,
      option_index: option,
      amount: dep.toTreasury,
      signature,
    });
    if (error) return fail(`Bet received but saving failed. Keep this signature: ${signature}`, 500);
    return ok({ ok: true, amount: dep.toTreasury });
  } catch (e) {
    return fail(errMsg(e));
  }
}
