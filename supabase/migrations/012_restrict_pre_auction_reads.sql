-- ============================================================================
-- Valorant Auction — 012 restrict pre-auction reads on teams, pool, lots, bids, activity
-- Admins and active leaders retain full read access; anon/non-leaders can only
-- read once the auction has started (status in ('live', 'completed')).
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
         and a.status in ('live', 'completed')
    );
$$;

revoke execute on function public._vca_can_read_auction(uuid) from public;
grant execute on function public._vca_can_read_auction(uuid) to anon, authenticated;

drop policy if exists "public read teams" on public.teams;
create policy "public read teams" on public.teams
  for select to anon, authenticated
  using (public._vca_can_read_auction(auction_id));

drop policy if exists "public read auction_players" on public.auction_players;
create policy "public read auction_players" on public.auction_players
  for select to anon, authenticated
  using (public._vca_can_read_auction(auction_id));

drop policy if exists "public read lots" on public.lots;
create policy "public read lots" on public.lots
  for select to anon, authenticated
  using (public._vca_can_read_auction(auction_id));

drop policy if exists "public read bids" on public.bids;
create policy "public read bids" on public.bids
  for select to anon, authenticated
  using (public._vca_can_read_auction(auction_id));

drop policy if exists "public read activity" on public.activity_events;
create policy "public read activity" on public.activity_events
  for select to anon, authenticated
  using (public._vca_can_read_auction(auction_id));
