-- ============================================================================
-- Valorant Auction — 019 restore active leader read access when is_public is false
-- Active team leaders must always be able to view the auction, teams, players,
-- lots, bids, and activity feed so they can scout and bid. Logged-out
-- spectators and suspended/invited accounts remain blocked when is_public=false.
-- ============================================================================

create or replace function public._vca_can_read_auction(p_auction_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1 from public.leaders l
       where l.user_id = auth.uid()
         and l.status = 'active'
    )
    or exists (
      select 1 from public.auctions a
       where a.id = p_auction_id
         and a.is_public = true
    );
$$;

revoke execute on function public._vca_can_read_auction(uuid) from public;
grant execute on function public._vca_can_read_auction(uuid) to anon, authenticated;
