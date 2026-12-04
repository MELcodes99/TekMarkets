import "server-only";
import { normCategory } from "./categories";

export type Tweet = { url: string; author: string; text: string };

export type Suggestion = {
  title: string;
  type: "yes_no" | "multiple";
  options: string[];
  why: string;
  category: string;
};

export type MarketDetails = {
  title: string;
  description: string;
  rules: string; // how each option resolves
  options: string[];
  start_date: string; // ISO
  end_date: string; // ISO
  resolution_source: string;
  category: string;
};

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&mdash;/g, "-");

/** Reads a public tweet through X's free oEmbed endpoint (no API key needed). */
export async function fetchTweet(rawUrl: string): Promise<Tweet> {
  const m = rawUrl.trim().match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([^/]+)\/status\/(\d+)/i);
  if (!m) throw new Error("That doesn't look like a tweet link");
  const url = `https://twitter.com/${m[1]}/status/${m[2]}`;
  const res = await fetch(
    `https://publish.twitter.com/oembed?omit_script=1&dnt=1&url=${encodeURIComponent(url)}`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error("Couldn't read that tweet. Is it public?");
  const data = (await res.json()) as { html: string; author_name: string };
  const p = data.html.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? "";
  const text = decode(p.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).trim();
  if (!text) throw new Error("That tweet has no text to work with");
  return { url: `https://x.com/${m[1]}/status/${m[2]}`, author: data.author_name, text };
}

async function askJson<T>(system: string, user: string): Promise<T> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY missing");
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      response_format: { type: "json_object" },
      temperature: 0.7,
      max_tokens: 1200,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI request failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content) as T;
}

const BASE_RULES = `You design prediction markets for TekMarkets, a Solana app where people bet USDC.
A good market: has an outcome that will be publicly verifiable, a clear deadline, and options that cover every outcome without overlapping.
Avoid markets about deaths, violence, or harm to private individuals. Keep titles under 110 characters and options under 35 characters.`;

export async function suggestMarkets(tweet: Tweet): Promise<Suggestion[]> {
  const today = new Date().toISOString().slice(0, 10);
  const out = await askJson<{ suggestions: Suggestion[] }>(
    BASE_RULES,
    `Today is ${today}. Tweet by ${tweet.author}:\n"""${tweet.text}"""\n\n` +
      `Suggest exactly 5 different markets people could bet on because of this tweet. Mix yes/no and multiple-choice (3 to 5 options). ` +
      `Return JSON: {"suggestions":[{"title":"question ending in ?","type":"yes_no"|"multiple","options":["Yes","No"] or [...],"why":"one short line on why people would bet","category":"one of Crypto, Tech, Sports, Culture, Business, Politics, Science, Other"}]}`
  );
  return (out.suggestions || []).slice(0, 5).map((s) => ({
    ...s,
    category: normCategory(s.category),
    options: s.type === "yes_no" ? ["Yes", "No"] : s.options.slice(0, 6),
  }));
}

export async function marketDetails(tweet: Tweet, pick: Suggestion): Promise<MarketDetails> {
  const now = new Date().toISOString();
  const d = await askJson<MarketDetails>(
    BASE_RULES,
    `Now is ${now}. Tweet by ${tweet.author}:\n"""${tweet.text}"""\n\nChosen market: ${JSON.stringify(pick)}\n\n` +
      `Write the full market. Return JSON with keys:\n` +
      `"title" (the question), "description" (2 to 3 sentences of context, under 450 characters), ` +
      `"rules" (exactly how each option wins, e.g. "Resolves YES if ... Resolves NO if ...", include timezone, under 450 characters), ` +
      `"options" (same options), "start_date" (ISO, usually now), "end_date" (ISO, when the outcome will be known), ` +
      `"resolution_source" (the best public URL to check the result, e.g. an official site or account; empty string if none), ` +
      `"category" (one of Crypto, Tech, Sports, Culture, Business, Politics, Science, Other).`
  );
  return {
    ...d,
    category: normCategory(d.category || pick.category),
    options: pick.type === "yes_no" ? ["Yes", "No"] : (d.options?.length ? d.options : pick.options).slice(0, 6),
  };
}
