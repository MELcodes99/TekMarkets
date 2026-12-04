import { fetchTweet, suggestMarkets } from "@/lib/ai";
import { ok, fail, errMsg } from "@/lib/http";
import { aiLimit, limit, clientIp } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const slow = aiLimit(req);
    if (slow) return fail(slow, 429);
    const { tweetUrl } = await req.json();
    const tweet = await fetchTweet(String(tweetUrl || ""));
    const suggestions = await suggestMarkets(tweet);
    return ok({ tweet, suggestions });
  } catch (e) {
    return fail(errMsg(e));
  }
}
