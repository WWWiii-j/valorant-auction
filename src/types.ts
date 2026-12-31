export type PlayerRole = 'duelist' | 'controller' | 'initiator' | 'sentinel' | 'flex';
export type AuctionStatus = 'draft' | 'scheduled' | 'live' | 'completed' | 'cancelled';
export type PoolStatus = 'pending' | 'active' | 'sold' | 'unsold' | 'withdrawn';
export type LotStatus = 'scouting' | 'bidding' | 'paused' | 'sold' | 'unsold' | 'cancelled';
export type PausedFromStatus = 'scouting' | 'bidding';
export const SCOUTING_SECONDS = 45;
export type BidStatus = 'leading' | 'outbid' | 'winning' | 'voided';
export type TransactionType = 'sale' | 'manual_sale' | 'adjustment' | 'sale_reversal' | 'correction';
export type LeaderStatus = 'invited' | 'active' | 'suspended';

export const ROLE_LABELS: Record<PlayerRole, string> = {
  duelist: 'Duelist',
  controller: 'Controller',
  initiator: 'Initiator',
  sentinel: 'Sentinel',
  flex: 'Flex',
};

export const ROLE_ORDER: PlayerRole[] = ['duelist', 'controller', 'initiator', 'sentinel', 'flex'];

export const VALORANT_RANK_TIERS = [
  'Iron',
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Diamond',
  'Ascendant',
  'Immortal',
  'Radiant',
  'Unranked',
] as const;

export const DEFAULT_RANK_BASE_PRICES: Record<string, number> = {
  Iron: 20,
  Bronze: 30,
  Silver: 40,
  Gold: 50,
  Platinum: 60,
  Diamond: 75,
  Ascendant: 90,
  Immortal: 110,
  Radiant: 150,
  Unranked: 50,
};

export function basePriceForRank(rank: string | null | undefined, overrides?: Record<string, number> | null): number {
  const prices = { ...DEFAULT_RANK_BASE_PRICES, ...(overrides || {}) };
  const normalized = (rank || '').trim().toLowerCase();
  if (!normalized) return prices.Unranked ?? 50;
  for (const tier of VALORANT_RANK_TIERS) {
    if (normalized.startsWith(tier.toLowerCase())) {
      const v = prices[tier];
      return Number.isFinite(v) && v >= 0 ? v : 50;
    }
  }
  return prices.Unranked ?? 50;
}

export interface BidIncrementTier {
  min: number;
  increment: number;
}

export interface RoleLimit {
  min: number;
  max: number | null;
}

export interface Auction {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  hero_line_one: string;
  hero_line_two: string;
  hero_line_three: string;
  registration_url: string;
  venue: string;
  season: string;
  status: AuctionStatus;
  is_public: boolean;
  scheduled_start_at: string | null;
  currency_symbol: string;
  budget_total: number;
  min_squad_size: number;
  max_squad_size: number;
  bid_timer_seconds: number;
  bid_extension_seconds: number;
  late_bid_window_seconds: number;
  late_extension_seconds: number;
  sold_display_seconds: number;
  unsold_display_seconds: number;
  auto_advance: boolean;
  auto_start: boolean;
  allow_leader_bids: boolean;
  bid_increment_tiers: BidIncrementTier[];
  role_limits: Partial<Record<PlayerRole, RoleLimit>>;
  rank_base_prices?: Record<string, number>;
  created_at: string;
  updated_at: string;
}

