import "server-only";
import { db } from "./supabase";
import { RESOLVE_GRACE_MS } from "./rules";

export type MarketRow = {
  id: string;
  creator: string;
  title: string;
  description: string;
  rules: string;
  options: string[];
  image_url: string;
  source_url: string;
  tweet_url: string;
  start_ts: string;
  end_ts: string;
  creator_fee_bps: number;
  status: "open" | "resolving" | "resolved" | "voided";
  winning_option: number | null;
  total_seed: number;
  seed_fee: number;
  creator_fee: number;
  platform_cut: number;
  payout_pool: number;
  resolve_signatures: string[];
  created_at: string;
  resolved_at: string | null;
};

export type BetRow = {
  wallet: string;
  option_index: number;
  amount: number;
  is_seed: boolean;
  created_at: string;
  signature: string;
};

export async function loadMarket(id: string) {
  const sb = db();
  const { data: market, error } = await sb.from("markets").select("*").eq("id", id).single();
  if (error || !market) return null;
  const { data: bets } = await sb
    .from("bets")
    .select("wallet, option_index, amount, is_seed, created_at, signature")
    .eq("market_id", id)
    .order("created_at", { ascending: true });
  const m = market as MarketRow;

  // If the creator never resolved within the grace period, void it so everyone can get a refund.
  if (m.status === "open" && Date.now() > new Date(m.end_ts).getTime() + RESOLVE_GRACE_MS) {
    await sb.from("markets").update({ status: "voided", resolved_at: new Date().toISOString() })
      .eq("id", id).eq("status", "open");
    m.status = "voided";
  }

  const list = (bets || []) as BetRow[];
  const pools = m.options.map((_, i) =>
    list.filter((b) => b.option_index === i).reduce((s, b) => s + Number(b.amount), 0)
  );
  const totalPool = pools.reduce((a, b) => a + b, 0);
  return { market: m, bets: list, pools, totalPool };
}

/** What a wallet can claim: winnings on a resolved market, or a full refund on a voided one. */
export function claimableFor(
  wallet: string,
  m: MarketRow,
  bets: BetRow[],
  pools: number[]
): number {
  const mine = bets.filter((b) => b.wallet === wallet);
  if (m.status === "voided") return mine.reduce((s, b) => s + Number(b.amount), 0);
  if (m.status !== "resolved" || m.winning_option === null) return 0;
  const w = m.winning_option;
  const stake = mine.filter((b) => b.option_index === w).reduce((s, b) => s + Number(b.amount), 0);
  if (stake === 0 || pools[w] === 0) return 0;
  return Math.floor((stake * Number(m.payout_pool)) / pools[w]);
}
