-- Hamster Hub Live Betting & Race Schema
-- Run this in Supabase SQL Editor when deploying to production.

create table if not exists public.teams (
  id text primary key,
  name text not null,
  track_id text not null check (track_id in ('unity_3d', 'unity_2d', 'webapp', 'roblox')),
  judge_score integer check (judge_score is null or (judge_score >= 1 and judge_score <= 100)),
  order_index integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id text primary key,
  nickname text not null,
  track_id text not null check (track_id in ('unity_3d', 'unity_2d', 'webapp', 'roblox')),
  avatar_index integer not null default 1,
  coins integer not null default 100,
  streak integer not null default 0,
  best_streak integer not null default 0,
  last_bailout_round_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.rounds (
  id text primary key,
  team_id text not null references public.teams(id) on delete cascade,
  status text not null check (status in ('idle', 'open', 'locked', 'revealing', 'settled')),
  actual_score integer check (actual_score is null or (actual_score >= 1 and actual_score <= 100)),
  opened_at timestamptz not null default now(),
  settled_at timestamptz,
  track_bonus_awarded boolean not null default false
);

create table if not exists public.bets (
  id text primary key,
  round_id text not null references public.rounds(id) on delete cascade,
  player_id text not null references public.players(id) on delete cascade,
  predicted_score integer not null check (predicted_score >= 1 and predicted_score <= 100),
  wager integer not null check (wager > 0),
  payout integer,
  tier text check (tier is null or tier in ('jackpot', 'near', 'close', 'miss')),
  created_at timestamptz not null default now(),
  unique (round_id, player_id)
);

create index if not exists idx_players_coins on public.players (coins desc);
create index if not exists idx_bets_round on public.bets (round_id);

-- Enable Realtime publication
alter publication supabase_realtime add table public.teams;
alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.rounds;
alter publication supabase_realtime add table public.bets;

-- Permissive RLS for live camp event (no auth required for players)
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.rounds enable row level security;
alter table public.bets enable row level security;

create policy "Public read/write teams" on public.teams for all using (true) with check (true);
create policy "Public read/write players" on public.players for all using (true) with check (true);
create policy "Public read/write rounds" on public.rounds for all using (true) with check (true);
create policy "Public read/write bets" on public.bets for all using (true) with check (true);
