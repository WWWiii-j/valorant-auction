-- ============================================================================
-- Valorant Auction — 009 allow deleting players with closed lot history
-- ============================================================================

create or replace function public.admin_delete_player(p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players;
  v_entry public.auction_players;
  v_team public.teams;
  v_auction_id uuid;
  v_actor text := public._vca_actor_name();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_player from public.players where id = p_player_id;
  if v_player.id is null then
    raise exception 'Player not found.';
  end if;

  if exists (
    select 1 from public.lots
     where player_id = p_player_id
       and status in ('scouting', 'bidding', 'paused')
  ) then
    raise exception 'Finish or cancel the active lot for this player before deleting.';
  end if;

  for v_entry in
    select * from public.auction_players where player_id = p_player_id for update
  loop
    v_auction_id := coalesce(v_auction_id, v_entry.auction_id);
    if v_entry.pool_status = 'sold' and v_entry.team_id is not null and coalesce(v_entry.sale_price, 0) > 0 then
      select * into v_team from public.teams where id = v_entry.team_id for update;
      if v_team.id is not null then
        perform public._vca_add_tx(
          v_entry.auction_id, v_team.id, v_entry.sale_price, 'sale_reversal',
          'Player deleted: ' || coalesce(v_player.ign, 'Player') || ' removed',
          null, null, null, 'Deleted player by admin', v_actor, null
        );
      end if;
    end if;
  end loop;

  delete from public.lots where player_id = p_player_id;
  delete from public.auction_players where player_id = p_player_id;
  delete from public.players where id = p_player_id;

  if v_auction_id is not null then
    perform public._vca_audit(
      v_auction_id, v_actor, 'player_deleted', 'player',
      'Deleted player ' || coalesce(v_player.ign, p_player_id::text), p_player_id
    );
  end if;
end;
$$;
