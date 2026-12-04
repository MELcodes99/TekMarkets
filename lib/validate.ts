import { MAX_CREATOR_FEE_BPS, MAX_OPTIONS, MIN_SEED } from "./rules";
import { CATEGORIES } from "./categories";

export type MarketInput = {
  title: string;
  description: string;
  rules: string;
  options: string[];
  image_url: string;
  source_url: string;
  tweet_url: string;
  start_ts: string; // ISO
  end_ts: string; // ISO
  creator_fee_bps: number;
  seeds: number[]; // base units per option
  category: string;
};

const isUrl = (s: string) => s === "" || /^https:\/\/\S{3,300}$/.test(s);

/** Same checks run in the browser (before paying) and on the server (before saving). */
export function validateMarket(m: MarketInput): string | null {
  if (!m.title?.trim() || m.title.length > 140) return "Title is required (max 140 characters)";
  if ((m.description || "").length > 600) return "Description is too long (max 600)";
  if ((m.rules || "").length > 600) return "Resolution rules are too long (max 600)";
  if (!Array.isArray(m.options) || m.options.length < 2 || m.options.length > MAX_OPTIONS)
    return `Markets need 2 to ${MAX_OPTIONS} options`;
  if (m.options.some((o) => !o?.trim() || o.length > 40)) return "Each option needs a label (max 40 characters)";
  if (new Set(m.options.map((o) => o.trim().toLowerCase())).size !== m.options.length) return "Options must be different";
  if (!isUrl(m.image_url) || !isUrl(m.source_url) || !isUrl(m.tweet_url)) return "Links must start with https://";
  const start = Date.parse(m.start_ts);
  const end = Date.parse(m.end_ts);
  if (!start || !end) return "Start and end dates are required";
  if (end <= start) return "End date must be after the start date";
  if (end <= Date.now() + 10 * 60 * 1000) return "End date must be at least 10 minutes from now";
  if (!Number.isInteger(m.creator_fee_bps) || m.creator_fee_bps < 0 || m.creator_fee_bps > MAX_CREATOR_FEE_BPS)
    return "Creator fee must be between 0% and 20%";
  if (!Array.isArray(m.seeds) || m.seeds.length !== m.options.length) return "Add a seed amount for every option";
  if (m.seeds.some((s) => !Number.isInteger(s) || s <= 0)) return "Every option needs some seed";
  if (m.seeds.reduce((a, b) => a + b, 0) < MIN_SEED) return "Total seed must be at least 5 USDC";
  if (!(CATEGORIES as readonly string[]).includes(m.category)) return "Pick a category";
  return null;
}
