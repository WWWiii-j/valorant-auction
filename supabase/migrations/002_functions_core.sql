-- ============================================================================
-- Valorant Auction — 002 core RPC functions (internal helpers, clock, bidding)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Internal helpers (execute revoked at the end)
-- ----------------------------------------------------------------------------

create or replace function public._vca_log(
  p_auction_id uuid,
  p_type text,
  p_message text,
  p_lot_id uuid default null,
  p_team_id uuid default null,
  p_player_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.activity_events (auction_id, lot_id, team_id, player_id, type, message, metadata)
  values (p_auction_id, p_lot_id, p_team_id, p_player_id, p_type, p_message, coalesce(p_metadata, '{}'::jsonb));
$$;

create or replace function public._vca_audit(
  p_auction_id uuid,
  p_actor_name text,
  p_action text,
  p_entity_type text,
  p_summary text,
  p_entity_id uuid default null
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.audit_logs (auction_id, actor_name, action, entity_type, entity_id, summary)
  values (p_auction_id, coalesce(p_actor_name, 'System'), p_action, p_entity_type, p_entity_id, p_summary);
$$;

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
begin
  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;

  insert into public.transactions (
    auction_id, team_id, lot_id, player_id, bid_id, type, amount,
    budget_before, budget_after, description, reason, created_by_name, reverses_transaction_id
  )
  values (
    p_auction_id, p_team_id, p_lot_id, p_player_id, p_bid_id, p_type, v_amount,
    v_team.budget_remaining, round(v_team.budget_remaining + v_amount, 2),
    coalesce(p_description, ''), coalesce(p_reason, ''), coalesce(p_actor_name, 'System'), p_reverses
  )
  returning * into v_tx;

  update public.teams
     set budget_remaining = round(v_team.budget_remaining + v_amount, 2),
         updated_at = now()
   where id = p_team_id;

  return v_tx;
end;
$$;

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
    starts_at, ends_at, version
  )
  values (
    p_auction.id, p_entry.id, p_entry.player_id, v_lot_number, 'bidding', p_entry.base_price,
    v_now, v_now + make_interval(secs => p_auction.bid_timer_seconds), 1
  )
  returning * into v_lot;

  update public.auction_players
     set pool_status = 'active', team_id = null, sale_price = null, updated_at = now()
   where id = p_entry.id;

  select * into v_player from public.players where id = p_entry.player_id;

  perform public._vca_log(
    p_auction.id,
    'lot_opened',
    coalesce(v_player.ign, 'Player') || ' is on the block · base price ' || p_entry.base_price || ' credits',
    v_lot.id, null, v_player.id,
    jsonb_build_object('player_id', v_player.id)
  );

  return v_lot;
end;
$$;

-- ----------------------------------------------------------------------------
-- Lot settlement + clock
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
     where auction_id = v_auction.id and status in ('bidding', 'paused')
     order by lot_number desc limit 1 for update;

    if v_active.id is not null then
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
-- Bidding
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

create or replace function public.place_bid(p_lot_id uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction_id uuid;
  v_allow boolean;
  v_leader public.leaders;
begin
  if auth.uid() is null then
    raise exception 'Please sign in again.';
  end if;

  select auction_id into v_auction_id from public.lots where id = p_lot_id;
  if v_auction_id is null then
    raise exception 'Lot not found.';
  end if;

  perform public.process_clock(v_auction_id);

  select allow_leader_bids into v_allow from public.auctions where id = v_auction_id;
  if not coalesce(v_allow, false) then
    raise exception 'Leader bidding is disabled for this auction.';
  end if;

  select * into v_leader
    from public.leaders
   where user_id = auth.uid() and status = 'active'
   limit 1;
  if v_leader.id is null or v_leader.team_id is null then
    raise exception 'Only team leaders can bid.';
  end if;

  perform public._vca_place_bid(p_lot_id, v_leader.team_id, p_amount, v_leader.display_name, v_leader.id, 'leader');
end;
$$;

create or replace function public.admin_place_bid(
  p_lot_id uuid,
  p_team_id uuid,
  p_amount numeric,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction_id uuid;
  v_actor text;
  v_bid public.bids;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select auction_id into v_auction_id from public.lots where id = p_lot_id;
  if v_auction_id is null then
    raise exception 'Lot not found.';
  end if;

  v_actor := 'Admin · ' || public._vca_actor_name();
  perform public.process_clock(v_auction_id);
  v_bid := public._vca_place_bid(p_lot_id, p_team_id, p_amount, v_actor, null, 'admin');

  perform public._vca_audit(
    v_auction_id, public._vca_actor_name(), 'bid_placed_for_team', 'lot',
    'Placed ' || v_bid.amount || ' bid for ' || coalesce((select name from public.teams where id = p_team_id), 'team')
      || '. Reason: ' || coalesce(nullif(trim(p_reason), ''), 'Admin bid'),
    p_lot_id
  );
end;
$$;

create or replace function public.admin_void_bid(p_bid_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid public.bids;
  v_lot public.lots;
  v_prev public.bids;
  v_now timestamptz := now();
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Voided by admin');
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_bid from public.bids where id = p_bid_id for update;
  if v_bid.id is null then
    raise exception 'Bid not found.';
  end if;
  if v_bid.status <> 'leading' then
    raise exception 'Only the leading bid can be voided.';
  end if;
  select * into v_lot from public.lots where id = v_bid.lot_id for update;
  if v_lot.id is null or v_lot.status not in ('bidding', 'paused') then
    raise exception 'This bid is already part of a closed lot.';
  end if;

  update public.bids
     set status = 'voided', voided_at = v_now, void_reason = v_reason
   where id = v_bid.id;

  select * into v_prev
    from public.bids
   where lot_id = v_lot.id and status <> 'voided'
   order by amount desc, created_at asc
   limit 1;

  update public.lots
     set bid_count = (select count(*) from public.bids where lot_id = v_lot.id and status <> 'voided'),
         current_bid = case when v_prev.id is not null then v_prev.amount else null end,
         leading_team_id = case when v_prev.id is not null then v_prev.team_id else null end,
         leading_bid_id = case when v_prev.id is not null then v_prev.id else null end,
         leading_leader_name = case when v_prev.id is not null then v_prev.placed_by_name else null end,
         version = v_lot.version + 1,
         updated_at = v_now
   where id = v_lot.id;

  if v_prev.id is not null then
    update public.bids set status = 'leading' where id = v_prev.id;
  end if;

  perform public._vca_log(
    v_lot.auction_id, 'bid_voided', 'A bid was voided by the auction desk. ' || trim(v_reason),
    v_lot.id, null, null, jsonb_build_object('bid_id', v_bid.id)
  );
  perform public._vca_audit(
    v_lot.auction_id, public._vca_actor_name(), 'bid_voided', 'bid',
    'Voided bid ' || v_bid.amount || ' by ' || coalesce((select name from public.teams where id = v_bid.team_id), 'team')
      || '. Reason: ' || trim(v_reason),
    v_bid.id
  );
end;
$$;
