-- TekMarkets schema. Run once in Supabase: SQL Editor > New query > paste > Run.

create table if not exists markets (
  id uuid primary key default gen_random_uuid(),
  creator text not null,
  title text not null,
  description text not null default '',
  rules text not null default '',
  options text[] not null,
  image_url text not null default '',
  source_url text not null default '',
  tweet_url text not null default '',
  start_ts timestamptz not null,
  end_ts timestamptz not null,
  creator_fee_bps int not null check (creator_fee_bps between 0 and 2000),
  status text not null default 'open', -- open | resolving | resolved | voided
  winning_option int,
  total_seed bigint not null,
  seed_fee bigint not null,
  creator_fee bigint not null default 0,
  platform_cut bigint not null default 0,
  payout_pool bigint not null default 0,
  resolve_signatures text[] not null default '{}',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists bets (
  id bigserial primary key,
  market_id uuid not null references markets(id) on delete cascade,
  wallet text not null,
  option_index int not null,
  amount bigint not null check (amount > 0),
  signature text not null,
  is_seed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists bets_market_idx on bets(market_id);

-- Every deposit transaction can only ever be used once.
create table if not exists used_signatures (
  signature text primary key,
  kind text not null,
  created_at timestamptz not null default now()
);

create table if not exists claims (
  market_id uuid not null references markets(id) on delete cascade,
  wallet text not null,
  amount bigint not null,
  status text not null default 'pending', -- pending | paid
  signature text,
  created_at timestamptz not null default now(),
  primary key (market_id, wallet)
);

-- Lock tables to the server only (the app uses the service role key on the server).
alter table markets enable row level security;
alter table bets enable row level security;
alter table used_signatures enable row level security;
alter table claims enable row level security;

-- Public bucket for market images.
insert into storage.buckets (id, name, public)
values ('market-images', 'market-images', true)
on conflict (id) do nothing;

-- v2: market categories
alter table markets add column if not exists category text not null default 'Other';
