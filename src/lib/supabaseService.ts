import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { basePriceForRank } from '../types';
import type {
  AdminState, Auction, AuctionPlayerView, AuctionStatus, ImportLeaderRow, ImportPlayerRow, LeaderInput,
  LeaderView, PlayerInput, PoolStatus, PublicLeader, PublicState, TeamInput, Viewer,
} from '../types';
import type { AppService } from './service';

export class SupabaseService implements AppService {
  mode = 'supabase' as const;
  private client: SupabaseClient;
  private listeners = new Set<() => void>();
  private authListeners = new Set<() => void>();

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
    this.client.auth.onAuthStateChange(() => {
      this.authListeners.forEach((fn) => fn());
      this.listeners.forEach((fn) => fn());
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    const channel = this.client
      .channel('vca-realtime')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => {
        this.listeners.forEach((fn) => fn());
      })
      .subscribe();
    return () => {
      this.listeners.delete(listener);
      void this.client.removeChannel(channel);
    };
  }

  onAuthChange(listener: () => void): () => void {
    this.authListeners.add(listener);
    return () => this.authListeners.delete(listener);
  }

  async tick(): Promise<void> {
    // Server-side / edge function handles clock settlement in Supabase mode.
  }

  async getViewer(): Promise<Viewer | null> {
    const { data: { user } } = await this.client.auth.getUser();
    if (!user) return null;
    // Only trust server-controlled app_metadata.role, never user-editable user_metadata.
    const role = user.app_metadata?.role === 'admin' ? 'admin' : 'leader';
    if (role === 'admin') {
      return {
        id: user.id,
        email: user.email || '',
        display_name: (user.user_metadata?.display_name as string) || 'Auction Admin',
        role: 'admin',
        leader_id: null,
        team_id: null,
        team_name: null,
        status: 'active',
      };
    }
    const { data: leader } = await this.client
      .from('leaders')
      .select('*, teams(name)')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!leader) return null;
    return {
      id: user.id,
      email: user.email || leader.email,
      display_name: leader.display_name,
      role: 'leader',
      leader_id: leader.id,
      team_id: leader.team_id,
      team_name: (leader.teams as { name?: string } | null)?.name || null,
      status: leader.status,
    };
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await this.client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message);
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
  }

  async changeAdminPassword(_currentPassword: string, newPassword: string): Promise<void> {
    if (newPassword.length < 8) throw new Error('New password must be at least 8 characters.');
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  }

  async getPublicState(auctionId?: string): Promise<PublicState> {
    const auctionQuery = auctionId
      ? this.client.from('auctions').select('*').eq('id', auctionId).maybeSingle()
      : this.client.from('auctions').select('*').order('created_at', { ascending: false }).limit(1).maybeSingle();
    const { data: auction, error } = await auctionQuery;
    if (error) throw new Error(error.message);
    if (!auction) {
      return {
        auction: null, teams: [], pool: [], activeLot: null, activeLotBids: [],
        recentLots: [], activity: [], viewer: await this.getViewer(),
        server_now: new Date().toISOString(), mode: 'supabase',
      };
    }

    const [teamsRes, poolRes, leadersRes, lotsRes, actRes, viewer] = await Promise.all([
      this.client.from('teams').select('*').eq('auction_id', auction.id).order('sort_order'),
      this.client.from('auction_players').select('*, player:players(*)').eq('auction_id', auction.id).order('lot_order'),
      this.client.from('leaders').select('id, display_name, college, photo_url, team_id, status').eq('status', 'active').not('team_id', 'is', null),
      this.client.from('lots').select('*').eq('auction_id', auction.id).order('lot_number', { ascending: false }).limit(12),
      this.client.from('activity_events').select('*').eq('auction_id', auction.id).order('created_at', { ascending: false }).limit(80),
      this.getViewer(),
    ]);

    const recentLots = lotsRes.data || [];
    const latest = recentLots[0] || null;
    const activeLot = auction.status === 'live' && latest && latest.status !== 'cancelled' ? latest : null;
    const activeLotBids = activeLot
      ? (await this.client.from('bids').select('*').eq('lot_id', activeLot.id).order('created_at', { ascending: false })).data || []
      : [];

    return {
      auction,
      teams: teamsRes.data || [],
      pool: (poolRes.data || []) as AuctionPlayerView[],
      leaders: (leadersRes.data || []) as PublicLeader[],
      activeLot,
      activeLotBids,
      recentLots,
      activity: actRes.data || [],
      viewer,
      server_now: new Date().toISOString(),
      mode: 'supabase',
    };
  }

  async getAdminState(auctionId?: string): Promise<AdminState> {
    const pub = await this.getPublicState(auctionId);
    if (!pub.auction) {
      return {
        auctions: [], auction: null, teams: [], pool: [], lots: [], bids: [],
        transactions: [], activity: [], leaders: [], audit: [], viewer: pub.viewer,
        server_now: pub.server_now, mode: 'supabase',
      };
    }
    const id = pub.auction.id;
    const [auctionsRes, lotsRes, bidsRes, txRes, leadersRes, auditRes] = await Promise.all([
      this.client.from('auctions').select('*').order('created_at', { ascending: false }),
      this.client.from('lots').select('*').eq('auction_id', id).order('lot_number', { ascending: false }),
      this.client.from('bids').select('*').eq('auction_id', id).order('created_at', { ascending: false }),
      this.client.from('transactions').select('*').eq('auction_id', id).order('created_at', { ascending: false }),
      this.client.from('leaders').select('*').order('created_at', { ascending: false }),
      this.client.from('audit_logs').select('*').eq('auction_id', id).order('created_at', { ascending: false }).limit(150),
    ]);
    const leaders: LeaderView[] = (leadersRes.data || []).map((l) => {
      const team = pub.teams.find((t) => t.id === l.team_id);
      return {
        ...l,
        team_name: team?.name || null,
        team_short_name: team?.short_name || null,
        team_color: team?.primary_color || null,
        has_login: Boolean(l.user_id),
      };
    });
    return {
      auctions: auctionsRes.data || [pub.auction],
      auction: pub.auction,
      teams: pub.teams,
      pool: pub.pool,
      lots: lotsRes.data || [],
      bids: bidsRes.data || [],
      transactions: txRes.data || [],
      activity: pub.activity,
      leaders,
      audit: auditRes.data || [],
      viewer: pub.viewer,
      server_now: new Date().toISOString(),
      mode: 'supabase',
    };
  }

  private async rpc(fn: string, args: Record<string, unknown>) {
    const { error } = await this.client.rpc(fn, args);
    if (error) throw new Error(error.message);
  }

  async placeBid(lotId: string, amount: number) { await this.rpc('place_bid', { p_lot_id: lotId, p_amount: amount }); }
  async adminPlaceBid(lotId: string, teamId: string, amount: number, reason: string) { await this.rpc('admin_place_bid', { p_lot_id: lotId, p_team_id: teamId, p_amount: amount, p_reason: reason }); }
  async adminVoidBid(bidId: string, reason: string) { await this.rpc('admin_void_bid', { p_bid_id: bidId, p_reason: reason }); }
  async adminPauseLot(lotId: string, reason = '') { await this.rpc('admin_pause_lot', { p_lot_id: lotId, p_reason: reason }); }
  async adminResumeLot(lotId: string) { await this.rpc('admin_resume_lot', { p_lot_id: lotId }); }
  async adminExtendLot(lotId: string, seconds: number) { await this.rpc('admin_extend_lot', { p_lot_id: lotId, p_seconds: seconds }); }
  async adminGavel(lotId: string) { await this.rpc('admin_gavel', { p_lot_id: lotId }); }
  async adminMarkUnsold(lotId: string) { await this.rpc('admin_mark_unsold', { p_lot_id: lotId }); }
  async adminAdvance() { await this.rpc('admin_advance', {}); }
  async adminOpenPlayer(auctionPlayerId: string) { await this.rpc('admin_open_player', { p_auction_player_id: auctionPlayerId }); }
  async adminSetStatus(status: AuctionStatus) { await this.rpc('admin_set_status', { p_status: status }); }
  async adminEndAuction() { await this.rpc('admin_end_auction', {}); }
  async adminResetAuction() { await this.rpc('admin_reset_auction', {}); }

  async saveAuction(input: Auction) {
    const { error } = await this.client.from('auctions').upsert(input);
    if (error) throw new Error(error.message);
  }
  async saveTeam(input: TeamInput) {
    const { error } = await this.client.from('teams').upsert(input);
    if (error) throw new Error(error.message);
  }
  async deleteTeam(teamId: string) {
    const { error } = await this.client.from('teams').delete().eq('id', teamId);
    if (error) throw new Error(error.message);
  }
  async savePlayer(input: PlayerInput) {
    const { base_price, lot_order, auction_player_id, ...playerFields } = input;
    const { data, error } = await this.client.from('players').upsert(playerFields).select().single();
    if (error) throw new Error(error.message);
    if (auction_player_id) {
      const patch: { base_price?: number; lot_order?: number } = {};
      if (base_price != null) patch.base_price = base_price;
      if (lot_order != null) patch.lot_order = lot_order;
      if (Object.keys(patch).length > 0) {
        await this.updatePoolEntry(auction_player_id, patch);
      }
    } else if (!input.id && data) {
      await this.addPlayerToAuction(data.id, base_price ?? 50);
    }
  }
  async deletePlayer(playerId: string) {
    const { error } = await this.client.from('players').delete().eq('id', playerId);
    if (error) throw new Error(error.message);
  }
  async clearAllPlayers() {
    const pub = await this.getPublicState();
    if (pub.auction) {
      const { error: poolErr } = await this.client.from('auction_players').delete().eq('auction_id', pub.auction.id);
      if (poolErr) throw new Error(poolErr.message);
    }
    const { error } = await this.client.from('players').delete().neq('id', '');
    if (error) throw new Error(error.message);
  }
  async addPlayerToAuction(playerId: string, basePrice = 50) {
    const pub = await this.getPublicState();
    if (!pub.auction) throw new Error('No active auction.');
    const { error } = await this.client.from('auction_players').insert({
      auction_id: pub.auction.id, player_id: playerId, base_price: basePrice,
      lot_order: pub.pool.length + 1, pool_status: 'pending',
    });
    if (error) throw new Error(error.message);
  }
  async removePlayerFromAuction(auctionPlayerId: string) {
    const { error } = await this.client.from('auction_players').delete().eq('id', auctionPlayerId);
    if (error) throw new Error(error.message);
  }
  async updatePoolEntry(auctionPlayerId: string, patch: { base_price?: number; lot_order?: number; pool_status?: PoolStatus }) {
    const { error } = await this.client.from('auction_players').update(patch).eq('id', auctionPlayerId);
    if (error) throw new Error(error.message);
  }
  async randomizeQueue() { await this.rpc('randomize_queue', {}); }
  async importPlayers(rows: ImportPlayerRow[]): Promise<number> {
    const pub = await this.getPublicState();
    const rankPrices = pub.auction?.rank_base_prices;
    let count = 0;
    for (const row of rows) {
      const rank = row.rank || 'Unranked';
      await this.savePlayer({
        full_name: row.full_name,
        ign: row.ign,
        college: row.college,
        role: (row.role?.toLowerCase() as PlayerInput['role']) || 'flex',
        secondary_role: (row.secondary_role?.toLowerCase() as PlayerInput['secondary_role']) || null,
        rank,
        peak_rank: row.peak_rank,
        main_agents: row.main_agents ? row.main_agents.split(/[;,/|]/).map((s) => s.trim()).filter(Boolean) : undefined,
        tracker_url: row.tracker_url || null,
        stats: { acs: row.acs ?? null, kd: row.kd ?? null, hs_pct: row.hs_pct ?? null, win_pct: row.win_pct ?? null, adr: row.adr ?? null, kast_pct: row.kast_pct ?? null, matches: row.matches ?? null },
        photo_url: row.photo_url || null,
        bio: row.bio || '',
        contact_email: row.contact_email || '',
        contact_phone: row.contact_phone || '',
        is_active: true,
        base_price: row.base_price ?? basePriceForRank(rank, rankPrices),
      });
      count += 1;
    }
    return count;
  }
  async applyRankBasePrices(): Promise<number> {
    const admin = await this.getAdminState();
    const rankPrices = admin.auction?.rank_base_prices;
    let updated = 0;
    for (const entry of admin.pool) {
      if (entry.pool_status === 'active' || entry.pool_status === 'sold') continue;
      const nextPrice = basePriceForRank(entry.player.rank, rankPrices);
      if (entry.base_price !== nextPrice) {
        await this.updatePoolEntry(entry.id, { base_price: nextPrice });
        updated += 1;
      }
    }
    return updated;
  }
  async saveLeader(input: LeaderInput) {
    const { password: _pw, ...fields } = input;
    const { error } = await this.client.from('leaders').upsert(fields);
    if (error) throw new Error(error.message);
  }
  async importLeaders(rows: ImportLeaderRow[]): Promise<number> {
    const pub = await this.getPublicState();
    let count = 0;
    for (const row of rows) {
      const email = row.email?.trim().toLowerCase();
      if (!email || !email.includes('@')) continue;
      const teamKey = row.team?.trim().toLowerCase();
      const matchedTeam = teamKey
        ? pub.teams.find((t) =>
            t.id.toLowerCase() === teamKey
            || t.short_name.toLowerCase() === teamKey
            || t.name.toLowerCase() === teamKey)
        : undefined;
      await this.saveLeader({
        email,
        display_name: row.display_name?.trim() || email.split('@')[0],
        phone: row.phone?.trim() || '',
        college: row.college?.trim() || '',
        photo_url: row.photo_url?.trim() || null,
        status: row.status || 'active',
        team_id: matchedTeam?.id || null,
        password: row.password,
      });
      count += 1;
    }
    return count;
  }
  async deleteLeader(leaderId: string) {
    const { error } = await this.client.from('leaders').delete().eq('id', leaderId);
    if (error) throw new Error(error.message);
  }
  async clearAllLeaders() {
    const { error } = await this.client.from('leaders').delete().neq('id', '');
    if (error) throw new Error(error.message);
  }
  async adminAdjustBudget(teamId: string, delta: number, reason: string) { await this.rpc('admin_adjust_budget', { p_team_id: teamId, p_delta: delta, p_reason: reason }); }
  async adminReverseTransaction(transactionId: string, reason: string) { await this.rpc('admin_reverse_transaction', { p_transaction_id: transactionId, p_reason: reason }); }
  async adminAssignPlayer(auctionPlayerId: string, teamId: string, price: number, reason: string) { await this.rpc('admin_assign_player', { p_auction_player_id: auctionPlayerId, p_team_id: teamId, p_price: price, p_reason: reason }); }
  async adminReauctionUnsold(auctionPlayerId: string) { await this.updatePoolEntry(auctionPlayerId, { pool_status: 'pending' }); }
}
