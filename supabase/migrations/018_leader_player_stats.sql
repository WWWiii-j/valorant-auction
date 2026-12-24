-- ============================================================================
-- Valorant Auction — 018 leader player stats & tracker.gg link
-- Team leaders are also players and carry the same public profile stats as
-- drafted players while keeping email and phone restricted to admins.
-- ============================================================================

alter table public.leaders
  add column if not exists ign text,
  add column if not exists role text,
  add column if not exists secondary_role text,
  add column if not exists rank text not null default '',
  add column if not exists peak_rank text not null default '',
  add column if not exists main_agents text[] not null default '{}',
  add column if not exists kd numeric,
  add column if not exists tracker_url text,
  add column if not exists bio text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'leaders_role_check'
       and conrelid = 'public.leaders'::regclass
  ) then
    alter table public.leaders
      add constraint leaders_role_check
      check (role is null or role in ('duelist', 'controller', 'initiator', 'sentinel', 'flex'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'leaders_secondary_role_check'
       and conrelid = 'public.leaders'::regclass
  ) then
    alter table public.leaders
      add constraint leaders_secondary_role_check
      check (secondary_role is null or secondary_role in ('duelist', 'controller', 'initiator', 'sentinel', 'flex'));
  end if;
end;
$$;

-- Expose the new public player stat columns while keeping email/phone private.
revoke all on public.leaders from anon, authenticated;
grant select (
  id, user_id, display_name, college, photo_url, team_id, status,
  ign, role, secondary_role, rank, peak_rank, main_agents, kd, tracker_url, bio,
  created_at, updated_at
) on public.leaders to anon, authenticated;
grant insert, update, delete on public.leaders to authenticated;

-- Include player stats in admin_list_leaders() RPC.
create or replace function public.admin_list_leaders()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access is required.';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x))
      from (
        select l.id, l.user_id, l.email, l.display_name, l.phone, l.college, l.photo_url,
               l.ign, l.role, l.secondary_role, l.rank, l.peak_rank, l.main_agents,
               l.kd, l.tracker_url, l.bio,
               l.status, l.team_id, l.created_at, l.updated_at,
               t.name as team_name, t.short_name as team_short_name,
               t.primary_color as team_color, (l.user_id is not null) as has_login
          from public.leaders l
          left join public.teams t on t.id = l.team_id
         order by l.created_at desc
      ) x
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.admin_list_leaders() from public, anon;
grant execute on function public.admin_list_leaders() to authenticated;
