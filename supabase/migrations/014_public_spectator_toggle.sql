-- ============================================================================
-- Valorant Auction — 014 allow public spectator access when auction.is_public is true
-- while keeping auction metadata (countdown, venue, title) readable by everyone
-- ============================================================================

drop policy if exists "public read auctions" on public.auctions;
create policy "public read auctions" on public.auctions
  for select to anon, authenticated
  using (true);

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
