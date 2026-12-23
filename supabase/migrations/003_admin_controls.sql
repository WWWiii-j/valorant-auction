-- ============================================================================
-- Valorant Auction — 003 admin lot controls, status, reset
-- ============================================================================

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
  if v_lot.id is null or v_lot.status <> 'bidding' then
    raise exception 'Only a bidding lot can be paused.';
  end if;
  v_remaining := greatest(0, coalesce(floor(extract(epoch from (v_lot.ends_at - v_now)) * 1000), 0))::bigint;
  if v_remaining <= 0 then
    perform public._vca_settle_lot(v_lot.id, 'timer', false);
    raise exception 'Time is up. The lot has closed.';
  end if;

  update public.lots
     set status = 'paused', paused_remaining_ms = v_remaining, paused_at = v_now,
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
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null or v_lot.status <> 'paused' then
    raise exception 'This lot is not paused.';
  end if;
  update public.lots
     set status = 'bidding',
         ends_at = v_now + (greatest(1000, coalesce(v_lot.paused_remaining_ms, 1000)) * interval '1 millisecond'),
         paused_remaining_ms = null, paused_at = null,
         version = v_lot.version + 1, updated_at = v_now
   where id = v_lot.id;

  perform public._vca_log(v_lot.auction_id, 'lot_resumed', 'Lot resumed by the auction desk', v_lot.id);
  perform public._vca_audit(v_lot.auction_id, public._vca_actor_name(), 'lot_resumed', 'lot', 'Resumed lot #' || v_lot.lot_number, v_lot.id);
end;
$$;

create or replace function public.admin_extend_lot(p_lot_id uuid, p_seconds numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot public.lots;
  v_now timestamptz := now();
  v_add integer;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_lot from public.lots where id = p_lot_id for update;
  if v_lot.id is null or v_lot.status <> 'bidding' then
    raise exception 'Only a bidding lot can be extended.';
  end if;
  v_add := least(120, greatest(1, round(coalesce(p_seconds, 1))))::integer;
  update public.lots
     set ends_at = greatest(v_now, coalesce(v_lot.ends_at, v_now)) + (v_add * interval '1 second'),
         version = v_lot.version + 1, updated_at = v_now
   where id = v_lot.id;

  perform public._vca_audit(v_lot.auction_id, public._vca_actor_name(), 'lot_extended', 'lot', 'Added ' || v_add || ' seconds to lot #' || v_lot.lot_number, v_lot.id);
end;
$$;

create or replace function public.admin_gavel(p_lot_id uuid)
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
  if v_lot.id is null or v_lot.status <> 'bidding' then
    raise exception 'Only a bidding lot can be closed.';
  end if;
  if v_lot.leading_team_id is null then
    raise exception 'There is no leading bid. Mark the player unsold instead.';
  end if;
  perform public._vca_settle_lot(v_lot.id, 'admin_gavel', false);
  perform public._vca_audit(v_lot.auction_id, public._vca_actor_name(), 'lot_sold', 'lot', 'Closed lot #' || v_lot.lot_number || ' with the gavel', v_lot.id);
end;
$$;

create or replace function public.admin_mark_unsold(p_lot_id uuid)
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
  if v_lot.id is null or v_lot.status <> 'bidding' then
    raise exception 'Only a bidding lot can be marked unsold.';
  end if;
  if v_lot.leading_bid_id is not null then
    raise exception 'Void the leading bid first if this player must go unsold.';
  end if;
  perform public._vca_settle_lot(v_lot.id, 'admin_unsold', true);
  perform public._vca_audit(v_lot.auction_id, public._vca_actor_name(), 'lot_unsold', 'lot', 'Marked lot #' || v_lot.lot_number || ' unsold', v_lot.id);
end;
$$;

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

  select * into v_active from public.lots where auction_id = v_auction.id and status in ('bidding', 'paused') limit 1 for update;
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

  select * into v_active from public.lots where auction_id = v_auction.id and status in ('bidding', 'paused') limit 1;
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
   where auction_id = p_auction_id and status in ('bidding', 'paused')
   limit 1 for update;

  if v_active.id is not null then
    update public.lots
       set status = 'cancelled', closed_reason = 'auction_ended', closed_at = v_now,
           next_advance_at = null, updated_at = v_now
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

create or replace function public.admin_end_auction()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_auction from public.auctions order by created_at desc limit 1;
  if v_auction.id is null then
    raise exception 'No auction found.';
  end if;
  perform public._vca_finish_auction(v_auction.id);
end;
$$;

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
    select * into v_active from public.lots where auction_id = v_auction.id and status in ('bidding', 'paused') limit 1 for update;
    if v_active.id is not null then
      update public.lots
         set status = 'cancelled', closed_reason = 'auction_cancelled', closed_at = v_now,
             next_advance_at = null, updated_at = v_now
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

create or replace function public.admin_reset_auction()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
  v_now timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_auction from public.auctions order by created_at desc limit 1 for update;
  if v_auction.id is null then
    raise exception 'No auction found.';
  end if;

  delete from public.bids where auction_id = v_auction.id;
  delete from public.transactions where auction_id = v_auction.id;
  delete from public.lots where auction_id = v_auction.id;
  delete from public.activity_events where auction_id = v_auction.id;
  update public.auction_players
     set pool_status = 'pending', team_id = null, sale_price = null, updated_at = v_now
   where auction_id = v_auction.id;
  update public.teams
     set budget_remaining = budget_total, updated_at = v_now
   where auction_id = v_auction.id;
  update public.auctions set status = 'scheduled', updated_at = v_now where id = v_auction.id;

  perform public._vca_log(v_auction.id, 'auction_reset', 'Auction reset. All lots, bids and ledger entries were cleared.');
  perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'auction_reset', 'auction', 'Reset auction results and restored all starting budgets');
end;
$$;