export interface Team {
  id: string;
  auction_id: string;
  name: string;
  short_name: string;
  primary_color: string;
  secondary_color: string;
  logo_url: string | null;
  budget_total: number;
  budget_remaining: number;
  min_squad_size: number | null;
  max_squad_size: number | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Player {
  id: string;
  full_name: string;
  ign: string;
  college: string;
  role: PlayerRole;
  secondary_role: PlayerRole | null;
  rank: string;
  peak_rank?: string;
  main_agents?: string[];
  tracker_url?: string | null;
  kd?: number | null;
  photo_url: string | null;
  bio: string;
  contact_email: string;
  contact_phone: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuctionPlayer {
  id: string;
  auction_id: string;
  player_id: string;
  base_price: number;
  lot_order: number;
  pool_status: PoolStatus;
  team_id: string | null;
  sale_price: number | null;
  created_at: string;
  updated_at: string;
}

export interface AuctionPlayerView extends AuctionPlayer {
  player: Player;
}

export interface Lot {
  id: string;
  auction_id: string;
  auction_player_id: string;
  player_id: string;
  lot_number: number;
  status: LotStatus;
  opening_price: number;
  current_bid: number | null;
  leading_team_id: string | null;
  leading_bid_id: string | null;
  leading_leader_name: string | null;
  starts_at: string;
  ends_at: string | null;
  paused_remaining_ms: number | null;
  paused_at: string | null;
  paused_from_status?: PausedFromStatus | null;
  sold_price: number | null;
  sold_to_team_id: string | null;
  closed_at: string | null;
  closed_reason: string | null;
  next_advance_at: string | null;
  bid_count: number;
  extension_count?: number;
  max_ends_at?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Bid {
  id: string;
  auction_id: string;
  lot_id: string;
  team_id: string;
  amount: number;
  leader_id: string | null;
  placed_by_name: string;
  placed_by_role: 'leader' | 'admin';
  status: BidStatus;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
}

export interface Transaction {
  id: string;
  auction_id: string;
  team_id: string;
  lot_id: string | null;
  player_id: string | null;
  bid_id: string | null;
  type: TransactionType;
  amount: number;
  budget_before: number;
  budget_after: number;
  description: string;
  reason: string;
  created_by_name: string;
  reverses_transaction_id: string | null;
  created_at: string;
}

export interface ActivityEvent {
  id: string;
  auction_id: string;
  lot_id: string | null;
  team_id: string | null;
  player_id: string | null;
  type: string;
  message: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AuditEntry {
  id: string;
  auction_id: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
}

export interface Leader {
  id: string;
  user_id: string | null;
  email: string;
  display_name: string;
  phone: string;
  college: string;
  photo_url?: string | null;
  ign?: string | null;
  role?: PlayerRole | null;
  secondary_role?: PlayerRole | null;
  rank?: string;
  peak_rank?: string;
  main_agents?: string[];
  kd?: number | null;
  tracker_url?: string | null;
  bio?: string;
  status: LeaderStatus;
  team_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeaderView extends Leader {
  team_name: string | null;
  team_short_name: string | null;
  team_color: string | null;
  has_login: boolean;
}

export type ViewerRole = 'admin' | 'leader';

export interface Viewer {
  id: string;
  email: string;
  display_name: string;
  role: ViewerRole;
  leader_id: string | null;
  team_id: string | null;
  team_name: string | null;
  status: LeaderStatus | 'active';
}

export interface PublicLeader {
  id: string;
  display_name: string;
  college: string;
  photo_url?: string | null;
  ign?: string | null;
  role?: PlayerRole | null;
  secondary_role?: PlayerRole | null;
  rank?: string;
  peak_rank?: string;
  main_agents?: string[];
  kd?: number | null;
  tracker_url?: string | null;
  bio?: string;
  team_id: string | null;
  status: LeaderStatus;
}

export interface PublicState {
  auction: Auction | null;
  teams: Team[];
  pool: AuctionPlayerView[];
  leaders?: PublicLeader[];
  activeLot: Lot | null;
  activeLotBids: Bid[];
  recentLots: Lot[];
  activity: ActivityEvent[];
  viewer: Viewer | null;
  server_now: string;
  mode: 'local' | 'supabase';
  is_demo?: boolean;
  demo_session_id?: string;
  demo_seq?: number;
}

export interface AdminState {
  auctions: Auction[];
  auction: Auction | null;
  teams: Team[];
  pool: AuctionPlayerView[];
  lots: Lot[];
  bids: Bid[];
  transactions: Transaction[];
  activity: ActivityEvent[];
  leaders: LeaderView[];
  audit: AuditEntry[];
  viewer: Viewer | null;
  server_now: string;
  mode: 'local' | 'supabase';
}

export interface LeaderInput {
  id?: string;
  email: string;
  display_name: string;
  phone: string;
  college: string;
  photo_url?: string | null;
  ign?: string | null;
  role?: PlayerRole | null;
  secondary_role?: PlayerRole | null;
  rank?: string;
  peak_rank?: string;
  main_agents?: string[];
  kd?: number | null;
  tracker_url?: string | null;
  bio?: string;
  status: LeaderStatus;
  team_id: string | null;
  password?: string;
}

export interface PlayerInput {
  id?: string;
  full_name: string;
  ign: string;
  college: string;
  role: PlayerRole;
  secondary_role: PlayerRole | null;
  rank: string;
  peak_rank?: string;
  main_agents?: string[];
  tracker_url?: string | null;
  kd?: number | null;
  photo_url: string | null;
  bio: string;
  contact_email: string;
  contact_phone: string;
  is_active: boolean;
  base_price?: number;
  lot_order?: number;
  auction_player_id?: string;
}

export interface TeamInput {
  id?: string;
  name: string;
  short_name: string;
  primary_color: string;
  secondary_color: string;
  logo_url: string | null;
  budget_total: number;
  min_squad_size: number | null;
  max_squad_size: number | null;
  sort_order: number;
  is_active: boolean;
}

export interface ImportPlayerRow {
  full_name: string;
  ign: string;
  college: string;
  role: string;
  secondary_role?: string;
  rank?: string;
  peak_rank?: string;
  main_agents?: string;
  tracker_url?: string;
  kd?: number;
  photo_url?: string;
  bio?: string;
  base_price?: number;
  contact_email?: string;
  contact_phone?: string;
}

export interface ImportLeaderRow {
  display_name: string;
  email: string;
  phone?: string;
  college?: string;
  team?: string;
  status?: LeaderStatus;
  password?: string;
  photo_url?: string;
  ign?: string;
  role?: string;
  secondary_role?: string;
  rank?: string;
  peak_rank?: string;
  main_agents?: string;
  kd?: number;
  tracker_url?: string;
  bio?: string;
}
