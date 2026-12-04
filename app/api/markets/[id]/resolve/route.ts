import { db } from "@/lib/supabase";
import { sendUsdc } from "@/lib/solana";
import { verifyWalletSignature } from "@/lib/auth";
import { loadMarket } from "@/lib/markets";
import { authMessage, settlement } from "@/lib/rules";
import { FEE_WALLET_ADDRESS } from "@/lib/publicConfig";
import { ok, fail, errMsg } from "@/lib/http";

// Creator resolves after the end date. choice = option index as a string, or "void".
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const sb = db();
  let locked = false;
  try {
    const { wallet, choice, ts, signature } = (await req.json()) as {
      wallet: string; choice: string; ts: number; signature: string;
    };
    verifyWalletSignature(wallet, authMessage.resolve(id, choice, ts), signature, ts);

    const data = await loadMarket(id);
    if (!data) return fail("Market not found", 404);
    const { market, pools, totalPool } = data;
    if (market.creator !== wallet) return fail("Only the creator can resolve this market", 403);
    if (market.status !== "open") return fail("Market is already settled");
    if (Date.now() < Date.parse(market.end_ts)) return fail("You can resolve once the market has ended");

    // Lock so two requests can't settle the same market.
    const lock = await sb.from("markets").update({ status: "resolving" }).eq("id", id).eq("status", "open").select("id");
    if (!lock.data?.length) return fail("Market is already being resolved");
    locked = true;

    const now = new Date().toISOString();
    const w = Number(choice);
    if (choice === "void" || !Number.isInteger(w) || w < 0 || w >= market.options.length || pools[w] === 0) {
      if (choice !== "void" && !(Number.isInteger(w) && w >= 0 && w < market.options.length)) {
        await sb.from("markets").update({ status: "open" }).eq("id", id);
        return fail("Invalid option");
      }
      await sb.from("markets").update({ status: "voided", resolved_at: now }).eq("id", id);
      return ok({ status: "voided" });
    }

    const s = settlement(totalPool, market.creator_fee_bps);
    let sig = "";
    if (s.creatorFee > 0) {
      sig = await sendUsdc([
        { to: market.creator, amount: s.creatorTake },
        { to: FEE_WALLET_ADDRESS, amount: s.platformCut },
      ]);
    }
    await sb.from("markets").update({
      status: "resolved",
      winning_option: w,
      creator_fee: s.creatorFee,
      platform_cut: s.platformCut,
      payout_pool: s.payoutPool,
      resolve_signatures: sig ? [sig] : [],
      resolved_at: now,
    }).eq("id", id);
    return ok({ status: "resolved", ...s, signature: sig });
  } catch (e) {
    const msg = errMsg(e);
    // A timed-out payout may still land, so leave the market locked for manual review in that case.
    if (locked && !/not confirmed|timed out|timeout/i.test(msg))
      await sb.from("markets").update({ status: "open" }).eq("id", id).eq("status", "resolving");
    return fail(msg);
  }
}
