-- ============================================================================
-- Valorant Auction — 022 Auction Engine Hardening & Composite Indexes
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Verify & enforce non-negative base_price / opening_price constraints
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.auction_players where base_price < 0) then
    raise exception 'Manual cleanup required: negative base_price rows exist in public.auction_players.';
  end if;
  if exists (select 1 from public.lots where opening_price < 0) then
    raise exception 'Manual cleanup required: negative opening_price rows exist in public.lots.';
  end if;
end;
$$;

alter table public.auction_players drop constraint if exists chk_auction_players_base_price_nonneg;
alter table public.auction_players add constraint chk_auction_players_base_price_nonneg check (base_price >= 0);

alter table public.lots drop constraint if exists chk_lots_opening_price_nonneg;
alter table public.lots add constraint chk_lots_opening_price_nonneg check (opening_price >= 0);

-- ----------------------------------------------------------------------------
-- 2. Composite indexes for hot auction queries
-- ----------------------------------------------------------------------------
create index if not exists idx_bids_lot_created on public.bids (lot_id, created_at desc);
create index if not exists idx_bids_lot_leader_created on public.bids (lot_id, leader_id, created_at desc);
create index if not exists idx_bids_lot_status_amount on public.bids (lot_id, status, amount desc, created_at asc);
create index if not exists idx_lots_auction_lotnum on public.lots (auction_id, lot_number desc);
create index if not exists idx_ap_pending_order on public.auction_players (auction_id, pool_status, lot_order, created_at);
create index if not exists idx_ap_squad on public.auction_players (auction_id, pool_status, team_id);

-- ----------------------------------------------------------------------------
-- 3. Hardened _vca_place_bid with SUM-based mandatory slot reserve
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
  v_reserve numeric := 0;
  v_remaining_ms numeric;
  v_extension numeric;
  v_max_ends timestamptz;
  v_new_ends timestamptz;
  v_new_ext_count integer;
  v_amount numeric;
