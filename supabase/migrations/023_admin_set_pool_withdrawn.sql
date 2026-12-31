create or replace function public.admin_set_pool_withdrawn(
  p_auction_player_id uuid,
  p_withdrawn boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.auction_players;
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;

  select * into v_entry
    from public.auction_players
   where id = p_auction_player_id
   for update;

  if v_entry.id is null then
    raise exception 'Pool entry not found.';
  end if;

  if p_withdrawn then
    if v_entry.pool_status <> 'pending' then
      raise exception 'Only pending players can be withdrawn.';
    end if;
    update public.auction_players
       set pool_status = 'withdrawn',
           updated_at = now()
     where id = v_entry.id;
  else
    if v_entry.pool_status <> 'withdrawn' then
      raise exception 'Only withdrawn players can be restored to pending.';
    end if;
    update public.auction_players
       set pool_status = 'pending',
           updated_at = now()
     where id = v_entry.id;
  end if;
end;
$$;

revoke execute on function public.admin_set_pool_withdrawn(uuid, boolean) from public, anon;
grant execute on function public.admin_set_pool_withdrawn(uuid, boolean) to authenticated;
