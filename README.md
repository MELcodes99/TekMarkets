# TekMarkets

Turn any post on X into a prediction market. Paste a tweet link, the AI drafts five markets from it, you pick one, seed it with USDC and set your creator fee. Anyone can bet, and winners cash out in USDC on Solana.

Built for the Solana Foundation perpetuals and prediction markets hackathon.

## How it works

1. **Paste a post.** TekMarkets reads the tweet and an AI agent drafts five markets people would bet on: yes/no and multiple-choice, with a category.
2. **Pick and launch.** The agent writes the full market: description, resolution rules for each outcome, options, start and end dates, and a resolution source link. The creator can edit everything, upload an image, set a creator fee from 0% to 20% of the pot, and seed at least 5 USDC split across the outcomes.
3. **Bet.** Anyone with a Solana wallet bets USDC on any outcome. Odds move with every bet and are shown live with odds-history charts and payout multipliers.
4. **Resolve.** After the end date the creator picks the winning outcome. Their fee is paid instantly.
5. **Cash out.** Winners split the rest of the pot in proportion to their stake and withdraw USDC to their wallet.

If the creator never resolves within 7 days of the end date, the market is voided and everyone is refunded in full.

## Fees

| Fee | Paid by | Amount |
| --- | --- | --- |
| Seed fee | Creator, at launch | 0.5% of the seed, to the platform |
| Creator fee | Taken from the pot at resolution | 0% to 20%, set by the creator |
| Platform share | Taken from the creator fee | 1% of the creator fee |

Example: a 1,000 USDC pot with a 10% creator fee pays the creator 99 USDC, the platform 1 USDC, and splits 900 USDC between the winners.

## Why Solana

Every bet, seed and payout is a USDC transfer that settles in about a second for a fraction of a cent, which is what makes small bets on fast-moving posts practical. Every deposit is verified on chain before it counts, and every transaction links to Solscan.

## Architecture

- **App:** Next.js 16 (App Router), TypeScript, Solana wallet adapter (Phantom, Solflare, Backpack and other standard wallets).
- **AI agent:** reads public tweets through X's oEmbed endpoint and uses OpenAI (`gpt-4o-mini`) to draft markets and their resolution rules.
- **Settlement:** USDC on Solana mainnet. Bets and seeds are sent from the user's wallet to the TekMarkets treasury with a memo binding the payment to a specific market and outcome. The server reads the confirmed transaction, checks the mint, amount, destination, sender and memo, and records each signature once so it can never be reused.
- **Payouts:** creator fees, the platform share, winnings and refunds are sent from the treasury, each in a single all-or-nothing transaction. Double claims are blocked at the database level and there is a per-payout safety cap.
- **Ownership checks:** resolving and cashing out require a free signed message from the wallet, verified with ed25519 on the server.
- **Data:** Supabase (Postgres with row-level security, server-only access) and Supabase Storage for market images.

## Pages

- `/` featured market with odds chart, category bar, live activity feed, trending markets
- `/create` tweet to five AI-drafted markets, with a live preview of the market as you edit
- `/market/[id]` odds chart, outcomes with payout multipliers, betting, resolution and cash-out
- `/markets` search, filter and sort every market
- `/portfolio` your bets, winnings to cash out, and markets you created
- `/leaderboard` top creators and traders
- `/how-it-works` steps, fees and FAQ

## Run it locally

```bash
npm install
cp .env.example .env.local   # fill in your own values
# create the tables: run supabase/schema.sql in the Supabase SQL editor
npm run dev
```

Required settings are listed in `.env.example`: an OpenAI key, a Supabase project URL and secret key, a Solana RPC URL, a treasury keypair, and the treasury and fee wallet addresses. Never commit `.env.local`.
