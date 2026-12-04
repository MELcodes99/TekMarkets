import { db } from "@/lib/supabase";
import { sendUsdc } from "@/lib/solana";
import { verifyWalletSignature } from "@/lib/auth";
import { loadMarket, claimableFor } from "@/lib/markets";
import { authMessage } from "@/lib/rules";
import { ok, fail, errMsg } from "@/lib/http";

// Winners (or everyone, on a voided market) cash out USDC to their wallet.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const sb = db();
  let reserved = false;
  let wallet = "";
  try {
    const body = (await req.json()) as { wallet: string; ts: number; signature: string };
    wallet = body.wallet;
    verifyWalletSignature(wallet, authMessage.claim(id, body.ts), body.signature, body.ts);

    const data = await loadMarket(id);
    if (!data) return fail("Market not found", 404);
    const amount = claimableFor(wallet, data.market, data.bets, data.pools);
    if (amount <= 0) return fail("Nothing to claim for this wallet");

    // The primary key (market, wallet) makes double claims impossible.
    const r = await sb.from("claims").insert({ market_id: id, wallet, amount, status: "pending" });
    if (r.error) return fail("Already claimed");
    reserved = true;

    const sig = await sendUsdc([{ to: wallet, amount }]);
    await sb.from("claims").update({ status: "paid", signature: sig }).eq("market_id", id).eq("wallet", wallet);
    return ok({ amount, signature: sig });
  } catch (e) {
    // Only release the reservation if the payout definitely did not go out.
    // If confirmation timed out the payout may still land, so keep the claim locked for manual review.
    const msg = errMsg(e);
    if (reserved && /not confirmed|timed out|timeout/i.test(msg)) {
      await sb.from("claims").update({ status: "review" }).eq("market_id", id).eq("wallet", wallet);
      return fail("Payout sent but not confirmed yet. Check your wallet in a minute.", 409);
    }
    if (reserved) await sb.from("claims").delete().eq("market_id", id).eq("wallet", wallet).eq("status", "pending");
    return fail(msg);
  }
}
