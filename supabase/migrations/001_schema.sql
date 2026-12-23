-- ============================================================================
-- Valorant Auction — 001 schema, RLS, grants, realtime
-- Run in Supabase Studio → SQL Editor.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

create table if not exists public.auctions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  subtitle text not null default '',
  description text not null default '',
  hero_line_one text not null default 'Sixty players.',
  hero_line_two text not null default 'Eight teams.',
  hero_line_three text not null default 'Who gets who?',
  registration_url text not null default '',
  venue text not null default '',
  season text not null default '',
  status text not null default 'scheduled' check (status in ('draft', 'scheduled', 'live', 'completed', 'cancelled')),
  is_public boolean not null default true,
  scheduled_start_at timestamptz,
  currency_symbol text not null default 'CR',
  budget_total numeric not null default 1000,
  min_squad_size integer not null default 5,
  max_squad_size integer not null default 8,
  bid_timer_seconds integer not null default 15,
  bid_extension_seconds integer not null default 3,
  late_bid_window_seconds integer not null default 2,
  late_extension_seconds integer not null default 4,
  sold_display_seconds integer not null default 6,
  unsold_display_seconds integer not null default 3,
  auto_advance boolean not null default true,
  auto_start boolean not null default true,
  allow_leader_bids boolean not null default true,
  bid_increment_tiers jsonb not null default '[{"min": 0, "increment": 10}]'::jsonb,
  role_limits jsonb not null default '{}'::jsonb,
  rank_base_prices jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  name text not null,
  short_name text not null,
  primary_color text not null default '#E15F03',
  secondary_color text not null default '#14110F',
  logo_url text,
  budget_total numeric not null default 1000,
  budget_remaining numeric not null default 1000,
  min_squad_size integer,
  max_squad_size integer,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (auction_id, short_name)
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  ign text not null,
  college text not null default '',
  role text not null default 'flex' check (role in ('duelist', 'controller', 'initiator', 'sentinel', 'flex')),
  secondary_role text check (secondary_role is null or secondary_role in ('duelist', 'controller', 'initiator', 'sentinel', 'flex')),
  rank text not null default 'Unranked',
  peak_rank text,
  main_agents text[],
  tracker_url text,
  stats jsonb,
  photo_url text,
  bio text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.leaders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text not null unique,
  display_name text not null,
  phone text not null default '',
  college text not null default '',
  photo_url text,
  status text not null default 'active' check (status in ('invited', 'active', 'suspended')),
  team_id uuid references public.teams(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.auction_players (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  player_id uuid not null references public.players(id),
  base_price numeric not null default 50,
  lot_order integer not null default 0,
  pool_status text not null default 'pending' check (pool_status in ('pending', 'active', 'sold', 'unsold', 'withdrawn')),
  team_id uuid references public.teams(id) on delete set null,
  sale_price numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (auction_id, player_id)
);

create table if not exists public.lots (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  auction_player_id uuid not null references public.auction_players(id),
  player_id uuid not null references public.players(id),
  lot_number integer not null,
  status text not null default 'bidding' check (status in ('bidding', 'paused', 'sold', 'unsold', 'cancelled')),
  opening_price numeric not null default 0,
  current_bid numeric,
  leading_team_id uuid references public.teams(id) on delete set null,
  leading_bid_id uuid,
  leading_leader_name text,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  paused_remaining_ms bigint,
  paused_at timestamptz,
  sold_price numeric,
  sold_to_team_id uuid references public.teams(id) on delete set null,
  closed_at timestamptz,
  closed_reason text,
  next_advance_at timestamptz,
  bid_count integer not null default 0,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bids (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  lot_id uuid not null references public.lots(id) on delete cascade,
  team_id uuid not null references public.teams(id),
  amount numeric not null,
  leader_id uuid references public.leaders(id) on delete set null,
  placed_by_name text not null default '',
  placed_by_role text not null default 'leader' check (placed_by_role in ('leader', 'admin')),
  status text not null default 'leading' check (status in ('leading', 'outbid', 'winning', 'voided')),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  team_id uuid not null references public.teams(id),
  lot_id uuid references public.lots(id) on delete set null,
  player_id uuid references public.players(id) on delete set null,
  bid_id uuid references public.bids(id) on delete set null,
  type text not null check (type in ('sale', 'manual_sale', 'adjustment', 'sale_reversal', 'correction')),
  amount numeric not null default 0,
  budget_before numeric not null default 0,
  budget_after numeric not null default 0,
  description text not null default '',
  reason text not null default '',
  created_by_name text not null default 'System',
  reverses_transaction_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  lot_id uuid references public.lots(id) on delete set null,
  team_id uuid references public.teams(id) on delete set null,
  player_id uuid references public.players(id) on delete set null,
  type text not null,
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  actor_name text not null default 'System',
  action text not null,
  entity_type text not null default '',
  entity_id uuid,
  summary text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_teams_auction on public.teams(auction_id);
create index if not exists idx_leaders_team on public.leaders(team_id);
create index if not exists idx_leaders_user on public.leaders(user_id);
create index if not exists idx_players_ign on public.players(ign);
create index if not exists idx_auction_players_auction on public.auction_players(auction_id);
create index if not exists idx_auction_players_player on public.auction_players(player_id);
create index if not exists idx_lots_auction on public.lots(auction_id);
create index if not exists idx_lots_status on public.lots(auction_id, status);
create index if not exists idx_bids_lot on public.bids(lot_id);
create index if not exists idx_bids_auction on public.bids(auction_id);
create index if not exists idx_transactions_auction on public.transactions(auction_id);
create index if not exists idx_activity_auction on public.activity_events(auction_id, created_at desc);
create index if not exists idx_audit_auction on public.audit_logs(auction_id, created_at desc);

-- ----------------------------------------------------------------------------
-- updated_at trigger
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['auctions', 'teams', 'players', 'auction_players', 'lots', 'leaders'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- Auth helpers + leader linking
-- ----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select u.raw_app_meta_data ->> 'role' = 'admin' from auth.users u where u.id = auth.uid()),
    false
  );
$$;

create or replace function public._vca_actor_name()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    nullif((select u.raw_user_meta_data ->> 'display_name' from auth.users u where u.id = auth.uid()), ''),
    'Auction Admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.leaders
     set user_id = new.id, updated_at = now()
   where lower(email) = lower(new.email)
     and user_id is null;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.link_leader_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is null then
    select u.id into new.user_id
      from auth.users u
     where lower(u.email) = lower(new.email)
     limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists link_leader_user on public.leaders;
create trigger link_leader_user
before insert or update of email on public.leaders
for each row execute function public.link_leader_user();

-- ----------------------------------------------------------------------------
-- RLS
-- ----------------------------------------------------------------------------

alter table public.auctions enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.leaders enable row level security;
alter table public.auction_players enable row level security;
alter table public.lots enable row level security;
alter table public.bids enable row level security;
alter table public.transactions enable row level security;
alter table public.activity_events enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "public read auctions" on public.auctions;
create policy "public read auctions" on public.auctions
  for select to anon, authenticated
  using (is_public = true or public.is_admin());

drop policy if exists "admin write auctions" on public.auctions;
create policy "admin write auctions" on public.auctions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "public read teams" on public.teams;
create policy "public read teams" on public.teams
  for select to anon, authenticated using (true);

drop policy if exists "admin write teams" on public.teams;
create policy "admin write teams" on public.teams
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "public read players" on public.players;
create policy "public read players" on public.players
  for select to anon, authenticated using (true);

drop policy if exists "admin write players" on public.players;
create policy "admin write players" on public.players
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "public read auction_players" on public.auction_players;
create policy "public read auction_players" on public.auction_players
  for select to anon, authenticated using (true);

drop policy if exists "admin write auction_players" on public.auction_players;
create policy "admin write auction_players" on public.auction_players
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "public read lots" on public.lots;
create policy "public read lots" on public.lots
  for select to anon, authenticated using (true);

drop policy if exists "admin write lots" on public.lots;
create policy "admin write lots" on public.lots
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "public read bids" on public.bids;
create policy "public read bids" on public.bids
  for select to anon, authenticated using (true);

drop policy if exists "admin write bids" on public.bids;
create policy "admin write bids" on public.bids
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "public read activity" on public.activity_events;
create policy "public read activity" on public.activity_events
  for select to anon, authenticated using (true);

drop policy if exists "admin write activity" on public.activity_events;
create policy "admin write activity" on public.activity_events
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "public read leaders" on public.leaders;
create policy "public read leaders" on public.leaders
  for select to anon, authenticated using (true);

drop policy if exists "admin write leaders" on public.leaders;
create policy "admin write leaders" on public.leaders
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin read transactions" on public.transactions;
create policy "admin read transactions" on public.transactions
  for select to authenticated using (public.is_admin());

drop policy if exists "admin write transactions" on public.transactions;
create policy "admin write transactions" on public.transactions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin read audit" on public.audit_logs;
create policy "admin read audit" on public.audit_logs
  for select to authenticated using (public.is_admin());

drop policy if exists "admin write audit" on public.audit_logs;
create policy "admin write audit" on public.audit_logs
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- Table grants
-- ----------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select on public.auctions, public.teams, public.players, public.auction_players,
  public.lots, public.bids, public.activity_events to anon, authenticated;

grant select, insert, update, delete on public.auctions, public.teams, public.players,
  public.auction_players, public.lots, public.bids, public.activity_events to authenticated;

grant select, insert, update, delete on public.transactions, public.audit_logs to authenticated;

-- Leaders contains email/phone: revoke full-select and expose only public columns.
revoke all on public.leaders from anon, authenticated;
grant select (id, user_id, display_name, college, photo_url, team_id, status, created_at, updated_at)
  on public.leaders to anon, authenticated;
grant insert, update, delete on public.leaders to authenticated;

-- ----------------------------------------------------------------------------
-- Realtime
-- ----------------------------------------------------------------------------

alter table public.auctions replica identity full;
alter table public.teams replica identity full;
alter table public.players replica identity full;
alter table public.auction_players replica identity full;
alter table public.lots replica identity full;
alter table public.bids replica identity full;
alter table public.activity_events replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array['auctions', 'teams', 'players', 'auction_players', 'lots', 'bids', 'activity_events'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
