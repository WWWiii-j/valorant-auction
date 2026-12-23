-- ============================================================================
-- Valorant Auction — 004 teams, players, pool, ledger, leader listing
-- ============================================================================

create or replace function public.admin_save_team(p_input jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
  v_team public.teams;
  v_now timestamptz := now();
  v_budget numeric;
  v_short text;
  v_name text;
  v_actor text := public._vca_actor_name();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_auction from public.auctions order by created_at desc limit 1;
  if v_auction.id is null then
    raise exception 'No auction found.';
  end if;

  v_name := trim(coalesce(p_input ->> 'name', ''));
  v_short := upper(left(trim(coalesce(p_input ->> 'short_name', '')), 5));
  v_budget := coalesce((p_input ->> 'budget_total')::numeric, 0);
  if v_name = '' or v_short = '' then
    raise exception 'Team name and short code are required.';
  end if;
  if v_budget <= 0 then
    raise exception 'Team budget must be greater than zero.';
  end if;
  if nullif(p_input ->> 'min_squad_size', '') is not null
     and nullif(p_input ->> 'max_squad_size', '') is not null
     and (p_input ->> 'max_squad_size')::integer < (p_input ->> 'min_squad_size')::integer then
    raise exception 'Max squad size must be at least the minimum.';
  end if;

  if nullif(p_input ->> 'id', '') is not null then
    select * into v_team from public.teams where id = (p_input ->> 'id')::uuid for update;
    if v_team.id is null then
      raise exception 'Team not found.';
    end if;
    if exists (select 1 from public.teams where auction_id = v_auction.id and short_name = v_short and id <> v_team.id) then
      raise exception 'That short code is already in use.';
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
        v_auction.id, v_team.id, round(v_budget - v_team.budget_total, 2), 'adjustment',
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

create or replace function public.admin_delete_team(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_team from public.teams where id = p_team_id;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;
  if exists (select 1 from public.auction_players where team_id = p_team_id)
     or exists (select 1 from public.bids where team_id = p_team_id)
     or exists (select 1 from public.transactions where team_id = p_team_id)
     or (select count(*) from public.teams where auction_id = v_team.auction_id) <= 1 then
    raise exception 'This team has auction history. Deactivate it instead of deleting it.';
  end if;
  delete from public.teams where id = p_team_id;
  perform public._vca_audit(v_team.auction_id, public._vca_actor_name(), 'team_deleted', 'team', 'Deleted team ' || v_team.name, p_team_id);
end;
$$;

create or replace function public.admin_delete_player(p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players;
  v_auction_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_player from public.players where id = p_player_id;
  if v_player.id is null then
    raise exception 'Player not found.';
  end if;
  if exists (select 1 from public.lots where player_id = p_player_id)
     or exists (select 1 from public.auction_players where player_id = p_player_id and pool_status = 'sold') then
    raise exception 'This player has auction history. Set them inactive instead.';
  end if;
  select auction_id into v_auction_id from public.auction_players where player_id = p_player_id limit 1;
  delete from public.auction_players where player_id = p_player_id;
  delete from public.players where id = p_player_id;
  if v_auction_id is not null then
    perform public._vca_audit(v_auction_id, public._vca_actor_name(), 'player_deleted', 'player', 'Deleted player ' || coalesce(v_player.ign, p_player_id::text), p_player_id);
  end if;
end;
$$;

create or replace function public.admin_clear_all_players()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auction public.auctions;
  v_count integer;
  v_now timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_auction from public.auctions order by created_at desc limit 1;
  if v_auction.id is null then
    raise exception 'No auction found.';
  end if;
  select count(*) into v_count from public.players;
  delete from public.bids where auction_id = v_auction.id;
  delete from public.transactions where auction_id = v_auction.id;
  delete from public.lots where auction_id = v_auction.id;
  delete from public.auction_players where auction_id = v_auction.id;
  delete from public.players;
  update public.teams set budget_remaining = budget_total, updated_at = v_now where auction_id = v_auction.id;
  if v_auction.status in ('live', 'completed') then
    update public.auctions set status = 'scheduled', updated_at = v_now where id = v_auction.id;
  end if;
  perform public._vca_log(v_auction.id, 'players_cleared', 'Cleared all ' || v_count || ' players from the pool');
  perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'players_cleared', 'player', 'Cleared all ' || v_count || ' players and reset the pool');
end;
$$;

create or replace function public.admin_remove_player_from_auction(p_auction_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.auction_players;
  v_player public.players;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_entry from public.auction_players where id = p_auction_player_id for update;
  if v_entry.id is null then
    raise exception 'Pool entry not found.';
  end if;
  if v_entry.pool_status not in ('pending', 'withdrawn') then
    raise exception 'Only pending or withdrawn players can be removed from the pool.';
  end if;
  if exists (select 1 from public.lots where auction_player_id = p_auction_player_id) then
    raise exception 'This player has lot history. Withdraw them from the queue instead.';
  end if;
  select * into v_player from public.players where id = v_entry.player_id;
  delete from public.auction_players where id = p_auction_player_id;
  perform public._vca_audit(v_entry.auction_id, public._vca_actor_name(), 'player_removed_from_auction', 'player', 'Removed ' || coalesce(v_player.ign, 'player') || ' from the auction pool', v_entry.player_id);
end;
$$;

create or replace function public.admin_reauction_unsold(p_auction_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.auction_players;
  v_player public.players;
  v_order integer;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_entry from public.auction_players where id = p_auction_player_id for update;
  if v_entry.id is null or v_entry.pool_status <> 'unsold' then
    raise exception 'Only an unsold player can return to the pool.';
  end if;
  select coalesce(max(lot_order), 0) + 1 into v_order from public.auction_players where auction_id = v_entry.auction_id;
  update public.auction_players
     set pool_status = 'pending', lot_order = v_order, updated_at = now()
   where id = v_entry.id;
  select * into v_player from public.players where id = v_entry.player_id;
  perform public._vca_audit(v_entry.auction_id, public._vca_actor_name(), 'player_reauctioned', 'player', 'Returned ' || coalesce(v_player.ign, 'player') || ' to the queue for re-auction', v_entry.player_id);
end;
$$;

create or replace function public.randomize_queue()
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

  with pending as (
    select id, row_number() over (order by random()) as rn
      from public.auction_players
     where auction_id = v_auction.id and pool_status = 'pending'
  ), others as (
    select id, row_number() over (order by lot_order, created_at) as rn
      from public.auction_players
     where auction_id = v_auction.id and pool_status <> 'pending'
  ), ordered as (
    select id, row_number() over (order by grp, rn) as new_order
      from (
        select id, rn, 0 as grp from others
        union all
        select id, rn, 1 as grp from pending
      ) combined
  )
  update public.auction_players ap
     set lot_order = ordered.new_order, updated_at = now()
    from ordered
   where ap.id = ordered.id;

  perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'queue_randomized', 'auction', 'Randomized the pending player queue');
end;
$$;

create or replace function public.admin_adjust_budget(p_team_id uuid, p_delta numeric, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams;
  v_amount numeric := round(coalesce(p_delta, 0), 2);
  v_reason text := trim(coalesce(p_reason, ''));
  v_actor text := public._vca_actor_name();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;
  if v_amount = 0 then
    raise exception 'Enter a non-zero adjustment.';
  end if;
  if v_reason = '' then
    raise exception 'A reason is required for every budget adjustment.';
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

create or replace function public.admin_reverse_transaction(p_transaction_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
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
  select * into v_tx from public.transactions where id = p_transaction_id for update;
  if v_tx.id is null then
    raise exception 'Transaction not found.';
  end if;
  if v_reason = '' then
    raise exception 'A reason is required to reverse a transaction.';
  end if;
  if v_tx.type in ('sale_reversal', 'correction') then
    raise exception 'This entry is already a reversal or correction.';
  end if;
  if exists (select 1 from public.transactions where reverses_transaction_id = v_tx.id) then
    raise exception 'This transaction has already been reversed.';
  end if;
  select * into v_team from public.teams where id = v_tx.team_id;
  if v_team.id is null then
    raise exception 'Team not found.';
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
  v_role_count integer;
  v_limit jsonb;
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
  v_limit := v_auction.role_limits -> v_player.role;
  if v_limit is not null and (v_limit ->> 'max') is not null then
    select count(*) into v_role_count
      from public.auction_players ap
      join public.players pl on pl.id = ap.player_id
     where ap.auction_id = v_auction.id and ap.pool_status = 'sold'
       and ap.team_id = p_team_id and pl.role = v_player.role;
    if v_role_count >= (v_limit ->> 'max')::integer then
      raise exception 'Role limit reached: maximum % %s.', (v_limit ->> 'max')::integer, v_player.role;
    end if;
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

create or replace function public.admin_list_leaders()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x))
      from (
        select l.id, l.user_id, l.email, l.display_name, l.phone, l.college, l.photo_url,
               l.status, l.team_id, l.created_at, l.updated_at,
               t.name as team_name, t.short_name as team_short_name,
               t.primary_color as team_color, (l.user_id is not null) as has_login
          from public.leaders l
          left join public.teams t on t.id = l.team_id
         order by l.created_at desc
      ) x
  ), '[]'::jsonb);
end;
$$;

-- ----------------------------------------------------------------------------
-- Lock down internal helper execution
-- ----------------------------------------------------------------------------

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (p.proname like '\_vca\_%' or p.proname in ('handle_new_user', 'link_leader_user'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end;
$$;
