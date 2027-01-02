import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { basePriceForRank, ROLE_ORDER } from '../types';
import type {
  AdminState, Auction, AuctionPlayerView, AuctionStatus, ImportLeaderRow, ImportPlayerRow, LeaderInput,
  LeaderView, Player, PlayerInput, PoolStatus, PublicLeader, PublicState, TeamInput, Viewer,
} from '../types';
import type { AppService } from './service';
import { normalizeTrackerUrl } from './tracker';
import { validateImageUrl } from './format';
import { DemoAuctionSandbox } from './demoSandbox';
import { serverNow, setServerNow } from './serverClock';

const PUBLIC_PLAYER_COLS = 'id, full_name, ign, college, role, secondary_role, rank, peak_rank, main_agents, tracker_url, stats, photo_url, bio, is_active, created_at, updated_at';
const MIN_LEADER_PASSWORD_LEN = 10;

function generateSecurePassword(length = 16): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export class SupabaseService implements AppService {
  mode = 'supabase' as const;
  private client: SupabaseClient;
  private listeners = new Set<() => void>();
  private authListeners = new Set<() => void>();
  private channelSeq = 0;
  private cachedViewer: { loaded: boolean; value: Viewer | null } = { loaded: false, value: null };
  private viewerPromise: Promise<Viewer | null> | null = null;
  private knownLiveAuctionId: string | null = null;
  private demoSandbox: DemoAuctionSandbox;
  private demoChannel: RealtimeChannel | null = null;
  private demoBc: BroadcastChannel | null = null;
  private demoChannelReady = false;
  private liveSyncChannel: RealtimeChannel | null = null;
  private liveSyncReady = false;
  private notifyTimer: number | null = null;
  private playerCache = new Map<string, Player>();
  private playerCacheAuctionId: string | null = null;
  private leadersCache: { auctionId: string; loadedAt: number; data: PublicLeader[] } | null = null;
  private remoteDemoState: PublicState | null = null;
  private remoteDemoLastSeen = 0;
  private remoteDemoSessionId = '';
  private remoteDemoSeq = 0;
  private lastDemoRequestAt = 0;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
    this.demoSandbox = new DemoAuctionSandbox(() => {
      this.broadcastDemoState();
      this.listeners.forEach((fn) => fn());
    });
    this.initDemoChannel();
    this.initLiveSyncChannel();
    this.client.auth.onAuthStateChange(() => {
      this.cachedViewer = { loaded: false, value: null };
      this.viewerPromise = null;
      this.authListeners.forEach((fn) => fn());
      this.listeners.forEach((fn) => fn());
      this.requestDemoState(true);
    });
  }

  private applyRemoteDemoState(incoming: PublicState | null | undefined) {
    if (this.demoSandbox.isRunning()) return;
    if (!incoming || !incoming.is_demo || !incoming.auction) return;
    const incomingSession = incoming.demo_session_id || '';
    const incomingSeq = incoming.demo_seq ?? 0;

    // Drop stale/out-of-order packets from the same demo session so the UI never jumps backward.
    if (incomingSession && incomingSession === this.remoteDemoSessionId && incomingSeq < this.remoteDemoSeq) {
      return;
    }
    this.remoteDemoSessionId = incomingSession;
    this.remoteDemoSeq = incomingSeq;
    this.remoteDemoState = incoming;
    this.remoteDemoLastSeen = Date.now();
    // Lock leader clock directly to admin's broadcast clock right on arrival.
    setServerNow(incoming.server_now);
    this.listeners.forEach((fn) => fn());
  }

  private clearRemoteDemoState() {
    if (!this.remoteDemoState) return;
    this.remoteDemoState = null;
    this.remoteDemoLastSeen = 0;
    this.remoteDemoSessionId = '';
    this.remoteDemoSeq = 0;
    this.listeners.forEach((fn) => fn());
  }

  private requestDemoState(force = false) {
    if (this.demoSandbox.isRunning()) return;
    const now = Date.now();
    if (!force && now - this.lastDemoRequestAt < 3500) return;
    this.lastDemoRequestAt = now;
    try {
      this.demoBc?.postMessage({ type: 'demo_request' });
    } catch { /* ignore */ }
    if (this.demoChannelReady && this.demoChannel) {
      void this.demoChannel.send({ type: 'broadcast', event: 'demo_request', payload: {} });
    }
  }

  private initDemoChannel() {
    // 1. Same-browser cross-tab BroadcastChannel for 0ms local tab sync
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel('vca-demo-bc');
        bc.onmessage = (event) => {
          const msg = event.data as { type?: string; payload?: PublicState } | null;
          if (!msg?.type) return;
          if (msg.type === 'demo_state') this.applyRemoteDemoState(msg.payload);
          if (msg.type === 'demo_stop') this.clearRemoteDemoState();
          if (msg.type === 'demo_request' && this.demoSandbox.isRunning()) this.broadcastDemoState();
        };
        this.demoBc = bc;
      } catch { /* ignore */ }
    }

    // 2. Cross-device Supabase Realtime Broadcast
    const channel = this.client.channel('vca-demo-sandbox', {
      config: { broadcast: { self: false, ack: false } },
    });

    channel
      .on('broadcast', { event: 'demo_state' }, ({ payload }) => {
        this.applyRemoteDemoState(payload as PublicState | null);
      })
      .on('broadcast', { event: 'demo_stop' }, () => {
        this.clearRemoteDemoState();
      })
      .on('broadcast', { event: 'demo_request' }, () => {
        if (this.demoSandbox.isRunning()) {
          this.broadcastDemoState();
        }
      })
      .subscribe((status) => {
        this.demoChannelReady = status === 'SUBSCRIBED';
        if (this.demoChannelReady) {
          if (this.demoSandbox.isRunning()) {
            this.broadcastDemoState();
          } else {
            this.requestDemoState(true);
          }
        }
      });

    this.demoChannel = channel;
  }

  private broadcastDemoState() {
    const state = this.demoSandbox.getBroadcastState();
    if (!state) return;
    try {
      this.demoBc?.postMessage({ type: 'demo_state', payload: state });
    } catch { /* ignore */ }
    if (this.demoChannelReady && this.demoChannel) {
      void this.demoChannel.send({
        type: 'broadcast',
        event: 'demo_state',
        payload: state,
      });
    }
  }

  private broadcastDemoStop() {
    try {
      this.demoBc?.postMessage({ type: 'demo_stop' });
    } catch { /* ignore */ }
    if (this.demoChannelReady && this.demoChannel) {
      void this.demoChannel.send({
        type: 'broadcast',
        event: 'demo_stop',
        payload: {},
      });
    }
  }

  isDemoRunning(): boolean {
    return this.demoSandbox.isRunning();
  }

  isDemoPaused(): boolean {
    return this.demoSandbox.isPaused();
  }

  async startDemoAuction(): Promise<void> {
    const viewer = await this.getViewer();
    if (viewer?.role !== 'admin') throw new Error('Admin access is required.');
    const { data: auction, error } = await this.client
      .from('auctions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !auction) throw new Error(error?.message || 'Auction settings not found.');
    this.remoteDemoState = null;
    this.remoteDemoSessionId = '';
    this.remoteDemoSeq = 0;
    this.demoSandbox.start(auction);
  }

  async pauseDemoAuction(): Promise<void> {
    const viewer = await this.getViewer();
    if (viewer?.role !== 'admin') throw new Error('Admin access is required.');
    this.demoSandbox.pause();
  }

  async resumeDemoAuction(): Promise<void> {
    const viewer = await this.getViewer();
    if (viewer?.role !== 'admin') throw new Error('Admin access is required.');
    this.demoSandbox.resume();
  }

  async stopDemoAuction(): Promise<void> {
    this.demoSandbox.stop();
    this.broadcastDemoStop();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    this.channelSeq += 1;
    const channel = this.client.channel(`vca-realtime-${this.channelSeq}`);
    const tables = ['auctions', 'teams', 'players', 'leaders', 'auction_players', 'lots', 'bids', 'activity_events'] as const;
    for (const table of tables) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        if (table === 'players') this.invalidateStaticCaches(true, false);
        else if (table === 'leaders') this.invalidateStaticCaches(false, true);
        this.scheduleNotify();
      });
    }
    channel.subscribe();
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
    if (this.demoSandbox.isRunning() || this.remoteDemoState !== null) return;
    try {
      let auctionId = this.knownLiveAuctionId;
      if (!auctionId) {
        const { data, error } = await this.client
          .from('auctions')
          .select('id, status')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error || !data || data.status !== 'live') return;
        auctionId = data.id;
        this.knownLiveAuctionId = auctionId;
      }
      await this.client.rpc('process_clock', { p_auction_id: auctionId });
    } catch {
      /* transient network errors are ignored; next tick retries */
    }
  }

  async getViewer(): Promise<Viewer | null> {
    if (this.cachedViewer.loaded) return this.cachedViewer.value;
    if (this.viewerPromise) return this.viewerPromise;

    const promise = (async (): Promise<Viewer | null> => {
      const { data: { user } } = await this.client.auth.getUser();
      if (!user) {
        this.cachedViewer = { loaded: true, value: null };
        return null;
      }
      // Only trust server-controlled app_metadata.role, never user-editable user_metadata.
      const role = user.app_metadata?.role === 'admin' ? 'admin' : 'leader';
      if (role === 'admin') {
        const adminViewer: Viewer = {
          id: user.id,
          email: user.email || '',
          display_name: (user.user_metadata?.display_name as string) || 'Auction Admin',
          role: 'admin',
          leader_id: null,
          team_id: null,
          team_name: null,
          status: 'active',
        };
        this.cachedViewer = { loaded: true, value: adminViewer };
        return adminViewer;
      }
      const { data: leader, error: leaderError } = await this.client
        .from('leaders')
        .select('id, display_name, team_id, status, teams(name)')
        .eq('user_id', user.id)
        .maybeSingle();
      if (leaderError) {
        // Don't poison cachedViewer on a transient read error.
        return null;
      }
      if (!leader) {
        this.cachedViewer = { loaded: true, value: null };
        return null;
      }
      const leaderViewer: Viewer = {
        id: user.id,
        email: user.email || '',
        display_name: leader.display_name,
        role: 'leader',
        leader_id: leader.id,
        team_id: leader.team_id,
        team_name: (leader.teams as { name?: string } | null)?.name || null,
        status: leader.status,
      };
      this.cachedViewer = { loaded: true, value: leaderViewer };
      return leaderViewer;
    })().finally(() => {
      if (this.viewerPromise === promise) this.viewerPromise = null;
    });

    this.viewerPromise = promise;
    return promise;
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await this.client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message);
    this.cachedViewer = { loaded: false, value: null };
    this.viewerPromise = null;
    this.invalidateStaticCaches(true, true);
  }

  async signOut(): Promise<void> {
    if (this.demoSandbox.isRunning()) {
      this.demoSandbox.stop();
      this.broadcastDemoStop();
    }
    this.remoteDemoState = null;
    this.remoteDemoLastSeen = 0;
    this.cachedViewer = { loaded: false, value: null };
    this.viewerPromise = null;
    this.invalidateStaticCaches(true, true);
    await this.client.auth.signOut();
  }

  async changeAdminPassword(currentPassword: string, newPassword: string): Promise<void> {
    if (!currentPassword) throw new Error('Enter your current password.');
    if (newPassword.length < 8) throw new Error('New password must be at least 8 characters.');
    const { data: { user }, error: userError } = await this.client.auth.getUser();
    if (userError || !user?.email) throw new Error('Not authenticated.');
    const { error: verifyError } = await this.client.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (verifyError) throw new Error('Current password is incorrect.');
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    await this.client.auth.signOut({ scope: 'others' });
  }

  async getPublicState(auctionId?: string): Promise<PublicState> {
    if (this.demoSandbox.isRunning()) {
      const viewer = await this.getViewer();
      if (viewer?.role === 'admin') {
        const sandboxState = this.demoSandbox.getPublicState(viewer, 'supabase');
        if (sandboxState) return sandboxState;
      }
    }
    if (this.remoteDemoState) {
      // Expire stale broadcast state if admin stopped/disconnected without sending demo_stop.
      if (Date.now() - this.remoteDemoLastSeen > 15_000) {
        this.clearRemoteDemoState();
      } else {
        const viewer = await this.getViewer();
        if (viewer?.role === 'leader' && viewer.status === 'active') {
          return {
            ...this.remoteDemoState,
            viewer,
            is_demo: true,
          };
        }
      }
    } else {
      // Ask any running admin sandbox to sync its latest snapshot (throttled every ~3.5s).
      const viewer = await this.getViewer();
      if (viewer?.role === 'leader' && viewer.status === 'active') {
        this.requestDemoState(false);
      }
    }
    const auctionQuery = auctionId
      ? this.client.from('auctions').select('*').eq('id', auctionId).maybeSingle()
      : this.client.from('auctions').select('*').order('created_at', { ascending: false }).limit(1).maybeSingle();
    const { data: auction, error } = await auctionQuery;
    if (error) throw new Error(error.message);
    if (!auction) {
      this.knownLiveAuctionId = null;
      return {
        auction: null, teams: [], pool: [], activeLot: null, activeLotBids: [],
        recentLots: [], activity: [], viewer: await this.getViewer(),
        server_now: new Date().toISOString(), mode: 'supabase',
      };
    }
    this.knownLiveAuctionId = auction.status === 'live' ? auction.id : null;

    const usePlayerCache = this.playerCacheAuctionId === auction.id && this.playerCache.size > 0;
    const useLeadersCache = Boolean(
      this.leadersCache
      && this.leadersCache.auctionId === auction.id
      && Date.now() - this.leadersCache.loadedAt < 30_000,
    );

    const [serverTimeRes, teamsRes, poolRes, leadersRes, lotsRes, actRes, viewer] = await Promise.all([
      this.client.rpc('get_server_time'),
      this.client.from('teams').select('*').eq('auction_id', auction.id).order('sort_order'),
      usePlayerCache
        ? this.client
          .from('auction_players')
          .select('id, auction_id, player_id, base_price, lot_order, pool_status, team_id, sale_price, created_at, updated_at')
          .eq('auction_id', auction.id)
          .order('lot_order')
        : this.client
          .from('auction_players')
          .select(`*, player:players(${PUBLIC_PLAYER_COLS})`)
          .eq('auction_id', auction.id)
          .order('lot_order'),
      useLeadersCache
        ? Promise.resolve({ data: this.leadersCache!.data })
        : this.client
          .from('leaders')
          .select('id, display_name, college, photo_url, ign, role, secondary_role, rank, peak_rank, main_agents, kd, tracker_url, bio, team_id, status')
          .eq('status', 'active')
          .not('team_id', 'is', null),
      this.client.from('lots').select('*').eq('auction_id', auction.id).order('lot_number', { ascending: false }).limit(12),
      this.client.from('activity_events').select('*').eq('auction_id', auction.id).order('created_at', { ascending: false }).limit(30),
      this.getViewer(),
    ]);
    const serverNowIso = typeof serverTimeRes.data === 'string' && Number.isFinite(new Date(serverTimeRes.data).getTime())
      ? new Date(serverTimeRes.data).toISOString()
      : new Date().toISOString();

    if (!useLeadersCache && Array.isArray(leadersRes.data)) {
      this.leadersCache = {
        auctionId: auction.id,
        loadedAt: Date.now(),
        data: leadersRes.data as PublicLeader[],
      };
    }

    const rawPool = (poolRes.data || []) as (AuctionPlayerView | (Omit<AuctionPlayerView, 'player'> & { player?: Player }))[];
    if (!usePlayerCache) {
      this.playerCache.clear();
      for (const entry of rawPool) {
        if (entry.player) {
          this.playerCache.set(entry.player_id, entry.player);
        }
      }
      if (this.playerCache.size > 0) {
        this.playerCacheAuctionId = auction.id;
      }
    } else {
      const missingIds = rawPool
        .map((e) => e.player_id)
        .filter((pid) => !this.playerCache.has(pid));
      if (missingIds.length > 0) {
        const { data: missingPlayers } = await this.client
          .from('players')
          .select(PUBLIC_PLAYER_COLS)
          .in('id', missingIds);
        for (const p of (missingPlayers || []) as unknown as Player[]) {
          this.playerCache.set(p.id, p);
        }
      }
    }

    const recentLots = lotsRes.data || [];
    const latest = recentLots[0] || null;
    const activeLot = auction.status === 'live' && latest && latest.status !== 'cancelled' ? latest : null;
    const activeLotBids = activeLot
      ? (await this.client.from('bids').select('*').eq('lot_id', activeLot.id).order('created_at', { ascending: false })).data || []
      : [];

    const pool: AuctionPlayerView[] = rawPool
      .map((entry) => {
        const resolvedPlayer = entry.player ?? this.playerCache.get(entry.player_id);
        if (!resolvedPlayer) return null;
        return {
          ...entry,
          player: {
            ...resolvedPlayer,
            kd: resolvedPlayer.kd ?? (resolvedPlayer as { stats?: { kd?: number | null } }).stats?.kd ?? null,
          },
        } as AuctionPlayerView;
      })
      .filter((entry): entry is AuctionPlayerView => entry !== null);

    return {
      auction,
      teams: teamsRes.data || [],
      pool,
      leaders: (leadersRes.data || []) as PublicLeader[],
      activeLot,
      activeLotBids,
      recentLots,
      activity: actRes.data || [],
      viewer,
      server_now: serverNowIso,
      mode: 'supabase',
    };
  }

  async getAdminState(auctionId?: string): Promise<AdminState> {
    const { data: auctionsData, error: auctionsError } = await this.client
      .from('auctions')
      .select('*')
      .order('created_at', { ascending: false });
    if (auctionsError) throw new Error(auctionsError.message);
    const auctions = auctionsData || [];
    const auction = auctionId
      ? auctions.find((a) => a.id === auctionId) || auctions[0] || null
      : auctions[0] || null;
    if (!auction) {
      return {
        auctions: [], auction: null, teams: [], pool: [], lots: [], bids: [],
        transactions: [], activity: [], leaders: [], audit: [], viewer: await this.getViewer(),
        server_now: new Date().toISOString(), mode: 'supabase',
      };
    }
    this.knownLiveAuctionId = auction.status === 'live' ? auction.id : null;
    const id = auction.id;
    const [serverTimeRes, teamsRes, poolRes, lotsRes, bidsRes, txRes, actRes, leadersRes, contactsRes, auditRes, viewer] = await Promise.all([
      this.client.rpc('get_server_time'),
      this.client.from('teams').select('*').eq('auction_id', id).order('sort_order'),
      this.client.from('auction_players').select(`*, player:players(${PUBLIC_PLAYER_COLS})`).eq('auction_id', id).order('lot_order'),
      this.client.from('lots').select('*').eq('auction_id', id).order('lot_number', { ascending: false }).limit(200),
      this.client.from('bids').select('*').eq('auction_id', id).order('created_at', { ascending: false }).limit(400),
      this.client.from('transactions').select('*').eq('auction_id', id).order('created_at', { ascending: false }).limit(300),
      this.client.from('activity_events').select('*').eq('auction_id', id).order('created_at', { ascending: false }).limit(120),
      this.client.rpc('admin_list_leaders'),
      this.client.rpc('admin_list_player_contacts'),
      this.client.from('audit_logs').select('*').eq('auction_id', id).order('created_at', { ascending: false }).limit(150),
      this.getViewer(),
    ]);
    if (leadersRes.error) throw new Error(leadersRes.error.message);
    const contactMap = new Map<string, { contact_email: string; contact_phone: string }>();
    if (Array.isArray(contactsRes.data)) {
      for (const c of contactsRes.data as { id: string; contact_email?: string; contact_phone?: string }[]) {
        contactMap.set(c.id, { contact_email: c.contact_email || '', contact_phone: c.contact_phone || '' });
      }
    }
    const serverNowIso = typeof serverTimeRes.data === 'string' && Number.isFinite(new Date(serverTimeRes.data).getTime())
      ? new Date(serverTimeRes.data).toISOString()
      : new Date().toISOString();
    const leaders: LeaderView[] = Array.isArray(leadersRes.data) ? (leadersRes.data as LeaderView[]) : [];
    return {
      auctions,
      auction,
      teams: teamsRes.data || [],
      pool: ((poolRes.data || []) as AuctionPlayerView[]).map((entry) => {
        const contact = contactMap.get(entry.player.id);
        return {
          ...entry,
          player: {
            ...entry.player,
            contact_email: contact?.contact_email ?? entry.player.contact_email ?? '',
            contact_phone: contact?.contact_phone ?? entry.player.contact_phone ?? '',
            kd: entry.player.kd ?? (entry.player as { stats?: { kd?: number | null } }).stats?.kd ?? null,
          },
        };
      }),
      lots: lotsRes.data || [],
      bids: bidsRes.data || [],
      transactions: txRes.data || [],
      activity: actRes.data || [],
      leaders,
      audit: auditRes.data || [],
      viewer,
      server_now: serverNowIso,
      mode: 'supabase',
    };
  }

  private scheduleNotify() {
    if (this.demoSandbox.isRunning() || this.remoteDemoState !== null) return;
    if (this.notifyTimer !== null) return;
    this.notifyTimer = window.setTimeout(() => {
      this.notifyTimer = null;
      this.listeners.forEach((fn) => fn());
    }, 25);
  }

  private initLiveSyncChannel() {
    const channel = this.client.channel('vca-live-sync', {
      config: { broadcast: { self: false, ack: false } },
    });
    channel
      .on('broadcast', { event: 'sync' }, () => {
        this.invalidateStaticCaches(true, true);
        this.scheduleNotify();
      })
      .subscribe((status) => {
        this.liveSyncReady = status === 'SUBSCRIBED';
      });
    this.liveSyncChannel = channel;
  }

  private broadcastLiveSync() {
    if (this.liveSyncReady && this.liveSyncChannel) {
      void this.liveSyncChannel.send({
        type: 'broadcast',
        event: 'sync',
        payload: { ts: Date.now() },
      });
    }
  }

  private notifySync() {
    this.broadcastLiveSync();
    this.scheduleNotify();
  }

  private invalidateStaticCaches(clearPlayers = true, clearLeaders = true) {
    if (clearPlayers) {
      this.playerCache.clear();
      this.playerCacheAuctionId = null;
    }
    if (clearLeaders) {
      this.leadersCache = null;
    }
  }

  private async rpc<T = void>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client.rpc(fn, args);
    if (error) throw new Error(error.message);
    if (fn !== 'get_server_time' && fn !== 'process_clock' && fn !== 'admin_list_player_contacts') {
      this.notifySync();
    }
    return data as T;
  }

  async placeBid(lotId: string, amount: number) {
    if (this.remoteDemoState) throw new Error('Bidding is disabled during the demo auction.');
    await this.rpc('place_bid', { p_lot_id: lotId, p_amount: amount });
  }
  async adminPlaceBid(lotId: string, teamId: string, amount: number, reason: string) { await this.rpc('admin_place_bid', { p_lot_id: lotId, p_team_id: teamId, p_amount: amount, p_reason: reason }); }
  async adminVoidBid(bidId: string, reason: string) { await this.rpc('admin_void_bid', { p_bid_id: bidId, p_reason: reason }); }
  async adminPauseLot(lotId: string, reason = '') { await this.rpc('admin_pause_lot', { p_lot_id: lotId, p_reason: reason }); }
  async adminSkipScouting(lotId: string) { await this.rpc('admin_skip_scouting', { p_lot_id: lotId }); }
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
    const { data: prev } = await this.client
      .from('auctions')
      .select('budget_total')
      .eq('id', input.id)
      .maybeSingle();
    const { error } = await this.client.from('auctions').upsert(input);
    if (error) throw new Error(error.message);
    if (prev && Number(prev.budget_total) !== Number(input.budget_total)) {
      const { data: teams } = await this.client
        .from('teams')
        .select('*')
        .eq('auction_id', input.id)
        .eq('budget_total', prev.budget_total);
      if (teams && teams.length > 0) {
        await Promise.all(
          teams.map((team) => this.saveTeam({
            id: team.id,
            name: team.name,
            short_name: team.short_name,
            primary_color: team.primary_color,
            secondary_color: team.secondary_color,
            logo_url: team.logo_url,
            budget_total: input.budget_total,
            min_squad_size: team.min_squad_size,
            max_squad_size: team.max_squad_size,
            sort_order: team.sort_order,
            is_active: team.is_active,
          })),
        );
      }
    }
    this.notifySync();
  }
  async saveTeam(input: TeamInput) {
    const cleanLogo = validateImageUrl(input.logo_url, 'Team logo URL');
    await this.rpc('admin_save_team', { p_input: { ...input, logo_url: cleanLogo } });
  }
  async deleteTeam(teamId: string) {
    await this.rpc('admin_delete_team', { p_team_id: teamId });
  }
  async clearTeamSquad(teamId: string) {
    await this.rpc('admin_clear_team_squad', { p_team_id: teamId });
  }
  async savePlayer(input: PlayerInput) {
    const { base_price, lot_order, auction_player_id, kd, ...playerFields } = input;
    const cleanKd = kd != null && Number.isFinite(Number(kd)) ? Number(kd) : null;
    if (playerFields.tracker_url && playerFields.tracker_url.trim()) {
      const clean = normalizeTrackerUrl(playerFields.tracker_url);
      if (!clean) throw new Error('Tracker link must be a valid HTTPS tracker.gg URL.');
      playerFields.tracker_url = clean;
    } else {
      playerFields.tracker_url = null;
    }
    playerFields.photo_url = validateImageUrl(playerFields.photo_url, 'Player photo URL');
    const payload = { ...playerFields, stats: { kd: cleanKd } };
    const playerId = await this.rpc<string>('admin_save_player', { p_input: payload });
    this.invalidateStaticCaches(true, false);
    if (auction_player_id) {
      const patch: { base_price?: number; lot_order?: number } = {};
      if (base_price != null) patch.base_price = base_price;
      if (lot_order != null) patch.lot_order = lot_order;
      if (Object.keys(patch).length > 0) {
        await this.updatePoolEntry(auction_player_id, patch);
      }
    } else if (!input.id && playerId) {
      await this.addPlayerToAuction(playerId, base_price ?? 50);
    }
  }
  async deletePlayer(playerId: string) {
    await this.rpc('admin_delete_player', { p_player_id: playerId });
    this.invalidateStaticCaches(true, false);
  }
  async clearAllPlayers() {
    await this.rpc('admin_clear_all_players', {});
    this.invalidateStaticCaches(true, false);
  }
  private async getLatestAuctionMeta(): Promise<{ id: string; rank_base_prices?: Record<string, number>; nextOrder: number }> {
    const { data: auction, error } = await this.client
      .from('auctions')
      .select('id, rank_base_prices')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!auction) throw new Error('No active auction.');
    const { data: lastRow, error: orderError } = await this.client
      .from('auction_players')
      .select('lot_order')
      .eq('auction_id', auction.id)
      .order('lot_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (orderError) throw new Error(orderError.message);
    return {
      id: auction.id,
      rank_base_prices: auction.rank_base_prices as Record<string, number> | undefined,
      nextOrder: (lastRow?.lot_order ?? 0) + 1,
    };
  }

  async addPlayerToAuction(playerId: string, basePrice = 50) {
    const meta = await this.getLatestAuctionMeta();
    const { error } = await this.client.from('auction_players').insert({
      auction_id: meta.id, player_id: playerId, base_price: basePrice,
      lot_order: meta.nextOrder, pool_status: 'pending',
    });
    if (error) throw new Error(error.message);
    this.invalidateStaticCaches(true, false);
    this.notifySync();
  }
  async removePlayerFromAuction(auctionPlayerId: string) {
    await this.rpc('admin_remove_player_from_auction', { p_auction_player_id: auctionPlayerId });
  }
  async updatePoolEntry(auctionPlayerId: string, patch: { base_price?: number; lot_order?: number; pool_status?: PoolStatus }) {
    if (patch.pool_status !== undefined) {
      if (patch.pool_status === 'withdrawn') {
        await this.rpc('admin_set_pool_withdrawn', { p_auction_player_id: auctionPlayerId, p_withdrawn: true });
      } else if (patch.pool_status === 'pending') {
        await this.rpc('admin_set_pool_withdrawn', { p_auction_player_id: auctionPlayerId, p_withdrawn: false });
      } else {
        throw new Error('pool_status cannot be updated directly; use auction state RPCs.');
      }
    }
    if (patch.base_price !== undefined || patch.lot_order !== undefined) {
      await this.rpc('admin_update_pool_entry', {
        p_auction_player_id: auctionPlayerId,
        p_base_price: patch.base_price ?? null,
        p_lot_order: patch.lot_order ?? null,
      });
    }
  }
  async randomizeQueue() { await this.rpc('randomize_queue', {}); }
  async importPlayers(rows: ImportPlayerRow[]): Promise<number> {
    if (rows.length === 0) return 0;
    const meta = await this.getLatestAuctionMeta();
    const playerRows = rows.map((row) => {
      const roleKey = (row.role || '').trim().toLowerCase();
      const role = ROLE_ORDER.includes(roleKey as PlayerInput['role']) ? (roleKey as PlayerInput['role']) : 'flex';
      const secKey = (row.secondary_role || '').trim().toLowerCase();
      const secondary_role = ROLE_ORDER.includes(secKey as PlayerInput['role']) ? (secKey as PlayerInput['role']) : null;
      return {
        full_name: (row.full_name || row.ign || '').trim(),
        ign: (row.ign || row.full_name || '').trim(),
        college: (row.college || '').trim(),
        role,
        secondary_role,
        rank: (row.rank || '').trim() || 'Unranked',
        peak_rank: (row.peak_rank || '').trim(),
        main_agents: row.main_agents ? row.main_agents.split(/[;,/|]/).map((s) => s.trim()).filter(Boolean) : [],
        tracker_url: normalizeTrackerUrl(row.tracker_url),
        stats: { kd: row.kd != null && Number.isFinite(Number(row.kd)) ? Number(row.kd) : null },
        photo_url: validateImageUrl(row.photo_url, `Photo URL for ${row.ign || row.full_name || 'player'}`),
        bio: (row.bio || '').trim(),
        contact_email: (row.contact_email || '').trim(),
        contact_phone: (row.contact_phone || '').trim(),
        is_active: true,
      };
    });
    const { data: inserted, error: insertError } = await this.client
      .from('players')
      .insert(playerRows)
      .select('id');
    if (insertError) throw new Error(insertError.message);
    const poolRows = (inserted || []).map((p, idx) => {
      const row = rows[idx];
      const rank = (row.rank || '').trim() || 'Unranked';
      const explicitBase = row.base_price != null && Number.isFinite(Number(row.base_price)) && Number(row.base_price) >= 0
        ? Number(row.base_price)
        : null;
      return {
        auction_id: meta.id,
        player_id: p.id,
        base_price: explicitBase ?? basePriceForRank(rank, meta.rank_base_prices),
        lot_order: meta.nextOrder + idx,
        pool_status: 'pending' as const,
      };
    });
    if (poolRows.length > 0) {
      const { error: poolError } = await this.client.from('auction_players').insert(poolRows);
      if (poolError) throw new Error(poolError.message);
    }
    this.invalidateStaticCaches(true, false);
    this.notifySync();
    return poolRows.length;
  }
  async applyRankBasePrices(): Promise<number> {
    const admin = await this.getAdminState();
    const rankPrices = admin.auction?.rank_base_prices;
    const updates = admin.pool
      .filter((entry) => entry.pool_status !== 'active' && entry.pool_status !== 'sold')
      .map((entry) => ({
        id: entry.id,
        currentPrice: entry.base_price,
        nextPrice: basePriceForRank(entry.player.rank, rankPrices),
      }))
      .filter((item) => item.currentPrice !== item.nextPrice);
    await Promise.all(updates.map((u) => this.updatePoolEntry(u.id, { base_price: u.nextPrice })));
    return updates.length;
  }
  async saveLeader(input: LeaderInput) {
    const email = input.email.trim().toLowerCase();
    if (!email || !email.includes('@')) throw new Error('A valid email is required.');
    if (!input.display_name.trim()) throw new Error('Leader name is required.');
    const password = input.password && input.password.trim() ? input.password : undefined;
    if (!input.id && !password) throw new Error(`Set a temporary password of at least ${MIN_LEADER_PASSWORD_LEN} characters.`);
    if (password && password.length < MIN_LEADER_PASSWORD_LEN) {
      throw new Error(`Password must be at least ${MIN_LEADER_PASSWORD_LEN} characters.`);
    }
    const cleanPhoto = input.photo_url !== undefined
      ? validateImageUrl(input.photo_url, 'Leader photo URL')
      : undefined;

    const { data, error } = await this.client.functions.invoke('admin-manage-leader', {
      body: { leader_id: input.id ?? null, email, password },
    });
    if (error) {
      let message = error.message || 'Could not sync the leader login.';
      try {
        const payload = await (error as { context?: Response }).context?.json?.();
        if (payload?.error) message = payload.error;
      } catch { /* keep default message */ }
      throw new Error(message);
    }
    if (data && typeof data === 'object' && 'error' in data && data.error) {
      throw new Error(String((data as { error: unknown }).error));
    }
    const linkedUserId = data && typeof data === 'object' && 'user_id' in data && typeof (data as { user_id?: unknown }).user_id === 'string'
      ? (data as { user_id: string }).user_id
      : undefined;

    if (input.id) {
      const patch: Record<string, unknown> = {
        email,
        display_name: input.display_name.trim(),
        phone: input.phone.trim(),
        college: input.college.trim(),
        ign: input.ign?.trim() || null,
        role: input.role || null,
        secondary_role: input.secondary_role || null,
        rank: (input.rank || '').trim(),
        peak_rank: (input.peak_rank || '').trim(),
        main_agents: input.main_agents ? input.main_agents.map((a) => a.trim()).filter(Boolean) : [],
        kd: input.kd != null && Number.isFinite(Number(input.kd)) ? Number(input.kd) : null,
        tracker_url: normalizeTrackerUrl(input.tracker_url),
        bio: (input.bio || '').trim(),
        status: input.status,
        team_id: input.team_id,
      };
      if (cleanPhoto !== undefined) patch.photo_url = cleanPhoto;
      if (linkedUserId) patch.user_id = linkedUserId;
      const { error: updateError } = await this.client.from('leaders').update(patch).eq('id', input.id);
      if (updateError) throw new Error(updateError.message);
    } else {
      const { error: insertError } = await this.client.from('leaders').insert({
        email,
        display_name: input.display_name.trim(),
        phone: input.phone.trim(),
        college: input.college.trim(),
        photo_url: cleanPhoto ?? null,
        ign: input.ign?.trim() || null,
        role: input.role || null,
        secondary_role: input.secondary_role || null,
        rank: (input.rank || '').trim(),
        peak_rank: (input.peak_rank || '').trim(),
        main_agents: input.main_agents ? input.main_agents.map((a) => a.trim()).filter(Boolean) : [],
        kd: input.kd != null && Number.isFinite(Number(input.kd)) ? Number(input.kd) : null,
        tracker_url: normalizeTrackerUrl(input.tracker_url),
        bio: (input.bio || '').trim(),
        status: input.status,
        team_id: input.team_id,
        ...(linkedUserId ? { user_id: linkedUserId } : {}),
      });
      if (insertError) throw new Error(insertError.message);
    }
    this.invalidateStaticCaches(false, true);
    this.notifySync();
  }
  async importLeaders(
    rows: ImportLeaderRow[],
    onGeneratedPassword?: (entry: { email: string; display_name: string; password: string }) => void,
  ): Promise<number> {
    const pub = await this.getPublicState();
    const admin = await this.getAdminState();
    const existingEmails = new Set(admin.leaders.map((l) => l.email.toLowerCase()));
    let count = 0;
    for (const row of rows) {
      const email = row.email?.trim().toLowerCase();
      if (!email || !email.includes('@')) continue;
      const displayName = row.display_name?.trim() || email.split('@')[0];
      const teamKey = row.team?.trim().toLowerCase();
      const matchedTeam = teamKey
        ? pub.teams.find((t) =>
            t.id.toLowerCase() === teamKey
            || t.short_name.toLowerCase() === teamKey
            || t.name.toLowerCase() === teamKey)
        : undefined;
      const explicitPassword = row.password && row.password.trim() ? row.password : undefined;
      let password = explicitPassword;
      if (!password && !existingEmails.has(email)) {
        password = generateSecurePassword(16);
        onGeneratedPassword?.({ email, display_name: displayName, password });
      }
      const roleKey = (row.role || '').trim().toLowerCase();
      const role = ROLE_ORDER.includes(roleKey as PlayerInput['role']) ? (roleKey as PlayerInput['role']) : null;
      const secKey = (row.secondary_role || '').trim().toLowerCase();
      const secondary_role = ROLE_ORDER.includes(secKey as PlayerInput['role']) ? (secKey as PlayerInput['role']) : null;
      await this.saveLeader({
        email,
        display_name: displayName,
        phone: row.phone?.trim() || '',
        college: row.college?.trim() || '',
        photo_url: validateImageUrl(row.photo_url, `Photo URL for ${displayName}`),
        ign: row.ign?.trim() || null,
        role,
        secondary_role,
        rank: (row.rank || '').trim(),
        peak_rank: (row.peak_rank || '').trim(),
        main_agents: row.main_agents ? row.main_agents.split(/[;,/|]/).map((s) => s.trim()).filter(Boolean) : [],
        kd: row.kd != null && Number.isFinite(Number(row.kd)) ? Number(row.kd) : null,
        tracker_url: row.tracker_url?.trim() || null,
        bio: (row.bio || '').trim(),
        status: row.status || 'active',
        team_id: matchedTeam?.id || null,
        password,
      });
      existingEmails.add(email);
      count += 1;
    }
    return count;
  }
  async deleteLeader(leaderId: string) {
    const { count, error: bidError } = await this.client
      .from('bids')
      .select('id', { count: 'exact', head: true })
      .eq('leader_id', leaderId);
    if (bidError) throw new Error(bidError.message);
    if ((count || 0) > 0) throw new Error('This leader has bid history. Suspend the account instead.');
    const { error } = await this.client.from('leaders').delete().eq('id', leaderId);
    if (error) throw new Error(error.message);
    this.invalidateStaticCaches(false, true);
    this.notifySync();
  }
  async clearAllLeaders() {
    const { error } = await this.client.from('leaders').delete().not('id', 'is', null);
    if (error) throw new Error(error.message);
    this.invalidateStaticCaches(false, true);
    this.notifySync();
  }
  async adminAdjustBudget(teamId: string, delta: number, reason: string) { await this.rpc('admin_adjust_budget', { p_team_id: teamId, p_delta: delta, p_reason: reason }); }
  async adminReverseTransaction(transactionId: string, reason: string) { await this.rpc('admin_reverse_transaction', { p_transaction_id: transactionId, p_reason: reason }); }
  async adminAssignPlayer(auctionPlayerId: string, teamId: string, price: number, reason: string) { await this.rpc('admin_assign_player', { p_auction_player_id: auctionPlayerId, p_team_id: teamId, p_price: price, p_reason: reason }); }
  async adminReauctionUnsold(auctionPlayerId: string) { await this.rpc('admin_reauction_unsold', { p_auction_player_id: auctionPlayerId }); }
}
