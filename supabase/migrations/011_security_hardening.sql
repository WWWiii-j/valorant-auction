-- ============================================================================
-- Valorant Auction — 011 security hardening
-- 1. Revoke public/anon/authenticated execute on _vca_start_bidding_lot.
-- 2. Restrict public.players SELECT to non-PII columns (exclude contact_email,
--    contact_phone) while keeping admin access via admin_list_player_contacts().
-- ============================================================================

revoke execute on function public._vca_start_bidding_lot(uuid) from public, anon, authenticated;

revoke all on public.players from anon, authenticated;
grant select (
  id, full_name, ign, college, role, secondary_role, rank, peak_rank,
  main_agents, tracker_url, stats, photo_url, bio, is_active, created_at, updated_at
) on public.players to anon, authenticated;
grant insert, update, delete on public.players to authenticated;

create or replace function public.admin_list_player_contacts()
returns table (
  id uuid,
  contact_email text,
  contact_phone text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  return query
    select p.id, p.contact_email, p.contact_phone
      from public.players p;
end;
$$;

grant execute on function public.admin_list_player_contacts() to authenticated;
