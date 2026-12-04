import "server-only";

// Simple in-memory rate limiter. Works on a single always-on server (e.g. Render).
// Protects the AI and upload routes from spam that would burn API credits.
const hits = new Map<string, number[]>();

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd ? fwd.split(",")[0] : req.headers.get("x-real-ip") || "unknown").trim();
}

/** Returns an error message if this key has gone over `max` requests in `windowMs`, else null. */
export function limit(key: string, max: number, windowMs: number): string | null {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    const wait = Math.ceil((windowMs - (now - list[0])) / 1000);
    return `Too many requests. Try again in ${wait < 90 ? `${wait} seconds` : `${Math.ceil(wait / 60)} minutes`}.`;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < 86_400_000)) hits.delete(k);
  return null;
}

/** AI routes: 8 per minute and 60 per day per visitor. */
export function aiLimit(req: Request): string | null {
  const ip = clientIp(req);
  return limit(`ai-min:${ip}`, 8, 60_000) || limit(`ai-day:${ip}`, 60, 86_400_000);
}
