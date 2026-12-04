// Turns a time-ordered list of bets into the implied probability of each outcome over time.
export type Point = { t: number; p: number[] };

export function oddsHistory(n: number, bets: { option_index: number; amount: number | string; created_at: string }[], maxPoints = 60): Point[] {
  const pools = Array(n).fill(0);
  const pts: Point[] = [];
  for (const b of bets) {
    pools[b.option_index] += Number(b.amount);
    const total = pools.reduce((a, c) => a + c, 0);
    pts.push({ t: Date.parse(b.created_at), p: pools.map((x) => (total ? x / total : 0)) });
  }
  if (pts.length <= maxPoints) return pts;
  const step = (pts.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, i) => pts[Math.round(i * step)]);
}
