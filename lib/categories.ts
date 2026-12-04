export const CATEGORIES = ["Crypto", "Tech", "Sports", "Culture", "Business", "Politics", "Science", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];
export const normCategory = (c: unknown): Category =>
  (CATEGORIES as readonly string[]).includes(String(c)) ? (c as Category) : "Other";
