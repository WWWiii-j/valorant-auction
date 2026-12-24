-- ============================================================================
-- Valorant Auction — 016 security hardening
-- Applies approved audit fixes:
--   #1  Restrict public SELECT RLS on players & leaders via _vca_can_read_auction
--   #2  Remove auto-linking on auth.users INSERT (prevent pre-hijacking)
--   #4  Mandatory squad-slot budget reserve check inside _vca_place_bid
--   #5  Consistent lock order (auctions -> lots -> teams), budget_remaining >= 0,
--       and block admin budget reductions below a team's active leading bid
--   #6  Restrict process_clock() execute to authenticated + fast early-exit
--   #7  Atomic admin_clear_team_squad(p_team_id) RPC
--   #10 Partial unique indexes on lower(trim(ign)) and lower(trim(contact_email))
--   #11 Integer/finite bid validation + team.auction_id match in _vca_place_bid
--   #12 500ms per-leader cooldown + anti-snipe cap (25 extensions / 5 min max)
--   #16 Drop players from supabase_realtime & reset replica identity on players/leaders
-- ============================================================================

-- ----------------------------------------------------------------------------
-- #16 Remove public.players from Realtime publication & reset replica identity
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'players'
  ) then
    alter publication supabase_realtime drop table public.players;
  end if;
end;
$$;

alter table public.players replica identity default;
alter table public.leaders replica identity default;

-- ----------------------------------------------------------------------------
-- #1 Restrict pre-auction / private SELECT reads on players and leaders
-- ----------------------------------------------------------------------------
drop policy if exists "public read players" on public.players;
create policy "public read players" on public.players
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.auction_players ap
       where ap.player_id = players.id
         and public._vca_can_read_auction(ap.auction_id)
    )
  );

drop policy if exists "public read leaders" on public.leaders;
create policy "public read leaders" on public.leaders
  for select to anon, authenticated
  using (
    public.is_admin()
    or user_id = auth.uid()
    or exists (
      select 1 from public.teams t
       where t.id = leaders.team_id
         and public._vca_can_read_auction(t.auction_id)
    )
  );

-- ----------------------------------------------------------------------------
-- #2 Remove auto-linking on auth.users INSERT to prevent leader pre-hijacking
-- (admin-manage-leader handles user creation & explicit linking.)
-- ----------------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  return new;
end;
$$;

-- Only auto-link on leaders INSERT/UPDATE when the auth user is confirmed and not an admin.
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
       and u.email_confirmed_at is not null
       and coalesce(u.raw_app_meta_data ->> 'role', '') <> 'admin'
       and not exists (
         select 1 from public.leaders l
          where l.user_id = u.id
            and l.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
       )
     limit 1;
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- #5 Budget constraints on public.teams
-- ----------------------------------------------------------------------------
alter table public.teams drop constraint if exists teams_budget_total_pos;
alter table public.teams
  add constraint teams_budget_total_pos check (budget_total > 0);

alter table public.teams drop constraint if exists teams_budget_remaining_nonneg;
alter table public.teams
  add constraint teams_budget_remaining_nonneg check (budget_remaining >= 0);

-- ----------------------------------------------------------------------------
-- #10 Duplicate player prevention (partial unique indexes)
-- ----------------------------------------------------------------------------
create unique index if not exists idx_players_ign_unique
  on public.players (lower(trim(ign)))
  where nullif(trim(ign), '') is not null;

create unique index if not exists idx_players_contact_email_unique
  on public.players (lower(trim(contact_email)))
  where nullif(trim(contact_email), '') is not null;

-- ----------------------------------------------------------------------------
-- #12 Anti-snipe extension tracking columns on public.lots
-- ----------------------------------------------------------------------------
alter table public.lots add column if not exists extension_count integer not null default 0;
alter table public.lots add column if not exists max_ends_at timestamptz;

