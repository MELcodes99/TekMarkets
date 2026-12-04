"use client";
import { useEffect, useState } from "react";
import type { MarketSummary } from "./MarketCard";

export function useMarkets() {
  const [markets, setMarkets] = useState<MarketSummary[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/markets")
      .then((r) => r.json())
      .then((d) => { if (d.error) setError(d.error); setMarkets(d.markets || []); })
      .catch(() => { setError("Couldn't load markets. Check your connection and refresh."); setMarkets([]); });
  }, []);
  return { markets, error };
}

export type Activity = { market_id: string; wallet: string; option_index: number; amount: number; created_at: string; signature: string; title: string; outcome: string; image_url: string; category?: string };

export function useActivity(pollMs = 15000) {
  const [items, setItems] = useState<Activity[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/activity").then((r) => r.json()).then((d) => alive && setItems(d.activity || [])).catch(() => alive && setItems([]));
    load();
    const t = setInterval(load, pollMs);
    return () => { alive = false; clearInterval(t); };
  }, [pollMs]);
  return items;
}

export function ago(iso: string) {
  const s = Math.max(1, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
