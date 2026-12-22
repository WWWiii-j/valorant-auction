import type { Auction, BidIncrementTier, AuctionPlayerView, Player, PlayerRole, Team } from '../types';

export function formatNumber(value: number, decimals = 0): string {
  return Number(value).toLocaleString('en-IN', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
  });
}

export function formatMoney(value: number | null | undefined, auction?: Pick<Auction, 'currency_symbol'> | null, decimals = 0): string {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return `${auction?.currency_symbol || 'CR'} ${formatNumber(Number(value), decimals)}`;
}

export function formatSignedMoney(value: number, auction?: Pick<Auction, 'currency_symbol'> | null): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${formatMoney(Math.abs(value), auction)}`;
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const diff = Math.max(0, now - new Date(iso).getTime());
  const sec = Math.floor(diff / 1000);
  if (sec < 10) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function avatarGradient(seed: string): [string, string] {
  const palettes: [string, string][] = [
    ['#E15F03', '#26211F'],
    ['#F28316', '#26211F'],
    ['#E15F03', '#14110F'],
    ['#F28316', '#14110F'],
    ['#26211F', '#14110F'],
    ['#D7D7D7', '#26211F'],
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return palettes[hash % palettes.length];
}

export function tierIncrement(current: number, tiers: BidIncrementTier[]): number {
  const sorted = [...tiers].sort((a, b) => a.min - b.min);
  let inc = sorted[0]?.increment ?? 10;
  for (const tier of sorted) {
    if (current >= tier.min) inc = tier.increment;
  }
  return inc;
}

export function nextMinBid(auction: Pick<Auction, 'bid_increment_tiers'>, lot: { current_bid: number | null; opening_price: number }): number {
  if (lot.current_bid == null) return lot.opening_price;
  return lot.current_bid + tierIncrement(lot.current_bid, auction.bid_increment_tiers);
}

/** Crick rule: +extension on each bid, capped at the configured lot timer. */
export function computeExtendedEndsAt(endsAtMs: number, nowMs: number, auction: Pick<Auction, 'bid_timer_seconds' | 'bid_extension_seconds' | 'late_bid_window_seconds' | 'late_extension_seconds'>): number {
  const remaining = Math.max(0, endsAtMs - nowMs);
  const extension = remaining < auction.late_bid_window_seconds * 1000
    ? auction.late_extension_seconds
    : auction.bid_extension_seconds;
  return nowMs + Math.min(auction.bid_timer_seconds * 1000, remaining + extension * 1000);
}

export function squadPlayers(teamId: string, pool: AuctionPlayerView[]): AuctionPlayerView[] {
  return pool.filter((entry) => entry.pool_status === 'sold' && entry.team_id === teamId);
}

export function roleCounts(teamId: string, pool: AuctionPlayerView[]): Record<PlayerRole, number> {
  const counts: Record<PlayerRole, number> = { duelist: 0, controller: 0, initiator: 0, sentinel: 0, flex: 0 };
  squadPlayers(teamId, pool).forEach((entry) => { counts[entry.player.role] += 1; });
  return counts;
}

export function effectiveMaxSquad(auction: Auction, team: Team): number {
  return team.max_squad_size ?? auction.max_squad_size;
}

export function effectiveMinSquad(auction: Auction, team: Team): number {
  return team.min_squad_size ?? auction.min_squad_size;
}

export function bidConstraintError(
  auction: Auction,
  team: Team | undefined,
  pool: AuctionPlayerView[],
  playerId: string,
): string | null {
  if (!team) return 'No team is assigned to this leader.';
  if (!team.is_active) return 'This team is inactive.';
  const entry = pool.find((p) => p.player_id === playerId);
  if (!entry) return 'Player is not in this auction.';
  const squad = squadPlayers(team.id, pool);
  if (squad.some((p) => p.player_id === playerId)) return 'This player is already in your squad.';
  if (squad.length >= effectiveMaxSquad(auction, team)) return 'Squad is full.';
  const role = entry.player.role;
  const limit = auction.role_limits[role];
  if (limit?.max != null && roleCounts(team.id, pool)[role] >= limit.max) {
    return `Role limit reached: maximum ${limit.max} ${role}s.`;
  }
  return null;
}

export function teamRequirementIssues(team: Team, auction: Auction, pool: AuctionPlayerView[]): string[] {
  const issues: string[] = [];
  const squad = squadPlayers(team.id, pool);
  const minSize = effectiveMinSquad(auction, team);
  const maxSize = effectiveMaxSquad(auction, team);
  if (squad.length < minSize) issues.push(`Needs ${minSize - squad.length} more player${minSize - squad.length === 1 ? '' : 's'}`);
  if (squad.length > maxSize) issues.push(`Over squad limit by ${squad.length - maxSize}`);
  const counts = roleCounts(team.id, pool);
  (Object.keys(auction.role_limits) as PlayerRole[]).forEach((role) => {
    const limit = auction.role_limits[role];
    if (limit?.min && counts[role] < limit.min) issues.push(`Needs a ${role}`);
  });
  return issues;
}

export function playerLabel(p: Pick<Player, 'ign' | 'full_name'>): string {
  return p.ign || p.full_name;
}

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
