-- ============================================================================
-- Valorant Auction — 013 keep pre-auction read lock active while countdown is running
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
         and (a.scheduled_start_at is null or a.scheduled_start_at <= now())
    );
$$;
