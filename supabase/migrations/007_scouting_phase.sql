-- ============================================================================
-- Valorant Auction — 007 scouting phase + server time
-- Every opened lot starts with a 45-second scouting phase.
-- Bidding is locked on the server until scouting ends or an admin skips it.
-- ============================================================================

alter table public.lots add column if not exists paused_from_status text;

alter table public.lots drop constraint if exists lots_paused_from_status_check;
alter table public.lots
  add constraint lots_paused_from_status_check
  check (paused_from_status is null or paused_from_status in ('scouting', 'bidding'));

alter table public.lots drop constraint if exists lots_status_check;
alter table public.lots
  add constraint lots_status_check
  check (status in ('scouting', 'bidding', 'paused', 'sold', 'unsold', 'cancelled'));

-- Server time for clock sync on all devices.
create or replace function public.get_server_time()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select now();
$$;

grant execute on function public.get_server_time() to anon, authenticated;

-- ----------------------------------------------------------------------------
-- Open lot: starts in scouting, 45 seconds.
-- ----------------------------------------------------------------------------
create or replace function public._vca_open_lot(
  p_auction public.auctions,
  p_entry public.auction_players
)
returns public.lots
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot public.lots;
  v_lot_number integer;
  v_player public.players;
  v_now timestamptz := now();
begin
  select coalesce(max(lot_number), 0) + 1 into v_lot_number
    from public.lots where auction_id = p_auction.id;

  insert into public.lots (
    auction_id, auction_player_id, player_id, lot_number, status, opening_price,
    starts_at, ends_at, paused_from_status, version
  )
  values (
    p_auction.id, p_entry.id, p_entry.player_id, v_lot_number, 'scouting', p_entry.base_price,
    v_now, v_now + interval '45 seconds', null, 1
  )
  returning * into v_lot;

  update public.auction_players
     set pool_status = 'active', team_id = null, sale_price = null, updated_at = now()
   where id = p_entry.id;

  select * into v_player from public.players where id = p_entry.player_id;

  perform public._vca_log(
    p_auction.id,
    'lot_opened',
    coalesce(v_player.ign, 'Player') || ' is on the block · scouting phase started · base price ' || p_entry.base_price || ' credits',
    v_lot.id, null, v_player.id,
    jsonb_build_object('player_id', v_player.id)
  );

  return v_lot;
end;
$$;

-- ----------------------------------------------------------------------------
-- Scouting -> bidding transition.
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

-- ----------------------------------------------------------------------------
-- Settle lot: never allow closing a lot that is still in scouting.
-- ----------------------------------------------------------------------------
create or replace function public._vca_settle_lot(
  p_lot_id uuid,
  p_reason text,
  p_force_unsold boolean default false
)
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
  v_team public.teams;
  v_now timestamptz := now();
  v_price numeric;
  v_display_secs integer;
begin
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null then
    raise exception 'Lot not found.';
  end if;
  if v_lot.status = 'scouting' or (v_lot.status = 'paused' and v_lot.paused_from_status = 'scouting') then
    raise exception 'The scouting phase is still running.';
  end if;
  if v_lot.status not in ('bidding', 'paused') then
    raise exception 'This lot is already closed.';
  end if;

  select * into v_auction from public.auctions where id = v_lot.auction_id;
  select * into v_entry from public.auction_players where id = v_lot.auction_player_id for update;
  if v_entry.id is null then
    raise exception 'Player is missing from this auction.';
  end if;
  select * into v_player from public.players where id = v_entry.player_id;

  if not p_force_unsold and v_lot.leading_team_id is not null then
    select * into v_team from public.teams where id = v_lot.leading_team_id;
  end if;

  v_price := v_lot.current_bid;
  v_display_secs := case when v_team.id is not null then v_auction.sold_display_seconds else v_auction.unsold_display_seconds end;

  update public.lots
     set ends_at = v_now,
         paused_remaining_ms = null,
         paused_at = null,
         paused_from_status = null,
         closed_at = v_now,
         closed_reason = p_reason,
         next_advance_at = case when v_auction.auto_advance then v_now + make_interval(secs => v_display_secs) else null end,
         version = v_lot.version + 1,
         updated_at = v_now
   where id = v_lot.id;

  if not p_force_unsold and v_team.id is not null and v_price is not null and v_lot.leading_bid_id is not null then
    update public.lots
       set status = 'sold', sold_price = v_price, sold_to_team_id = v_team.id
     where id = v_lot.id;

    update public.bids set status = 'winning' where id = v_lot.leading_bid_id;

    update public.auction_players
       set pool_status = 'sold', team_id = v_team.id, sale_price = v_price, updated_at = v_now
     where id = v_entry.id;

    perform public._vca_add_tx(
      v_auction.id, v_team.id, -v_price, 'sale',
      coalesce(v_player.ign, 'Player') || ' sold to ' || v_team.name,
      v_player.id, v_lot.id, v_lot.leading_bid_id, '', 'System', null
    );

    perform public._vca_log(
      v_auction.id, 'lot_sold',
      coalesce(v_player.ign, 'Player') || ' sold to ' || v_team.name || ' for ' || v_price || ' credits',
      v_lot.id, v_team.id, v_player.id,
      jsonb_build_object('amount', v_price, 'player_id', v_player.id, 'team_id', v_team.id)
    );
  else
    update public.lots
       set status = 'unsold', current_bid = null, leading_team_id = null,
           leading_bid_id = null, leading_leader_name = null
     where id = v_lot.id;

    update public.auction_players
       set pool_status = 'unsold', team_id = null, sale_price = null, updated_at = v_now
     where id = v_entry.id;

    update public.bids set status = 'outbid' where lot_id = v_lot.id and status = 'leading';

    perform public._vca_log(
      v_auction.id, 'lot_unsold',
      coalesce(v_player.ign, 'Player') || ' went unsold',
      v_lot.id, null, v_player.id,
      jsonb_build_object('player_id', v_player.id)
    );
  end if;

  select * into v_lot from public.lots where id = p_lot_id;
  return v_lot;
