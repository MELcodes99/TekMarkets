import { db } from "@/lib/supabase";
import { ok, fail, errMsg } from "@/lib/http";

// Latest bets across all markets, for the live activity feed.
export async function GET() {
  try {
    const sb = db();
    const { data: bets, error } = await sb
      .from("bets")
      .select("market_id, wallet, option_index, amount, created_at, signature")
      .eq("is_seed", false)
      .order("created_at", { ascending: false })
      .limit(25);
    if (error) return fail(error.message, 500);
    const ids = [...new Set((bets || []).map((b) => b.market_id))];
    const { data: markets } = ids.length
      ? await sb.from("markets").select("id, title, options, image_url, category").in("id", ids)
      : { data: [] as { id: string; title: string; options: string[]; image_url: string; category: string }[] };
    const byId = new Map((markets || []).map((m) => [m.id, m]));
    return ok({
      activity: (bets || []).map((b) => {
        const m = byId.get(b.market_id);
        return { ...b, amount: Number(b.amount), title: m?.title || "", outcome: m?.options?.[b.option_index] || "", image_url: m?.image_url || "", category: m?.category || "Other" };
      }),
    });
  } catch (e) {
    return fail(errMsg(e), 500);
  }
}
