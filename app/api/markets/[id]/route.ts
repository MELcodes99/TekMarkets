import { loadMarket } from "@/lib/markets";
import { db } from "@/lib/supabase";
import { ok, fail, errMsg } from "@/lib/http";


export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const data = await loadMarket(id);
    if (!data) return fail("Market not found", 404);
    const { data: claims } = await db().from("claims").select("wallet, amount, status, signature").eq("market_id", id);
    return ok({ ...data, claims: claims || [] });
  } catch (e) {
    return fail(errMsg(e), 500);
  }
}
