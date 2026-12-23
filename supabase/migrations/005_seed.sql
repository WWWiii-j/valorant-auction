-- ============================================================================
-- Valorant Auction — 005 seed
-- Creates the initial auction + 8 teams if the database is empty.
-- (Players can be imported from CSV in Admin → Players & Pool.)
-- ============================================================================

do $$
declare
  v_auction uuid;
begin
  if exists (select 1 from public.auctions) then
    return;
  end if;

  insert into public.auctions (
    name, subtitle, description, hero_line_one, hero_line_two, hero_line_three,
    venue, season, status, is_public, scheduled_start_at,
    bid_increment_tiers, role_limits
  )
  values (
    'Valorant Auction League',
    'Season 2026 · National Collegiate Draft',
    'Sixty college VALORANT players are up for grabs. Eight university teams want them. It all happens at one table.',
    'Sixty players.',
    'Eight teams.',
    'Who gets who?',
    'National Esports Arena · Bengaluru',
    '2026',
    'scheduled',
    true,
    now(),
    '[{"min": 0, "increment": 10}, {"min": 500, "increment": 20}, {"min": 900, "increment": 25}]'::jsonb,
    '{"duelist": {"min": 1, "max": 2}, "controller": {"min": 1, "max": 2}, "initiator": {"min": 1, "max": 2}, "sentinel": {"min": 1, "max": 2}, "flex": {"min": 0, "max": 2}}'::jsonb
  )
  returning id into v_auction;

  insert into public.teams (
    auction_id, name, short_name, primary_color, secondary_color,
    budget_total, budget_remaining, sort_order, is_active
  )
  select v_auction, t.name, t.short_name, t.primary_color, t.secondary_color, 1000, 1000, t.sort_order, true
    from (values
      ('Team Inferno', 'INF', '#E15F03', '#14110F', 1),
      ('Nova Core', 'NVA', '#F28316', '#14110F', 2),
      ('Ascent Five', 'ASC', '#D7D7D7', '#14110F', 3),
      ('Cypher Guard', 'CYG', '#26211F', '#D7D7D7', 4),
      ('Radiant Rivals', 'RAD', '#E15F03', '#D7D7D7', 5),
      ('Split Seconds', 'SPL', '#F28316', '#26211F', 6),
      ('Breeze Academy', 'BRZ', '#D7D7D7', '#26211F', 7),
      ('Haven United', 'HVN', '#26211F', '#F28316', 8)
    ) as t(name, short_name, primary_color, secondary_color, sort_order);
end;
$$;