-- ----------------------------------------------------------------------------
-- #5 Enforce non-negative budget inside _vca_add_tx
-- ----------------------------------------------------------------------------
create or replace function public._vca_add_tx(
  p_auction_id uuid,
  p_team_id uuid,
  p_amount numeric,
  p_type text,
  p_description text,
  p_player_id uuid default null,
  p_lot_id uuid default null,
  p_bid_id uuid default null,
  p_reason text default '',
  p_actor_name text default 'System',
  p_reverses uuid default null
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams;
  v_tx public.transactions;
  v_amount numeric := round(coalesce(p_amount, 0), 2);
  v_next_budget numeric;
begin
  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;

  v_next_budget := round(v_team.budget_remaining + v_amount, 2);
  if v_next_budget < 0 then
    raise exception 'Insufficient remaining budget for this transaction.';
  end if;

  insert into public.transactions (
    auction_id, team_id, lot_id, player_id, bid_id, type, amount,
    budget_before, budget_after, description, reason, created_by_name, reverses_transaction_id
  )
  values (
    p_auction_id, p_team_id, p_lot_id, p_player_id, p_bid_id, p_type, v_amount,
    v_team.budget_remaining, v_next_budget,
    coalesce(p_description, ''), coalesce(p_reason, ''), coalesce(p_actor_name, 'System'), p_reverses
  )
  returning * into v_tx;

  update public.teams
     set budget_remaining = v_next_budget,
         updated_at = now()
   where id = p_team_id;

  return v_tx;
end;
$$;

-- ----------------------------------------------------------------------------
-- #12 Set max_ends_at and reset extension_count when bidding begins
-- ----------------------------------------------------------------------------
create or replace function public._vca_start_bidding_lot(p_lot_id uuid)
returns public.lots
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot public.lots;
  v_auction public.auctions;
  v_entry public.auction_players;
  v_player public.players;
  v_now timestamptz := now();
begin
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null then
    raise exception 'Lot not found.';
  end if;
  select * into v_auction from public.auctions where id = v_lot.auction_id;

  update public.lots
     set status = 'bidding',
         starts_at = v_now,
         ends_at = v_now + make_interval(secs => v_auction.bid_timer_seconds),
         max_ends_at = v_now + interval '5 minutes',
         extension_count = 0,
         paused_remaining_ms = null,
         paused_at = null,
         paused_from_status = null,
         version = v_lot.version + 1,
         updated_at = v_now
   where id = v_lot.id
   returning * into v_lot;

  select * into v_entry from public.auction_players where id = v_lot.auction_player_id;
  select * into v_player from public.players where id = v_lot.player_id;

  perform public._vca_log(
    v_lot.auction_id,
    'scouting_ended',
    'Scouting done. Bidding is open' || case when v_player.ign is not null then ' for ' || v_player.ign else '' end || '.',
    v_lot.id, null, v_lot.player_id,
    jsonb_build_object('player_id', v_lot.player_id)
  );

  return v_lot;
end;
$$;

revoke execute on function public._vca_start_bidding_lot(uuid) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- #4, #5, #11, #12 Hardened _vca_place_bid
-- Consistent lock order: auctions -> lots -> teams
-- ----------------------------------------------------------------------------
create or replace function public._vca_place_bid(
  p_lot_id uuid,
  p_team_id uuid,
  p_amount numeric,
  p_actor_name text,
  p_leader_id uuid,
  p_role text
)
returns public.bids
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction_id uuid;
  v_auction public.auctions;
  v_lot public.lots;
  v_team public.teams;
  v_entry public.auction_players;
  v_player public.players;
  v_bid public.bids;
  v_now timestamptz := now();
  v_min numeric;
  v_inc numeric := 10;
  v_tier jsonb;
  v_squad integer;
  v_min_squad integer;
  v_slots_needed_after integer;
  v_min_base numeric := 0;
  v_reserve numeric := 0;
  v_remaining_ms numeric;
  v_extension numeric;
  v_max_ends timestamptz;
  v_new_ends timestamptz;
  v_new_ext_count integer;
  v_amount numeric;
begin
  -- Validate bid amount early (reject null, NaN, Infinity, non-integers)
  if p_amount is null
     or p_amount = 'NaN'::numeric
     or p_amount = 'Infinity'::numeric
     or p_amount = '-Infinity'::numeric then
    raise exception 'Enter a valid bid amount.';
  end if;
  if p_amount <> trunc(p_amount) then
    raise exception 'Bids must be whole credit amounts.';
  end if;
  v_amount := p_amount;

  -- Resolve auction_id without locking, then lock strictly: auctions -> lots -> teams
  select auction_id into v_auction_id from public.lots where id = p_lot_id;
  if v_auction_id is null then
    raise exception 'Lot not found.';
  end if;
  select * into v_auction from public.auctions where id = v_auction_id for update;
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null then
    raise exception 'Lot not found.';
  end if;

  if v_auction.status <> 'live' then
    raise exception 'The auction is not live.';
  end if;
  if v_lot.status = 'scouting' or (v_lot.status = 'paused' and v_lot.paused_from_status = 'scouting') then
    raise exception 'Bidding is closed during the scouting phase.';
  end if;
  if v_lot.status = 'paused' then
    raise exception 'Bidding is paused.';
  end if;
  if v_lot.status <> 'bidding' then
    raise exception 'Bidding is closed for this lot.';
  end if;
  if v_lot.ends_at is not null and v_now >= v_lot.ends_at then
    perform public._vca_settle_lot(v_lot.id, 'timer', false);
    raise exception 'Time is up. Bidding is closed.';
  end if;

  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;
  if v_team.auction_id <> v_auction.id then
    raise exception 'Team is not part of this auction.';
  end if;
  if not v_team.is_active then
    raise exception 'This team is inactive.';
  end if;
  if v_lot.leading_team_id = p_team_id then
    raise exception 'Your team is already the leading bidder.';
  end if;

  -- ~500 ms per-leader cooldown to curb scripted spam
  if p_leader_id is not null and exists (
    select 1 from public.bids b
     where b.lot_id = v_lot.id
       and b.leader_id = p_leader_id
       and b.created_at > v_now - interval '500 milliseconds'
  ) then
    raise exception 'Please wait a moment before placing another bid.';
  end if;

  if v_lot.current_bid is null then
    v_min := v_lot.opening_price;
  else
    for v_tier in
      select value from jsonb_array_elements(coalesce(v_auction.bid_increment_tiers, '[]'::jsonb))
      order by coalesce((value ->> 'min')::numeric, 0)
    loop
      if (v_tier ->> 'min') is not null
         and coalesce((v_tier ->> 'increment')::numeric, 0) > 0
         and v_lot.current_bid >= (v_tier ->> 'min')::numeric then
        v_inc := (v_tier ->> 'increment')::numeric;
      end if;
    end loop;
    v_min := v_lot.current_bid + v_inc;
  end if;

  if v_amount < v_min then
    raise exception 'Minimum bid is % credits.', v_min;
  end if;
  if v_amount > v_team.budget_remaining then
    raise exception 'Not enough budget for this bid.';
  end if;

  select * into v_entry from public.auction_players where id = v_lot.auction_player_id;
  select * into v_player from public.players where id = v_entry.player_id;

  select count(*) into v_squad
    from public.auction_players
   where auction_id = v_auction.id and pool_status = 'sold' and team_id = p_team_id;

  if exists (
    select 1 from public.auction_players
     where auction_id = v_auction.id and pool_status = 'sold'
       and team_id = p_team_id and player_id = v_player.id
  ) then
    raise exception 'This player is already in your squad.';
  end if;

  if v_squad >= coalesce(v_team.max_squad_size, v_auction.max_squad_size) then
    raise exception 'Squad is full.';
  end if;

  -- Mandatory squad-slot budget reserve check (COALESCE so NULL never bypasses)
  v_min_squad := coalesce(v_team.min_squad_size, v_auction.min_squad_size);
  v_slots_needed_after := greatest(0, v_min_squad - v_squad - 1);
  if v_slots_needed_after > 0 then
    select coalesce(min(ap.base_price), 0) into v_min_base
      from public.auction_players ap
     where ap.auction_id = v_auction.id
       and ap.pool_status = 'pending'
       and ap.id <> v_lot.auction_player_id;
    v_reserve := round(v_slots_needed_after * coalesce(v_min_base, 0), 2);
    if v_team.budget_remaining - v_amount < v_reserve then
      raise exception 'Must keep at least % credits reserved for % remaining mandatory squad slot(s).', v_reserve, v_slots_needed_after;
    end if;
  end if;

  update public.bids set status = 'outbid' where lot_id = v_lot.id and status = 'leading';

  -- Anti-snipe extension with generous cap (max 25 extensions OR 5 minutes per lot)
  v_max_ends := coalesce(v_lot.max_ends_at, v_lot.starts_at + interval '5 minutes');
  v_new_ext_count := coalesce(v_lot.extension_count, 0);
  v_new_ends := v_lot.ends_at;

  if v_new_ext_count < 25 and v_now < v_max_ends then
    v_remaining_ms := greatest(0, extract(epoch from (coalesce(v_lot.ends_at, v_now) - v_now)) * 1000);
    if v_remaining_ms < v_auction.late_bid_window_seconds * 1000 then
      v_extension := v_auction.late_extension_seconds;
    else
      v_extension := v_auction.bid_extension_seconds;
    end if;
    if v_extension > 0 then
      v_new_ends := least(
        v_max_ends,
        v_now + (
          least(v_auction.bid_timer_seconds * 1000, v_remaining_ms + v_extension * 1000)
          * interval '1 millisecond'
        )
      );
      v_new_ext_count := v_new_ext_count + 1;
    end if;
  end if;

  insert into public.bids (
    auction_id, lot_id, team_id, amount, leader_id, placed_by_name, placed_by_role, status
  )
  values (
    v_auction.id, v_lot.id, p_team_id, v_amount, p_leader_id,
    coalesce(p_actor_name, ''), coalesce(p_role, 'leader'), 'leading'
  )
  returning * into v_bid;

  update public.lots
     set current_bid = v_amount,
         leading_team_id = p_team_id,
         leading_bid_id = v_bid.id,
         leading_leader_name = p_actor_name,
         bid_count = (select count(*) from public.bids where lot_id = v_lot.id and status <> 'voided'),
         ends_at = v_new_ends,
         extension_count = v_new_ext_count,
         max_ends_at = v_max_ends,
         version = v_lot.version + 1,
         updated_at = v_now
   where id = v_lot.id;

  perform public._vca_log(
    v_auction.id, 'bid_placed',
    v_team.name || ' bid ' || v_amount || ' credits for ' || coalesce(v_player.ign, 'player'),
    v_lot.id, v_team.id, v_player.id,
    jsonb_build_object('amount', v_amount, 'bid_id', v_bid.id)
  );

  return v_bid;
end;
$$;

-- ----------------------------------------------------------------------------
-- #5 Block lowering a team's budget below its active leading bid
-- Consistent lock order: auctions -> lots -> teams
-- ----------------------------------------------------------------------------
create or replace function public.admin_adjust_budget(p_team_id uuid, p_delta numeric, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction_id uuid;
  v_auction public.auctions;
  v_active_lot public.lots;
  v_team public.teams;
  v_amount numeric := round(coalesce(p_delta, 0), 2);
  v_next_budget numeric;
  v_reason text := trim(coalesce(p_reason, ''));
  v_actor text := public._vca_actor_name();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  if p_delta is null or p_delta = 'NaN'::numeric or p_delta = 'Infinity'::numeric or p_delta = '-Infinity'::numeric then
    raise exception 'Enter a valid adjustment amount.';
  end if;
  if v_amount = 0 then
    raise exception 'Enter a non-zero adjustment.';
  end if;
  if v_reason = '' then
    raise exception 'A reason is required for every budget adjustment.';
  end if;

  select auction_id into v_auction_id from public.teams where id = p_team_id;
  if v_auction_id is null then
    raise exception 'Team not found.';
  end if;

  select * into v_auction from public.auctions where id = v_auction_id for update;
  select * into v_active_lot
    from public.lots
   where auction_id = v_auction_id
     and status in ('bidding', 'paused')
     and leading_team_id = p_team_id
   order by lot_number desc
   limit 1 for update;
  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;

  v_next_budget := round(v_team.budget_remaining + v_amount, 2);
  if v_next_budget < 0 then
    raise exception 'Budget remaining cannot go below zero.';
  end if;
  if v_active_lot.id is not null and v_next_budget < coalesce(v_active_lot.current_bid, 0) then
    raise exception 'Cannot reduce budget below this team''s active leading bid (% credits).', v_active_lot.current_bid;
  end if;

  perform public._vca_add_tx(
    v_team.auction_id, v_team.id, v_amount, 'adjustment',
    'Budget adjustment · ' || v_reason,
    null, null, null, v_reason, v_actor, null
  );
  perform public._vca_audit(
    v_team.auction_id, v_actor, 'budget_adjusted', 'team',
    case when v_amount > 0 then 'Credited ' else 'Debited ' end || abs(v_amount) || ' credits '
      || case when v_amount > 0 then 'to ' else 'from ' end || v_team.name || '. Reason: ' || v_reason,
    v_team.id
  );
end;
$$;

create or replace function public.admin_save_team(p_input jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
  v_active_lot public.lots;
  v_team public.teams;
  v_now timestamptz := now();
  v_budget numeric;
  v_delta numeric;
  v_next_budget numeric;
  v_short text;
  v_name text;
  v_actor text := public._vca_actor_name();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_auction from public.auctions order by created_at desc limit 1 for update;
  if v_auction.id is null then
    raise exception 'No auction found.';
  end if;

  v_name := trim(coalesce(p_input ->> 'name', ''));
  v_short := upper(left(trim(coalesce(p_input ->> 'short_name', '')), 5));
  v_budget := coalesce((p_input ->> 'budget_total')::numeric, 0);
  if v_name = '' or v_short = '' then
    raise exception 'Team name and short code are required.';
  end if;
  if v_budget <= 0 or v_budget = 'NaN'::numeric or v_budget = 'Infinity'::numeric then
    raise exception 'Team budget must be greater than zero.';
  end if;
  if nullif(p_input ->> 'min_squad_size', '') is not null
     and nullif(p_input ->> 'max_squad_size', '') is not null
     and (p_input ->> 'max_squad_size')::integer < (p_input ->> 'min_squad_size')::integer then
    raise exception 'Max squad size must be at least the minimum.';
  end if;

  if nullif(p_input ->> 'id', '') is not null then
    select * into v_active_lot
      from public.lots
     where auction_id = v_auction.id
       and status in ('bidding', 'paused')
       and leading_team_id = (p_input ->> 'id')::uuid
     order by lot_number desc
     limit 1 for update;

    select * into v_team from public.teams where id = (p_input ->> 'id')::uuid for update;
    if v_team.id is null then
      raise exception 'Team not found.';
    end if;
    if exists (select 1 from public.teams where auction_id = v_auction.id and short_name = v_short and id <> v_team.id) then
      raise exception 'That short code is already in use.';
    end if;

    if v_budget <> v_team.budget_total then
      v_delta := round(v_budget - v_team.budget_total, 2);
      v_next_budget := round(v_team.budget_remaining + v_delta, 2);
      if v_next_budget < 0 then
        raise exception 'Cannot lower budget cap below what this team has already spent.';
      end if;
      if v_active_lot.id is not null and v_next_budget < coalesce(v_active_lot.current_bid, 0) then
        raise exception 'Cannot reduce budget below this team''s active leading bid (% credits).', v_active_lot.current_bid;
      end if;
    end if;

    update public.teams
       set name = v_name,
           short_name = v_short,
           primary_color = coalesce(nullif(p_input ->> 'primary_color', ''), primary_color),
           secondary_color = coalesce(nullif(p_input ->> 'secondary_color', ''), secondary_color),
           logo_url = nullif(p_input ->> 'logo_url', ''),
           min_squad_size = nullif(p_input ->> 'min_squad_size', '')::integer,
           max_squad_size = nullif(p_input ->> 'max_squad_size', '')::integer,
           sort_order = coalesce(nullif(p_input ->> 'sort_order', '')::integer, sort_order),
           is_active = coalesce((p_input ->> 'is_active')::boolean, true),
           updated_at = v_now
     where id = v_team.id;

    if v_budget <> v_team.budget_total then
      perform public._vca_add_tx(
        v_auction.id, v_team.id, v_delta, 'adjustment',
        'Team budget cap changed', null, null, null, 'Budget cap updated in team settings', v_actor, null
      );
      update public.teams set budget_total = v_budget where id = v_team.id;
    end if;

    perform public._vca_audit(v_auction.id, v_actor, 'team_updated', 'team', 'Updated team ' || v_name, v_team.id);
  else
    if exists (select 1 from public.teams where auction_id = v_auction.id and short_name = v_short) then
      raise exception 'That short code is already in use.';
    end if;

    insert into public.teams (
      auction_id, name, short_name, primary_color, secondary_color, logo_url,
      budget_total, budget_remaining, min_squad_size, max_squad_size, sort_order, is_active
    )
    values (
      v_auction.id, v_name, v_short,
      coalesce(nullif(p_input ->> 'primary_color', ''), '#E15F03'),
      coalesce(nullif(p_input ->> 'secondary_color', ''), '#14110F'),
      nullif(p_input ->> 'logo_url', ''),
      v_budget, v_budget,
      nullif(p_input ->> 'min_squad_size', '')::integer,
      nullif(p_input ->> 'max_squad_size', '')::integer,
      coalesce(nullif(p_input ->> 'sort_order', '')::integer, (select count(*) + 1 from public.teams where auction_id = v_auction.id)),
      coalesce((p_input ->> 'is_active')::boolean, true)
    )
    returning * into v_team;

    perform public._vca_audit(v_auction.id, v_actor, 'team_created', 'team', 'Created team ' || v_team.name || ' with ' || v_team.budget_total || ' credits', v_team.id);
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- #6 Restrict process_clock() to authenticated + early exit before advisory lock
-- ----------------------------------------------------------------------------
create or replace function public.process_clock(p_auction_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
  v_active public.lots;
  v_latest public.lots;
  v_next public.auction_players;
  v_now timestamptz := now();
  v_needs_work boolean := false;
  v_target_id uuid;
  i integer;
begin
  -- Fast read-only check before taking advisory/row locks
  if p_auction_id is null then
    select id into v_target_id from public.auctions where status = 'live' order by created_at desc limit 1;
  else
    select id into v_target_id from public.auctions where id = p_auction_id and status = 'live';
  end if;
  if v_target_id is null then
    return;
  end if;

  select * into v_active
    from public.lots
   where auction_id = v_target_id and status in ('scouting', 'bidding', 'paused')
   order by lot_number desc limit 1;

  if v_active.id is not null then
    if v_active.status in ('scouting', 'bidding') and v_active.ends_at is not null and v_active.ends_at <= v_now then
      v_needs_work := true;
    end if;
  else
    select * into v_latest
      from public.lots
     where auction_id = v_target_id
     order by lot_number desc limit 1;
    if v_latest.id is null or (v_latest.status in ('sold', 'unsold') and v_latest.next_advance_at is not null and v_latest.next_advance_at <= v_now) or v_latest.status = 'cancelled' then
      v_needs_work := true;
    end if;
  end if;

  if not v_needs_work then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('vca_process_clock'));

  select * into v_auction from public.auctions where id = v_target_id for update;
  if v_auction.id is null or v_auction.status <> 'live' then
    return;
  end if;

  for i in 1..10 loop
    v_active := null;
    v_latest := null;
    v_next := null;

    select * into v_active
      from public.lots
     where auction_id = v_auction.id and status in ('scouting', 'bidding', 'paused')
     order by lot_number desc limit 1 for update;

    if v_active.id is not null then
      if v_active.status = 'scouting' and v_active.ends_at is not null and v_active.ends_at <= v_now then
        perform public._vca_start_bidding_lot(v_active.id);
        continue;
      end if;
      if v_active.status = 'bidding' and v_active.ends_at is not null and v_active.ends_at <= v_now then
        perform public._vca_settle_lot(v_active.id, 'timer', false);
        continue;
      end if;
      return;
    end if;

    select * into v_latest
      from public.lots
     where auction_id = v_auction.id
     order by lot_number desc limit 1;

    if v_latest.id is not null and v_latest.status in ('sold', 'unsold') then
      if not v_auction.auto_advance then
        return;
      end if;
      if v_latest.next_advance_at is null or v_latest.next_advance_at > v_now then
        return;
      end if;
      update public.lots set next_advance_at = null, updated_at = v_now where id = v_latest.id;
    end if;

    select * into v_next
      from public.auction_players
     where auction_id = v_auction.id and pool_status = 'pending'
     order by lot_order asc, created_at asc
     limit 1 for update;

    if v_next.id is null then
      if v_latest.id is null or v_latest.status in ('sold', 'unsold', 'cancelled') then
        update public.auctions set status = 'completed', updated_at = v_now where id = v_auction.id;
        perform public._vca_log(v_auction.id, 'auction_completed', 'Auction complete. All lots have been closed.');
      end if;
      return;
    end if;

    perform public._vca_open_lot(v_auction, v_next);
    return;
  end loop;
end;
$$;

revoke execute on function public.process_clock(uuid) from public, anon;
grant execute on function public.process_clock(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- #7 Atomic admin_clear_team_squad(p_team_id)
-- Consistent lock order: auctions -> lots -> teams -> auction_players
-- ----------------------------------------------------------------------------
create or replace function public.admin_clear_team_squad(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction_id uuid;
  v_auction public.auctions;
  v_team public.teams;
  v_count integer := 0;
  v_refund numeric := 0;
  v_now timestamptz := now();
  v_actor text := public._vca_actor_name();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;

  select auction_id into v_auction_id from public.teams where id = p_team_id;
  if v_auction_id is null then
    raise exception 'Team not found.';
  end if;

  select * into v_auction from public.auctions where id = v_auction_id for update;

  if exists (
    select 1 from public.lots
     where auction_id = v_auction_id
       and status in ('scouting', 'bidding', 'paused')
       and leading_team_id = p_team_id
  ) then
    raise exception 'This team is leading the active lot. Settle or void the bid before clearing the squad.';
  end if;

  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;

  -- Lock all squad rows atomically before computing refund
  perform 1 from public.auction_players where team_id = p_team_id for update;

  select count(*), coalesce(sum(coalesce(sale_price, 0)), 0)
    into v_count, v_refund
    from public.auction_players
   where team_id = p_team_id;

  if v_count = 0 then
    raise exception 'This team has no players to clear.';
  end if;

  v_refund := round(v_refund, 2);
  if v_refund > 0 then
    perform public._vca_add_tx(
      v_team.auction_id, v_team.id, v_refund, 'correction',
      'Team squad cleared (' || v_count || ' player' || case when v_count = 1 then '' else 's' end || ')',
      null, null, null, 'Team squad cleared by admin', v_actor, null
    );
  end if;

  update public.auction_players
     set pool_status = 'pending',
         team_id = null,
         sale_price = null,
         updated_at = v_now
   where team_id = p_team_id;

  perform public._vca_audit(
    v_team.auction_id, v_actor, 'team_squad_cleared', 'team',
    'Cleared ' || v_count || ' player(s) from ' || v_team.name || ' and refunded ' || v_refund || ' credits',
    v_team.id
  );
end;
$$;

revoke execute on function public.admin_clear_team_squad(uuid) from public, anon;
grant execute on function public.admin_clear_team_squad(uuid) to authenticated;
