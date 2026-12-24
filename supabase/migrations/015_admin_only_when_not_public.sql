-- ============================================================================
-- Valorant Auction — 015 restrict reads to admins only when auction.is_public is false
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
      select 1 from public.auctions a
       where a.id = p_auction_id
         and a.is_public = true
    );
$$;
