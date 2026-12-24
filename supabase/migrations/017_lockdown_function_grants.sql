-- ============================================================================
-- Valorant Auction — 017 lock down function search_path and EXECUTE grants
--
-- Keeps EXECUTE granted to (anon, authenticated) ONLY for the 3 functions
-- required by RLS policies and logged-out visitors:
--   1. public._vca_can_read_auction(uuid)  (RLS policies on public reads)
--   2. public.is_admin()                   (RLS policies on public reads)
--   3. public.get_server_time()            (clock sync in getPublicState)
--
-- Everything else is restricted to authenticated (admin_*, place_bid,
-- process_clock, randomize_queue) or fully revoked (internal _vca_* helpers
-- and trigger functions).
-- ============================================================================

-- 1. Fix mutable search_path on trigger function and revoke direct execution
alter function public.set_updated_at() set search_path = public;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- 2. Revoke PUBLIC/anon EXECUTE on all admin_* RPCs + randomize_queue, grant to authenticated
revoke execute on function public.admin_adjust_budget(uuid, numeric, text) from public, anon;
revoke execute on function public.admin_advance() from public, anon;
revoke execute on function public.admin_assign_player(uuid, uuid, numeric, text) from public, anon;
revoke execute on function public.admin_clear_all_players() from public, anon;
revoke execute on function public.admin_clear_team_squad(uuid) from public, anon;
revoke execute on function public.admin_delete_player(uuid) from public, anon;
revoke execute on function public.admin_delete_team(uuid) from public, anon;
revoke execute on function public.admin_end_auction() from public, anon;
revoke execute on function public.admin_extend_lot(uuid, numeric) from public, anon;
revoke execute on function public.admin_gavel(uuid) from public, anon;
revoke execute on function public.admin_list_leaders() from public, anon;
revoke execute on function public.admin_list_player_contacts() from public, anon;
revoke execute on function public.admin_mark_unsold(uuid) from public, anon;
revoke execute on function public.admin_open_player(uuid) from public, anon;
revoke execute on function public.admin_pause_lot(uuid, text) from public, anon;
revoke execute on function public.admin_place_bid(uuid, uuid, numeric, text) from public, anon;
revoke execute on function public.admin_reauction_unsold(uuid) from public, anon;
revoke execute on function public.admin_remove_player_from_auction(uuid) from public, anon;
revoke execute on function public.admin_reset_auction() from public, anon;
revoke execute on function public.admin_resume_lot(uuid) from public, anon;
revoke execute on function public.admin_reverse_transaction(uuid, text) from public, anon;
revoke execute on function public.admin_save_team(jsonb) from public, anon;
revoke execute on function public.admin_set_status(text) from public, anon;
revoke execute on function public.admin_skip_scouting(uuid) from public, anon;
revoke execute on function public.admin_void_bid(uuid, text) from public, anon;
revoke execute on function public.randomize_queue() from public, anon;

grant execute on function public.admin_adjust_budget(uuid, numeric, text) to authenticated;
grant execute on function public.admin_advance() to authenticated;
grant execute on function public.admin_assign_player(uuid, uuid, numeric, text) to authenticated;
grant execute on function public.admin_clear_all_players() to authenticated;
grant execute on function public.admin_clear_team_squad(uuid) to authenticated;
grant execute on function public.admin_delete_player(uuid) to authenticated;
grant execute on function public.admin_delete_team(uuid) to authenticated;
grant execute on function public.admin_end_auction() to authenticated;
grant execute on function public.admin_extend_lot(uuid, numeric) to authenticated;
grant execute on function public.admin_gavel(uuid) to authenticated;
grant execute on function public.admin_list_leaders() to authenticated;
grant execute on function public.admin_list_player_contacts() to authenticated;
grant execute on function public.admin_mark_unsold(uuid) to authenticated;
grant execute on function public.admin_open_player(uuid) to authenticated;
grant execute on function public.admin_pause_lot(uuid, text) to authenticated;
grant execute on function public.admin_place_bid(uuid, uuid, numeric, text) to authenticated;
grant execute on function public.admin_reauction_unsold(uuid) to authenticated;
grant execute on function public.admin_remove_player_from_auction(uuid) to authenticated;
grant execute on function public.admin_reset_auction() to authenticated;
grant execute on function public.admin_resume_lot(uuid) to authenticated;
grant execute on function public.admin_reverse_transaction(uuid, text) to authenticated;
grant execute on function public.admin_save_team(jsonb) to authenticated;
grant execute on function public.admin_set_status(text) to authenticated;
grant execute on function public.admin_skip_scouting(uuid) to authenticated;
grant execute on function public.admin_void_bid(uuid, text) to authenticated;
grant execute on function public.randomize_queue() to authenticated;

-- 3. Leader/authenticated-only functions
revoke execute on function public.place_bid(uuid, numeric) from public, anon;
grant execute on function public.place_bid(uuid, numeric) to authenticated;

revoke execute on function public.process_clock(uuid) from public, anon;
grant execute on function public.process_clock(uuid) to authenticated;

-- 4. Explicitly revoke PUBLIC/anon/authenticated on internal helpers & triggers
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname not in ('_vca_can_read_auction', 'is_admin', 'get_server_time')
       and (p.proname like '\_vca\_%' or p.proname in ('handle_new_user', 'link_leader_user'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end;
$$;

-- 5. Confirm required public/RLS helpers stay readable by anon & authenticated
revoke execute on function public._vca_can_read_auction(uuid) from public;
grant execute on function public._vca_can_read_auction(uuid) to anon, authenticated;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

revoke execute on function public.get_server_time() from public;
grant execute on function public.get_server_time() to anon, authenticated;
