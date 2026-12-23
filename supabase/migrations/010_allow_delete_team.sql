-- ============================================================================
-- Valorant Auction — 010 allow deleting any team (except last team / active lead)
-- ============================================================================

create or replace function public.admin_delete_team(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams;
  v_now timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null then
    raise exception 'Team not found.';
  end if;

  if (select count(*) from public.teams where auction_id = v_team.auction_id) <= 1 then
    raise exception 'At least one team must remain in the auction.';
  end if;

  if exists (
    select 1 from public.lots
     where auction_id = v_team.auction_id
       and status in ('scouting', 'bidding', 'paused')
       and leading_team_id = p_team_id
  ) then
    raise exception 'This team is leading the active lot. Settle or void the bid before deleting.';
  end if;

  update public.auction_players
     set pool_status = 'pending',
         team_id = null,
         sale_price = null,
         updated_at = v_now
   where team_id = p_team_id;

  update public.lots
     set leading_bid_id = case when leading_team_id = p_team_id then null else leading_bid_id end,
         leading_team_id = case when leading_team_id = p_team_id then null else leading_team_id end,
         leading_leader_name = case when leading_team_id = p_team_id then null else leading_leader_name end,
         sold_to_team_id = case when sold_to_team_id = p_team_id then null else sold_to_team_id end,
         updated_at = v_now
   where leading_team_id = p_team_id or sold_to_team_id = p_team_id;

  delete from public.transactions where team_id = p_team_id;
  delete from public.bids where team_id = p_team_id;
  delete from public.teams where id = p_team_id;

  perform public._vca_audit(
    v_team.auction_id, public._vca_actor_name(), 'team_deleted', 'team',
    'Deleted team ' || v_team.name, p_team_id
  );
end;
$$;
