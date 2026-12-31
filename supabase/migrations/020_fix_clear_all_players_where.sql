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
  delete from public.players where id is not null;
  update public.teams set budget_remaining = budget_total, updated_at = v_now where auction_id = v_auction.id;
  if v_auction.status in ('live', 'completed') then
    update public.auctions set status = 'scheduled', updated_at = v_now where id = v_auction.id;
  end if;
  perform public._vca_log(v_auction.id, 'players_cleared', 'Cleared all ' || v_count || ' players from the pool');
  perform public._vca_audit(v_auction.id, public._vca_actor_name(), 'players_cleared', 'player', 'Cleared all ' || v_count || ' players and reset the pool');
end;
$$;

revoke execute on function public.admin_clear_all_players() from public, anon;
grant execute on function public.admin_clear_all_players() to authenticated;
