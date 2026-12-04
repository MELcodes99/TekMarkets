import { fetchTweet, marketDetails, Suggestion } from "@/lib/ai";
import { ok, fail, errMsg } from "@/lib/http";
import { aiLimit, limit, clientIp } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const slow = aiLimit(req);
    if (slow) return fail(slow, 429);
    const { tweetUrl, suggestion } = (await req.json()) as { tweetUrl: string; suggestion: Suggestion };
    const tweet = await fetchTweet(tweetUrl);
    const details = await marketDetails(tweet, suggestion);
    return ok({ details });
  } catch (e) {
    return fail(errMsg(e));
  }
}
