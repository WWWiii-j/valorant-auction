create or replace function public.admin_save_player(p_input jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := nullif(trim(coalesce(p_input->>'id', '')), '')::uuid;
  v_agents text[];
  v_now timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;

  if jsonb_typeof(p_input->'main_agents') = 'array' then
    select coalesce(array_agg(value), array[]::text[])
      into v_agents
      from jsonb_array_elements_text(p_input->'main_agents') as value;
  else
    v_agents := null;
  end if;

  if v_id is not null then
    update public.players
       set full_name = coalesce(nullif(trim(p_input->>'full_name'), ''), full_name),
           ign = coalesce(nullif(trim(p_input->>'ign'), ''), ign),
           college = coalesce(p_input->>'college', college),
           role = coalesce(nullif(trim(p_input->>'role'), ''), role),
           secondary_role = nullif(trim(coalesce(p_input->>'secondary_role', '')), ''),
           rank = coalesce(nullif(trim(p_input->>'rank'), ''), rank),
           peak_rank = nullif(trim(coalesce(p_input->>'peak_rank', '')), ''),
           main_agents = coalesce(v_agents, main_agents),
           tracker_url = nullif(trim(coalesce(p_input->>'tracker_url', '')), ''),
           stats = coalesce(p_input->'stats', stats),
           photo_url = nullif(trim(coalesce(p_input->>'photo_url', '')), ''),
           bio = coalesce(p_input->>'bio', bio),
           contact_email = coalesce(p_input->>'contact_email', contact_email),
           contact_phone = coalesce(p_input->>'contact_phone', contact_phone),
           is_active = coalesce((p_input->>'is_active')::boolean, is_active),
           updated_at = v_now
     where id = v_id;

    if not found then
      raise exception 'Player not found.';
    end if;

    return v_id;
  end if;

  insert into public.players (
    full_name, ign, college, role, secondary_role, rank, peak_rank,
    main_agents, tracker_url, stats, photo_url, bio, contact_email, contact_phone, is_active
  )
  values (
    coalesce(nullif(trim(p_input->>'full_name'), ''), 'Player'),
    coalesce(nullif(trim(p_input->>'ign'), ''), 'Player'),
    coalesce(p_input->>'college', ''),
    coalesce(nullif(trim(p_input->>'role'), ''), 'flex'),
    nullif(trim(coalesce(p_input->>'secondary_role', '')), ''),
    coalesce(nullif(trim(p_input->>'rank'), ''), 'Unranked'),
    nullif(trim(coalesce(p_input->>'peak_rank', '')), ''),
    coalesce(v_agents, array[]::text[]),
    nullif(trim(coalesce(p_input->>'tracker_url', '')), ''),
    p_input->'stats',
    nullif(trim(coalesce(p_input->>'photo_url', '')), ''),
    coalesce(p_input->>'bio', ''),
    coalesce(p_input->>'contact_email', ''),
    coalesce(p_input->>'contact_phone', ''),
    coalesce((p_input->>'is_active')::boolean, true)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.admin_save_player(jsonb) from public, anon;
grant execute on function public.admin_save_player(jsonb) to authenticated;
