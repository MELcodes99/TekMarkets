// Shared TekMarkets rules and math. Amounts are USDC base units (1 USDC = 1_000_000).
export const USDC_DECIMALS = 6;
export const MIN_SEED = 5_000_000; // 5 USDC
export const SEED_FEE_BPS = 50; // 0.5% of seed, paid by the creator on top of the seed
export const MAX_CREATOR_FEE_BPS = 2000; // up to 20% of the pot
export const PLATFORM_CUT_BPS = 100; // 1% of the creator fee
export const RESOLVE_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // creator has 7 days to resolve
export const MIN_BET = 1_000_000; // 1 USDC
export const MAX_OPTIONS = 6;

export const toUnits = (usdc: number) => Math.round(usdc * 1_000_000);
export const fromUnits = (units: number) => units / 1_000_000;
export const fmtUsdc = (units: number) =>
  fromUnits(units).toLocaleString(undefined, { maximumFractionDigits: 4 });

export const seedFee = (totalSeed: number) => Math.floor((totalSeed * SEED_FEE_BPS) / 10_000);

export function settlement(totalPool: number, creatorFeeBps: number) {
  const creatorFee = Math.floor((totalPool * creatorFeeBps) / 10_000);
  const platformCut = Math.floor((creatorFee * PLATFORM_CUT_BPS) / 10_000);
  return {
    creatorFee,
    platformCut,
    creatorTake: creatorFee - platformCut,
    payoutPool: totalPool - creatorFee,
  };
}

export const memoFor = {
  create: (nonce: string) => `tek:create:${nonce}`,
  bet: (marketId: string, option: number) => `tek:bet:${marketId}:${option}`,
};

export const authMessage = {
  resolve: (marketId: string, choice: string, ts: number) =>
    `TekMarkets: resolve market ${marketId} as ${choice} at ${ts}`,
  claim: (marketId: string, ts: number) => `TekMarkets: claim from market ${marketId} at ${ts}`,
};