begin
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

  -- Lock strictly: auctions -> lots -> teams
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

  -- Sum the N cheapest remaining pending base prices when mandatory slots remain
  v_min_squad := coalesce(v_team.min_squad_size, v_auction.min_squad_size);
  v_slots_needed_after := greatest(0, v_min_squad - v_squad - 1);
  if v_slots_needed_after > 0 then
    select coalesce(sum(s.bp), 0) into v_reserve
      from (
        select ap.base_price as bp
          from public.auction_players ap
         where ap.auction_id = v_auction.id
           and ap.pool_status = 'pending'
           and ap.id <> v_lot.auction_player_id
         order by ap.base_price asc
         limit v_slots_needed_after
      ) s;
    v_reserve := round(v_reserve, 2);
    if v_team.budget_remaining - v_amount < v_reserve then
      raise exception 'Must keep at least % credits reserved for % remaining mandatory squad slot(s).', v_reserve, v_slots_needed_after;
    end if;
  end if;

  update public.bids set status = 'outbid' where lot_id = v_lot.id and status = 'leading';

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
-- 4. Consistent lock order (auctions -> lots -> teams -> bids) & budget guard in admin_void_bid
-- ----------------------------------------------------------------------------
create or replace function public.admin_void_bid(p_bid_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot_id uuid;
  v_auction_id uuid;
  v_bid public.bids;
  v_lot public.lots;
  v_cand public.bids;
  v_cand_team public.teams;
  v_prev public.bids := null;
  v_new_ends timestamptz;
  v_now timestamptz := now();
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Voided by admin');
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;

  select lot_id into v_lot_id from public.bids where id = p_bid_id;
  if v_lot_id is null then
    raise exception 'Bid not found.';
  end if;
  select auction_id into v_auction_id from public.lots where id = v_lot_id;
  if v_auction_id is null then
    raise exception 'Lot not found.';
  end if;

  -- Lock strictly: auctions -> lots -> teams -> bids
  perform 1 from public.auctions where id = v_auction_id for update;
  select * into v_lot from public.lots where id = v_lot_id for update;
  if v_lot.id is null or v_lot.status not in ('bidding', 'paused') or v_lot.paused_from_status = 'scouting' then
    raise exception 'This bid is already part of a closed or scouting lot.';
  end if;

  select * into v_bid from public.bids where id = p_bid_id for update;
  if v_bid.id is null or v_bid.status <> 'leading' then
    raise exception 'Only the leading bid can be voided.';
  end if;

  update public.bids
     set status = 'voided', voided_at = v_now, void_reason = v_reason
   where id = v_bid.id;

  -- Find highest remaining non-voided bid whose team is still active and can afford it
  for v_cand in
    select *
      from public.bids
     where lot_id = v_lot.id and status <> 'voided'
     order by amount desc, created_at asc
  loop
    select * into v_cand_team from public.teams where id = v_cand.team_id for update;
    if v_cand_team.id is not null and v_cand_team.is_active and v_cand_team.budget_remaining >= v_cand.amount then
      v_prev := v_cand;
      exit;
    end if;
  end loop;

  v_new_ends := v_lot.ends_at;
  if v_lot.status = 'bidding' then
    v_new_ends := greatest(coalesce(v_lot.ends_at, v_now), v_now + interval '5 seconds');
  end if;

  update public.lots
     set bid_count = (select count(*) from public.bids where lot_id = v_lot.id and status <> 'voided'),
         current_bid = case when v_prev.id is not null then v_prev.amount else null end,
         leading_team_id = case when v_prev.id is not null then v_prev.team_id else null end,
         leading_bid_id = case when v_prev.id is not null then v_prev.id else null end,
         leading_leader_name = case when v_prev.id is not null then v_prev.placed_by_name else null end,
         ends_at = v_new_ends,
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
    v_lot.auction_id, public._vca_actor_name(), 'bid_voided', 'lot',
    'Voided ' || v_bid.amount || ' bid on lot #' || v_lot.lot_number || '. Reason: ' || v_reason,
    v_lot.id
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Allow admin_gavel & admin_mark_unsold on paused bidding lots
-- ----------------------------------------------------------------------------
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
  if v_lot.id is null or v_lot.status not in ('bidding', 'paused') or v_lot.paused_from_status = 'scouting' then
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
  if v_lot.id is null or v_lot.status not in ('bidding', 'paused') or v_lot.paused_from_status = 'scouting' then
    raise exception 'Only a bidding lot can be marked unsold.';
  end if;
  if v_lot.leading_bid_id is not null then
    raise exception 'Void the leading bid first if this player must go unsold.';
  end if;
  perform public._vca_settle_lot(v_lot.id, 'admin_unsold', true);
  perform public._vca_audit(v_lot.auction_id, public._vca_actor_name(), 'lot_unsold', 'lot', 'Marked lot #' || v_lot.lot_number || ' unsold', v_lot.id);
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. Scope admin_open_player to current auction
-- ----------------------------------------------------------------------------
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

  select * into v_entry
    from public.auction_players
   where id = p_auction_player_id and auction_id = v_auction.id
   for update;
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
-- 7. Fix lock order in admin_reverse_transaction (auctions -> teams -> auction_players -> transactions)
-- ----------------------------------------------------------------------------
create or replace function public.admin_reverse_transaction(p_transaction_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx_auction_id uuid;
  v_tx_team_id uuid;
  v_tx public.transactions;
  v_reason text := trim(coalesce(p_reason, ''));
  v_actor text := public._vca_actor_name();
  v_entry public.auction_players;
  v_team public.teams;
  v_now timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  if v_reason = '' then
    raise exception 'A reason is required to reverse a transaction.';
  end if;

  select auction_id, team_id into v_tx_auction_id, v_tx_team_id
    from public.transactions
   where id = p_transaction_id;
  if v_tx_auction_id is null then
    raise exception 'Transaction not found.';
  end if;

  -- Lock strictly: auctions -> teams -> auction_players -> transactions
  perform 1 from public.auctions where id = v_tx_auction_id for update;
  select * into v_team from public.teams where id = v_tx_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;

  select * into v_tx from public.transactions where id = p_transaction_id for update;
  if v_tx.id is null then
    raise exception 'Transaction not found.';
  end if;
  if v_tx.type in ('sale_reversal', 'correction') then
    raise exception 'This entry is already a reversal or correction.';
  end if;
  if exists (select 1 from public.transactions where reverses_transaction_id = v_tx.id) then
    raise exception 'This transaction has already been reversed.';
  end if;

  if v_tx.type in ('sale', 'manual_sale') then
    select * into v_entry
      from public.auction_players
     where auction_id = v_tx.auction_id and player_id = v_tx.player_id and team_id = v_team.id
     limit 1 for update;
    if v_entry.id is null then
      raise exception 'This player is no longer assigned to that team.';
    end if;
    update public.auction_players
       set pool_status = 'unsold', team_id = null, sale_price = null, updated_at = v_now
     where id = v_entry.id;

    if v_tx.lot_id is not null then
      update public.lots
         set status = 'cancelled', closed_reason = 'sale_reversed', next_advance_at = null, updated_at = v_now
       where id = v_tx.lot_id;
      update public.bids
         set status = 'voided', voided_at = v_now, void_reason = 'Sale reversed: ' || v_reason
       where lot_id = v_tx.lot_id and status in ('leading', 'winning');
    end if;

    perform public._vca_add_tx(
      v_tx.auction_id, v_team.id, -v_tx.amount, 'sale_reversal',
      'Reversal: ' || v_tx.description,
      v_tx.player_id, v_tx.lot_id, v_tx.bid_id, v_reason, v_actor, v_tx.id
    );
    perform public._vca_log(v_tx.auction_id, 'sale_reversed', 'A completed sale was reversed by the auction desk · ' || v_reason, v_tx.lot_id, v_team.id, v_tx.player_id);
    perform public._vca_audit(v_tx.auction_id, v_actor, 'sale_reversed', 'transaction', 'Reversed sale: ' || v_tx.description || '. Reason: ' || v_reason, v_tx.id);
  else
    perform public._vca_add_tx(
      v_tx.auction_id, v_team.id, -v_tx.amount, 'correction',
      'Correction: ' || v_tx.description,
      null, null, null, v_reason, v_actor, v_tx.id
    );
    perform public._vca_audit(v_tx.auction_id, v_actor, 'transaction_reversed', 'transaction', 'Reversed ledger entry: ' || v_tx.description || '. Reason: ' || v_reason, v_tx.id);
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. Admin RPC for updating pool base_price / lot_order (disallows pool_status mutation)
-- ----------------------------------------------------------------------------
create or replace function public.admin_update_pool_entry(
  p_auction_player_id uuid,
  p_base_price numeric default null,
  p_lot_order integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.auction_players;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;

  if p_base_price is not null and p_base_price < 0 then
    raise exception 'Base price cannot be negative.';
  end if;

  select * into v_entry from public.auction_players where id = p_auction_player_id for update;
  if v_entry.id is null then
    raise exception 'Pool entry not found.';
  end if;

  update public.auction_players
     set base_price = coalesce(p_base_price, base_price),
         lot_order = coalesce(p_lot_order, lot_order),
         updated_at = now()
   where id = v_entry.id;
end;
$$;

revoke execute on function public.admin_update_pool_entry(uuid, numeric, integer) from public, anon;
grant execute on function public.admin_update_pool_entry(uuid, numeric, integer) to authenticated;