end;
$$;

-- ----------------------------------------------------------------------------
-- Process clock: move scouting -> bidding at zero, settle bidding at zero.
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
  i integer;
begin
  perform pg_advisory_xact_lock(hashtext('vca_process_clock'));

  if p_auction_id is null then
    select * into v_auction from public.auctions order by created_at desc limit 1 for update;
  else
    select * into v_auction from public.auctions where id = p_auction_id for update;
  end if;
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

-- ----------------------------------------------------------------------------
-- Bidding: server-side lock during scouting.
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
  v_lot public.lots;
  v_auction public.auctions;
  v_team public.teams;
  v_entry public.auction_players;
  v_player public.players;
  v_bid public.bids;
  v_now timestamptz := now();
  v_min numeric;
  v_inc numeric := 10;
  v_tier jsonb;
  v_squad integer;
  v_role_count integer;
  v_limit jsonb;
  v_remaining_ms numeric;
  v_extension numeric;
  v_new_ends timestamptz;
  v_amount numeric := round(coalesce(p_amount, 0), 2);
begin
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null then
    raise exception 'Lot not found.';
  end if;
  select * into v_auction from public.auctions where id = v_lot.auction_id for update;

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

  select * into v_team from public.teams where id = p_team_id;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;
  if not v_team.is_active then
    raise exception 'This team is inactive.';
  end if;
  if v_lot.leading_team_id = p_team_id then
    raise exception 'Your team is already the leading bidder.';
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

  if v_amount is null or v_amount < v_min then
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

  v_limit := v_auction.role_limits -> v_player.role;
  if v_limit is not null and (v_limit ->> 'max') is not null then
    select count(*) into v_role_count
      from public.auction_players ap
      join public.players pl on pl.id = ap.player_id
     where ap.auction_id = v_auction.id
       and ap.pool_status = 'sold'
       and ap.team_id = p_team_id
       and pl.role = v_player.role;
    if v_role_count >= (v_limit ->> 'max')::integer then
      raise exception 'Role limit reached: maximum % %s.', (v_limit ->> 'max')::integer, v_player.role;
    end if;
  end if;

  update public.bids set status = 'outbid' where lot_id = v_lot.id and status = 'leading';

  v_remaining_ms := greatest(0, extract(epoch from (coalesce(v_lot.ends_at, v_now) - v_now)) * 1000);
  if v_remaining_ms < v_auction.late_bid_window_seconds * 1000 then
    v_extension := v_auction.late_extension_seconds;
  else
    v_extension := v_auction.bid_extension_seconds;
  end if;
  v_new_ends := v_now + (
    least(v_auction.bid_timer_seconds * 1000, v_remaining_ms + v_extension * 1000)
    * interval '1 millisecond'
  );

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
-- Pause / resume across scouting and bidding.
-- ----------------------------------------------------------------------------
create or replace function public.admin_pause_lot(p_lot_id uuid, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot public.lots;
  v_now timestamptz := now();
  v_remaining bigint;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null or v_lot.status not in ('scouting', 'bidding') then
    raise exception 'Only a scouting or bidding lot can be paused.';
  end if;
  v_remaining := greatest(0, coalesce(floor(extract(epoch from (v_lot.ends_at - v_now)) * 1000), 0))::bigint;
  if v_remaining <= 0 then
    if v_lot.status = 'scouting' then
      perform public._vca_start_bidding_lot(v_lot.id);
      raise exception 'Scouting is over. Bidding is open.';
    end if;
    perform public._vca_settle_lot(v_lot.id, 'timer', false);
    raise exception 'Time is up. The lot has closed.';
  end if;

  update public.lots
     set status = 'paused', paused_from_status = v_lot.status,
         paused_remaining_ms = v_remaining, paused_at = v_now,
         ends_at = null, next_advance_at = null, version = v_lot.version + 1, updated_at = v_now
   where id = v_lot.id;

  perform public._vca_log(
    v_lot.auction_id, 'lot_paused',
    'Lot paused by the auction desk' || case when coalesce(trim(p_reason), '') <> '' then ' · ' || trim(p_reason) else '' end,
    v_lot.id
  );
  perform public._vca_audit(
    v_lot.auction_id, public._vca_actor_name(), 'lot_paused', 'lot',
    'Paused lot #' || v_lot.lot_number || case when coalesce(trim(p_reason), '') <> '' then '. Reason: ' || trim(p_reason) else '' end,
    v_lot.id
  );
end;
$$;

create or replace function public.admin_resume_lot(p_lot_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot public.lots;
  v_now timestamptz := now();
  v_resume_status text;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null or v_lot.status <> 'paused' then
    raise exception 'This lot is not paused.';
  end if;
  v_resume_status := case when v_lot.paused_from_status = 'scouting' then 'scouting' else 'bidding' end;
  update public.lots
     set status = v_resume_status,
         ends_at = v_now + (greatest(1000, coalesce(v_lot.paused_remaining_ms, 1000)) * interval '1 millisecond'),
         paused_remaining_ms = null, paused_at = null, paused_from_status = null,
         version = v_lot.version + 1, updated_at = v_now
   where id = v_lot.id;

  perform public._vca_log(v_lot.auction_id, 'lot_resumed', 'Lot resumed by the auction desk', v_lot.id);
  perform public._vca_audit(v_lot.auction_id, public._vca_actor_name(), 'lot_resumed', 'lot', 'Resumed lot #' || v_lot.lot_number, v_lot.id);
end;
$$;

create or replace function public.admin_skip_scouting(p_lot_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot public.lots;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null then
    raise exception 'Lot not found.';
  end if;
  if not (v_lot.status = 'scouting' or (v_lot.status = 'paused' and v_lot.paused_from_status = 'scouting')) then
    raise exception 'This lot is not in the scouting phase.';
  end if;
  perform public._vca_start_bidding_lot(v_lot.id);
  perform public._vca_audit(v_lot.auction_id, public._vca_actor_name(), 'scouting_skipped', 'lot', 'Skipped scouting for lot #' || v_lot.lot_number, v_lot.id);
end;
$$;

-- ----------------------------------------------------------------------------
-- Advance / open player: treat scouting as an open active lot.
-- ----------------------------------------------------------------------------
create or replace function public.admin_advance()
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
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_auction from public.auctions order by created_at desc limit 1 for update;
  if v_auction.id is null then
    raise exception 'No auction found.';
  end if;

  select * into v_active from public.lots where auction_id = v_auction.id and status in ('scouting', 'bidding', 'paused') limit 1 for update;
  if v_active.id is not null then
    raise exception 'Finish the current lot first.';
  end if;

  select * into v_latest from public.lots where auction_id = v_auction.id order by lot_number desc limit 1;
  if v_latest.id is not null and v_latest.status in ('sold', 'unsold') then
    update public.lots set next_advance_at = null, updated_at = v_now where id = v_latest.id;
  end if;

  select * into v_next
    from public.auction_players
   where auction_id = v_auction.id and pool_status = 'pending'
   order by lot_order asc, created_at asc
   limit 1 for update;

  if v_next.id is not null then
    perform public._vca_open_lot(v_auction, v_next);
  elsif v_auction.status = 'live' then
    update public.auctions set status = 'completed', updated_at = v_now where id = v_auction.id;
    perform public._vca_log(v_auction.id, 'auction_completed', 'Auction complete. All lots have been closed.');
  end if;

  perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'advanced_lot', 'auction', 'Advanced to the next lot');
end;
$$;

create or replace function public.admin_open_player(p_auction_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
  v_active public.lots;
  v_latest public.lots;
  v_entry public.auction_players;
  v_player public.players;
  v_lot public.lots;
  v_now timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_auction from public.auctions order by created_at desc limit 1 for update;
  if v_auction.id is null or v_auction.status <> 'live' then
    raise exception 'Start the auction first.';
  end if;

  select * into v_active from public.lots where auction_id = v_auction.id and status in ('scouting', 'bidding', 'paused') limit 1;
  if v_active.id is not null then
    raise exception 'A lot is already open.';
  end if;

  select * into v_latest from public.lots where auction_id = v_auction.id order by lot_number desc limit 1;
  if v_latest.id is not null and v_latest.status in ('sold', 'unsold') then
    update public.lots set next_advance_at = null, updated_at = v_now where id = v_latest.id;
  end if;

  select * into v_entry from public.auction_players where id = p_auction_player_id for update;
  if v_entry.id is null then
    raise exception 'Player is not in this auction.';
  end if;
  if v_entry.pool_status <> 'pending' then
    raise exception 'Only pending players can be added to the block. Return an unsold player to the pool first.';
  end if;

  v_lot := public._vca_open_lot(v_auction, v_entry);
  select * into v_player from public.players where id = v_entry.player_id;
  perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'lot_opened', 'lot', 'Opened lot #' || v_lot.lot_number || ': ' || coalesce(v_player.ign, 'player'), v_lot.id);
end;
$$;

-- ----------------------------------------------------------------------------
-- Finish auction: cancel any open lot, including scouting.
-- ----------------------------------------------------------------------------
create or replace function public._vca_finish_auction(p_auction_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
  v_active public.lots;
  v_now timestamptz := now();
begin
  select * into v_auction from public.auctions where id = p_auction_id for update;
  if v_auction.id is null then
    return;
  end if;

  select * into v_active
    from public.lots
   where auction_id = p_auction_id and status in ('scouting', 'bidding', 'paused')
   limit 1 for update;

  if v_active.id is not null then
    update public.lots
       set status = 'cancelled', closed_reason = 'auction_ended', closed_at = v_now,
           next_advance_at = null, paused_remaining_ms = null, paused_at = null,
           paused_from_status = null, updated_at = v_now
     where id = v_active.id;
    update public.auction_players
       set pool_status = 'unsold', team_id = null, sale_price = null, updated_at = v_now
     where id = v_active.auction_player_id;
    update public.bids set status = 'outbid' where lot_id = v_active.id and status = 'leading';
  end if;

  if v_auction.status <> 'completed' then
    update public.auctions set status = 'completed', updated_at = v_now where id = p_auction_id;
    perform public._vca_log(p_auction_id, 'auction_completed', 'Auction ended by the auction desk');
    perform public._vca_audit(p_auction_id, public._vca_actor_name(), 'auction_completed', 'auction', 'Ended the auction');
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- Cancel auction: include scouting lots.
-- ----------------------------------------------------------------------------
create or replace function public.admin_set_status(p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
  v_now timestamptz := now();
  v_active public.lots;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  if p_status not in ('draft', 'scheduled', 'live', 'completed', 'cancelled') then
    raise exception 'Invalid auction status.';
  end if;

  select * into v_auction from public.auctions order by created_at desc limit 1 for update;
  if v_auction.id is null then
    raise exception 'No auction found.';
  end if;

  if p_status = 'live' then
    if v_auction.status = 'live' then
      return;
    end if;
    if v_auction.status not in ('draft', 'scheduled', 'cancelled') then
      raise exception 'This auction cannot be started now.';
    end if;
    if not exists (select 1 from public.auction_players where auction_id = v_auction.id and pool_status = 'pending') then
      raise exception 'Add at least one pending player first.';
    end if;
    update public.auctions
       set status = 'live', scheduled_start_at = coalesce(scheduled_start_at, v_now), updated_at = v_now
     where id = v_auction.id;
    perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'auction_started', 'auction', 'Started the live auction');
    perform public.process_clock(v_auction.id);
  elsif p_status in ('scheduled', 'draft') then
    if v_auction.status not in ('draft', 'scheduled', 'cancelled') then
      raise exception 'A live auction cannot be moved back to setup.';
    end if;
    update public.auctions set status = p_status, updated_at = v_now where id = v_auction.id;
    perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'auction_status', 'auction', 'Auction set to ' || p_status);
  elsif p_status = 'cancelled' then
    if v_auction.status = 'completed' then
      raise exception 'Completed auctions cannot be cancelled.';
    end if;
    select * into v_active from public.lots where auction_id = v_auction.id and status in ('scouting', 'bidding', 'paused') limit 1 for update;
    if v_active.id is not null then
      update public.lots
         set status = 'cancelled', closed_reason = 'auction_cancelled', closed_at = v_now,
             next_advance_at = null, paused_remaining_ms = null, paused_at = null,
             paused_from_status = null, updated_at = v_now
       where id = v_active.id;
      update public.auction_players
         set pool_status = 'pending', updated_at = v_now
       where id = v_active.auction_player_id;
    end if;
    update public.auctions set status = 'cancelled', updated_at = v_now where id = v_auction.id;
    perform public._vca_log(v_auction.id, 'auction_cancelled', 'Auction cancelled by the auction desk');
    perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'auction_cancelled', 'auction', 'Cancelled the auction');
  else
    perform public._vca_finish_auction(v_auction.id);
  end if;
end;
$$;
