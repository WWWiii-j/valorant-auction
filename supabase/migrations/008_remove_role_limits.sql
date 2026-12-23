-- ============================================================================
-- Valorant Auction — 008 remove squad role limits and restrictions
-- ============================================================================

update public.auctions
   set role_limits = '{}'::jsonb
 where role_limits <> '{}'::jsonb;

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

create or replace function public.admin_assign_player(
  p_auction_player_id uuid,
  p_team_id uuid,
  p_price numeric,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.auction_players;
  v_team public.teams;
  v_player public.players;
  v_auction public.auctions;
  v_reason text := trim(coalesce(p_reason, ''));
  v_amount numeric := round(coalesce(p_price, 0), 2);
  v_now timestamptz := now();
  v_lot_number integer;
  v_lot public.lots;
  v_squad integer;
  v_actor text := public._vca_actor_name();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_entry from public.auction_players where id = p_auction_player_id for update;
  if v_entry.id is null then
    raise exception 'Player is not in this auction.';
  end if;
  if v_entry.pool_status not in ('pending', 'unsold', 'withdrawn') then
    raise exception 'Only a pending, unsold or withdrawn player can be assigned directly.';
  end if;

  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;
  if v_reason = '' then
    raise exception 'A reason is required for a manual assignment.';
  end if;
  if v_amount < 0 then
    raise exception 'Enter a valid sale price.';
  end if;
  if v_amount > v_team.budget_remaining then
    raise exception 'Team does not have enough remaining budget. Adjust the budget first.';
  end if;

  select * into v_auction from public.auctions where id = v_entry.auction_id;
  select * into v_player from public.players where id = v_entry.player_id;

  select count(*) into v_squad
    from public.auction_players
   where auction_id = v_auction.id and pool_status = 'sold' and team_id = p_team_id;
  if v_squad >= coalesce(v_team.max_squad_size, v_auction.max_squad_size) then
    raise exception 'Squad is full.';
  end if;

  select coalesce(max(lot_number), 0) + 1 into v_lot_number
    from public.lots where auction_id = v_auction.id;

  insert into public.lots (
    auction_id, auction_player_id, player_id, lot_number, status, opening_price,
    current_bid, leading_team_id, leading_bid_id, leading_leader_name, starts_at, ends_at,
    sold_price, sold_to_team_id, closed_at, closed_reason, next_advance_at, bid_count, version
  )
  values (
    v_auction.id, v_entry.id, v_player.id, v_lot_number, 'sold', v_entry.base_price,
    v_amount, v_team.id, null, 'Manual assignment', v_now, v_now,
    v_amount, v_team.id, v_now, 'admin_assign', null, 0, 1
  )
  returning * into v_lot;

  update public.auction_players
     set pool_status = 'sold', team_id = v_team.id, sale_price = v_amount, updated_at = v_now
   where id = v_entry.id;

  perform public._vca_add_tx(
    v_auction.id, v_team.id, -v_amount, 'manual_sale',
    coalesce(v_player.ign, 'Player') || ' assigned to ' || v_team.name,
    v_player.id, v_lot.id, null, v_reason, v_actor, null
  );
  perform public._vca_log(
    v_auction.id, 'lot_sold',
    coalesce(v_player.ign, 'Player') || ' assigned to ' || v_team.name || ' for ' || v_amount || ' credits',
    v_lot.id, v_team.id, v_player.id,
    jsonb_build_object('amount', v_amount, 'player_id', v_player.id, 'team_id', v_team.id)
  );
  perform public._vca_audit(
    v_auction.id, v_actor, 'player_assigned', 'player',
    'Assigned ' || coalesce(v_player.ign, 'player') || ' to ' || v_team.name || ' for ' || v_amount || ' credits. Reason: ' || v_reason,
    v_player.id
  );
end;
$$;
