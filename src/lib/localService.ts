import type {
  ActivityEvent, AdminState, Auction, AuctionPlayer, AuctionPlayerView, AuctionStatus, Bid,
  ImportLeaderRow, ImportPlayerRow, Leader, LeaderInput, LeaderView, Lot, Player, PlayerInput, PlayerRole, PoolStatus, PublicState,
  Team, TeamInput, Transaction, TransactionType, Viewer,
} from '../types';
import { ROLE_LABELS, ROLE_ORDER, SCOUTING_SECONDS, basePriceForRank } from '../types';
import { normalizeTrackerUrl } from './tracker';
import {
  bidConstraintError, computeExtendedEndsAt, effectiveMaxSquad, nextMinBid, squadPlayers, teamRequirementIssues, tierIncrement,
} from './format';
import { createSeedDatabase, DEMO_AUCTION_COPY, DEMO_COLLEGE, DEMO_SEED_VERSION, type LocalDatabase } from './seed';
import type { AppService } from './service';

const STORAGE_KEY = 'vca:db:v2';
const SESSION_KEY = 'vca:session:v2';
const nowMs = () => Date.now();
const iso = (ms = nowMs()) => new Date(ms).toISOString();
const uid = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const money = (n: number) => Math.round(n * 100) / 100;

/** Pure-JS salted key-stretching hash so it works in both secure (HTTPS/localhost) and LAN HTTP contexts. */
function hashPassword(password: string, salt: string): string {
  const input = `${salt}:${password}:vca-auth-v2`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let round = 0; round < 1000; round += 1) {
    const str = round === 0 ? input : `${h1.toString(16)}:${h2.toString(16)}:${input}`;
    for (let i = 0; i < str.length; i += 1) {
      const c = str.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= c + ((round + i) & 0xff);
      h2 = Math.imul(h2, 0x85ebca6b);
    }
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function makeSalt(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 12) : Math.random().toString(36).slice(2, 14);
}

function migrateCredentials(db: LocalDatabase): boolean {
  let changed = false;
  for (const cred of Object.values(db.credentials)) {
    if (cred.password && !cred.password_hash) {
      const salt = makeSalt();
      cred.salt = salt;
      cred.password_hash = hashPassword(cred.password, salt);
      delete cred.password;
      changed = true;
    }
  }
  if (!db.sessions) {
    db.sessions = {};
    changed = true;
  }
  return changed;
}

const LEGACY_DEMO_COLLEGES = new Set([
  'IIT Delhi', 'BITS Pilani', 'VIT Vellore', 'NIT Trichy', 'SRM KTR', 'IIT Bombay', 'Manipal MIT',
  'DTU Delhi', 'IIIT Hyderabad', 'COEP Pune', 'NIT Surathkal', 'Thapar Patiala', 'Jadavpur University',
  'Ashoka University', 'RVCE Bengaluru', 'IIEST Shibpur', 'LPU Punjab', 'VNIT Nagpur', 'Jamia Millia',
  'IIT Kharagpur', 'NIT Calicut', 'IIT Roorkee', 'NIT Rourkela', 'IIIT Delhi', 'MIT WPU', 'MNIT Jaipur',
  'PEC Chandigarh', 'VJTI Mumbai', 'NSUT Delhi', 'PSG Tech', 'IIIT Bangalore', 'Christ University',
  'BITS Goa', 'DAIICT Gandhinagar', 'IIT Kanpur', 'Symbiosis Pune', 'Aligarh Muslim University',
  'IIT Guwahati', 'IIIT Allahabad', 'Chandigarh University', 'NIT Warangal', 'AMU Aligarh', 'IIT BHU',
  'SRM Chennai', 'NMIMS Mumbai', 'IIIT Gwalior', 'NIT Kurukshetra', 'IIT Madras', 'IIIT Pune',
  'Graphic Era Dehradun', 'IIT Mandi',
]);

function migrateLegacyDemoData(db: LocalDatabase): boolean {
  if (db.auction.id !== 'auction-demo' || (db.seed_version ?? 1) >= DEMO_SEED_VERSION) return false;
  const auction = db.auction;
  if (auction.name === 'Valorant Auction League') auction.name = DEMO_AUCTION_COPY.name;
  if (auction.subtitle === 'Season 2026 · National Collegiate Draft') auction.subtitle = DEMO_AUCTION_COPY.subtitle;
  if (auction.description === 'Sixty college VALORANT players are up for grabs. Eight university teams want them. It all happens at one table.') {
    auction.description = DEMO_AUCTION_COPY.description;
  }
  if (auction.hero_line_one === 'Sixty players.') auction.hero_line_one = DEMO_AUCTION_COPY.hero_line_one;
  if (auction.hero_line_two === 'Eight teams.') auction.hero_line_two = DEMO_AUCTION_COPY.hero_line_two;
  if (auction.venue === 'National Esports Arena · Bengaluru') auction.venue = DEMO_AUCTION_COPY.venue;
  for (const player of db.players) {
    if (LEGACY_DEMO_COLLEGES.has(player.college)) {
      const oldCollege = player.college;
      player.college = DEMO_COLLEGE;
      if (player.bio) player.bio = player.bio.replace(oldCollege, DEMO_COLLEGE);
    }
  }
  for (const leader of db.leaders) {
    if (LEGACY_DEMO_COLLEGES.has(leader.college)) leader.college = DEMO_COLLEGE;
  }
  db.seed_version = DEMO_SEED_VERSION;
  auction.updated_at = iso();
  return true;
}

function migrateAuctionDefaults(db: LocalDatabase): boolean {
  let changed = false;
  if (!db.auction.hero_line_one) { db.auction.hero_line_one = DEMO_AUCTION_COPY.hero_line_one; changed = true; }
  if (!db.auction.hero_line_two) { db.auction.hero_line_two = DEMO_AUCTION_COPY.hero_line_two; changed = true; }
  if (!db.auction.hero_line_three) { db.auction.hero_line_three = DEMO_AUCTION_COPY.hero_line_three; changed = true; }
  if (typeof db.auction.registration_url !== 'string') { db.auction.registration_url = ''; changed = true; }
  return changed;
}

function verifyPassword(password: string, cred: LocalDatabase['credentials'][string]): boolean {
  if (cred.password_hash && cred.salt) {
    return hashPassword(password, cred.salt) === cred.password_hash;
  }
  return Boolean(cred.password && cred.password === password);
}

export class LocalService implements AppService {
  mode = 'local' as const;
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<() => void>();
  private authListeners = new Set<() => void>();
  private failedLogins = new Map<string, { count: number; lockedUntil: number }>();
  private cachedDb: LocalDatabase | null = null;
  private cachedRaw: string | null = null;
  private demoDb: LocalDatabase | null = null;
  private demoPaused = false;
  private demoTimer: number | null = null;

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('vca-sync');
      this.channel.onmessage = () => {
        this.invalidateDb();
        this.emit(false);
      };
    }
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY) {
        this.invalidateDb();
        this.emit(false);
      }
      if (event.key === SESSION_KEY) this.emitAuth();
    });
  }

  private invalidateDb() {
    this.cachedDb = null;
    this.cachedRaw = null;
  }

  private loadDb(): LocalDatabase {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && raw === this.cachedRaw && this.cachedDb) return this.cachedDb;
      if (raw) {
        const parsed = JSON.parse(raw) as LocalDatabase;
        if (parsed?.auction && parsed.players) {
          const credentialsChanged = migrateCredentials(parsed);
          const auctionChanged = migrateAuctionDefaults(parsed);
          const demoChanged = migrateLegacyDemoData(parsed);
          let nextRaw = raw;
          if (credentialsChanged || auctionChanged || demoChanged) {
            nextRaw = JSON.stringify(parsed);
            localStorage.setItem(STORAGE_KEY, nextRaw);
          }
          this.cachedDb = parsed;
          this.cachedRaw = nextRaw;
          return parsed;
        }
      }
    } catch { /* fall through to a new demo */ }
    const db = createSeedDatabase();
    migrateCredentials(db);
    const raw = JSON.stringify(db);
    localStorage.setItem(STORAGE_KEY, raw);
    this.cachedDb = db;
    this.cachedRaw = raw;
    return db;
  }

  private saveDb(db: LocalDatabase) {
    migrateCredentials(db);
    const raw = JSON.stringify(db);
    localStorage.setItem(STORAGE_KEY, raw);
    this.cachedDb = db;
    this.cachedRaw = raw;
  }

  private emit(broadcast = true) {
    if (broadcast) this.channel?.postMessage({ type: 'changed' });
    this.listeners.forEach((fn) => fn());
  }
  private emitAuth() { this.authListeners.forEach((fn) => fn()); }
  subscribe(listener: () => void) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  onAuthChange(listener: () => void) { this.authListeners.add(listener); return () => this.authListeners.delete(listener); }

  private currentSession(): LocalDatabase['credentials'][string] | null {
    try {
      const token = localStorage.getItem(SESSION_KEY);
      if (!token) return null;
      const db = this.loadDb();
      const session = db.sessions?.[token];
      if (!session) return null;
      return db.credentials[session.email] || null;
    } catch { return null; }
  }

  private requireAdmin() {
    const s = this.currentSession();
    if (!s || s.role !== 'admin') throw new Error('Admin access is required.');
  }
  private requireViewer(db: LocalDatabase): Viewer {
    const viewer = this.viewerFor(db);
    if (!viewer) throw new Error('Please sign in again.');
    return viewer;
  }
  private viewerFor(db: LocalDatabase): Viewer | null {
    const s = this.currentSession();
    if (!s) return null;
    if (s.role === 'admin') {
      return { id: s.user_id, email: s.email, display_name: 'Auction Admin', role: 'admin', leader_id: null, team_id: null, team_name: null, status: 'active' };
    }
    const leader = db.leaders.find((l) => l.id === s.leader_id);
    if (!leader || leader.status !== 'active') return null;
    const team = db.teams.find((t) => t.id === leader.team_id);
    return { id: s.user_id, email: s.email, display_name: leader.display_name, role: 'leader', leader_id: leader.id, team_id: leader.team_id, team_name: team?.name || null, status: leader.status };
  }

  async getViewer(): Promise<Viewer | null> { return this.viewerFor(this.loadDb()); }
  async signIn(email: string, password: string): Promise<void> {
    const db = this.loadDb();
    const key = email.trim().toLowerCase();
    const attempt = this.failedLogins.get(key);
    if (attempt && attempt.lockedUntil > nowMs()) {
      const secs = Math.ceil((attempt.lockedUntil - nowMs()) / 1000);
      throw new Error(`Too many failed attempts. Try again in ${secs}s.`);
    }
    const cred = db.credentials[key];
    if (!cred || !verifyPassword(password, cred)) {
      const nextCount = (attempt?.count || 0) + 1;
      const lockedUntil = nextCount >= 5 ? nowMs() + 30_000 : 0;
      this.failedLogins.set(key, { count: nextCount >= 5 ? 0 : nextCount, lockedUntil });
      throw new Error('Wrong email or password.');
    }
    this.failedLogins.delete(key);
    if (cred.role === 'leader') {
      const leader = db.leaders.find((l) => l.id === cred.leader_id);
      if (!leader || leader.status !== 'active') throw new Error('This leader account is suspended.');
    }
    const token = uid('sess');
    db.sessions = db.sessions || {};
    db.sessions[token] = { email: key, created_at: iso() };
    this.saveDb(db);
    localStorage.setItem(SESSION_KEY, token);
    this.emitAuth();
    this.emit();
  }
  async signOut(): Promise<void> {
    this.clearDemoLoop();
    this.demoDb = null;
    const token = localStorage.getItem(SESSION_KEY);
    if (token) {
      const db = this.loadDb();
      if (db.sessions?.[token]) {
        delete db.sessions[token];
        this.saveDb(db);
      }
    }
    localStorage.removeItem(SESSION_KEY);
    this.emitAuth();
    this.emit();
  }

  async changeAdminPassword(currentPassword: string, newPassword: string): Promise<void> {
    this.mutate((db) => {
      const viewer = this.requireViewer(db);
      if (viewer.role !== 'admin') throw new Error('Admin access is required.');
      const cred = db.credentials[viewer.email];
      if (!cred || !verifyPassword(currentPassword, cred)) throw new Error('Current password is incorrect.');
      if (newPassword.length < 8) throw new Error('New password must be at least 8 characters.');
      const salt = makeSalt();
      cred.salt = salt;
      cred.password_hash = hashPassword(newPassword, salt);
      delete cred.password;
      // Invalidate other sessions for this admin account
      const currentToken = localStorage.getItem(SESSION_KEY);
      if (db.sessions) {
        for (const [tok, sess] of Object.entries(db.sessions)) {
          if (sess.email === viewer.email && tok !== currentToken) delete db.sessions[tok];
        }
      }
      this.audit(db, 'admin_password_changed', 'auth', 'Updated admin password');
    }, { admin: true });
  }

  private log(db: LocalDatabase, type: string, message: string, extra: Partial<ActivityEvent> = {}) {
    db.activity.unshift({ id: uid('evt'), auction_id: db.auction.id, lot_id: extra.lot_id ?? null, team_id: extra.team_id ?? null, player_id: extra.player_id ?? null, type, message, metadata: extra.metadata || {}, created_at: iso() });
    db.activity = db.activity.slice(0, 250);
  }
  private audit(db: LocalDatabase, action: string, entityType: string, summary: string, entityId: string | null = null) {
    const viewer = this.viewerFor(db);
    db.audit.unshift({ id: uid('aud'), auction_id: db.auction.id, actor_name: viewer?.display_name || 'System', action, entity_type: entityType, entity_id: entityId, summary, created_at: iso() });
  }
  private poolView(db: LocalDatabase, entry: AuctionPlayer): AuctionPlayerView | null {
    const player = db.players.find((p) => p.id === entry.player_id);
    return player ? { ...entry, player } : null;
  }
  private poolViews(db: LocalDatabase): AuctionPlayerView[] { return db.pool.map((p) => this.poolView(db, p)).filter(Boolean) as AuctionPlayerView[]; }
  private player(db: LocalDatabase, id: string) { return db.players.find((p) => p.id === id)!; }
  private team(db: LocalDatabase, id: string | null) { return db.teams.find((t) => t.id === id); }
  private latestLot(db: LocalDatabase): Lot | null {
    if (!db.lots.length) return null;
    return [...db.lots].sort((a, b) => b.lot_number - a.lot_number)[0];
  }
  private openActiveLot(db: LocalDatabase): Lot | null { return db.lots.find((l) => l.status === 'scouting' || l.status === 'bidding' || l.status === 'paused') || null; }

  private addTx(db: LocalDatabase, team: Team, amount: number, type: TransactionType, description: string, opts: { playerId?: string | null; lotId?: string | null; bidId?: string | null; reason?: string; reverses?: string | null } = {}): Transaction {
    const budget_before = team.budget_remaining;
    team.budget_remaining = money(team.budget_remaining + amount);
    team.updated_at = iso();
    const tx: Transaction = {
      id: uid('tx'), auction_id: db.auction.id, team_id: team.id, lot_id: opts.lotId ?? null, player_id: opts.playerId ?? null,
      bid_id: opts.bidId ?? null, type, amount: money(amount), budget_before, budget_after: team.budget_remaining,
      description, reason: opts.reason || '', created_by_name: this.viewerFor(db)?.display_name || 'System',
      reverses_transaction_id: opts.reverses ?? null, created_at: iso(),
    };
    db.transactions.unshift(tx);
    return tx;
  }

  private openLot(db: LocalDatabase, entry: AuctionPlayer) {
    const now = nowMs();
    const lotNo = db.lots.reduce((m, l) => Math.max(m, l.lot_number), 0) + 1;
    const lot: Lot = {
      id: uid('lot'), auction_id: db.auction.id, auction_player_id: entry.id, player_id: entry.player_id, lot_number: lotNo,
      status: 'scouting', opening_price: entry.base_price, current_bid: null, leading_team_id: null, leading_bid_id: null,
      leading_leader_name: null, starts_at: iso(now), ends_at: iso(now + SCOUTING_SECONDS * 1000),
      paused_remaining_ms: null, paused_at: null, paused_from_status: null, sold_price: null, sold_to_team_id: null, closed_at: null,
      closed_reason: null, next_advance_at: null, bid_count: 0, version: 1, created_at: iso(now), updated_at: iso(now),
    };
    db.lots.push(lot);
    entry.pool_status = 'active';
    entry.team_id = null;
    entry.sale_price = null;
    entry.updated_at = iso(now);
    const player = this.player(db, entry.player_id);
    this.log(db, 'lot_opened', `${player.ign} is on the block · scouting phase started · base price ${entry.base_price} credits`, { lot_id: lot.id, player_id: player.id });
    return lot;
  }

  /** Switch a lot from the scouting phase to live bidding. */
  private startBiddingLot(db: LocalDatabase, lot: Lot) {
    const now = nowMs();
    lot.status = 'bidding';
    lot.starts_at = iso(now);
    lot.ends_at = iso(now + db.auction.bid_timer_seconds * 1000);
    lot.paused_remaining_ms = null;
    lot.paused_at = null;
    lot.paused_from_status = null;
    lot.version += 1;
    lot.updated_at = iso(now);
    const entry = db.pool.find((p) => p.id === lot.auction_player_id);
    const player = entry ? this.player(db, entry.player_id) : null;
    this.log(db, 'scouting_ended', `Scouting done. Bidding is open${player ? ` for ${player.ign}` : ''}.`, { lot_id: lot.id, player_id: player?.id });
  }

  private nextPending(db: LocalDatabase): AuctionPlayer | null {
    return db.pool.filter((p) => p.pool_status === 'pending').sort((a, b) => a.lot_order - b.lot_order || a.created_at.localeCompare(b.created_at))[0] || null;
  }

  private advance(db: LocalDatabase, force = false) {
    const active = this.openActiveLot(db);
    if (active) throw new Error('Finish the current lot first.');
    const latest = this.latestLot(db);
    if (latest && ['sold', 'unsold'].includes(latest.status)) {
      if (!force && latest.next_advance_at && nowMs() < new Date(latest.next_advance_at).getTime()) throw new Error('Wait for the result display, or use Advance.');
      latest.next_advance_at = null;
    }
    const next = this.nextPending(db);
    if (next) { this.openLot(db, next); return; }
    if (db.auction.status === 'live') {
      db.auction.status = 'completed';
      db.auction.updated_at = iso();
      this.log(db, 'auction_completed', 'Auction complete. All lots have been closed.');
    }
  }

  private settle(db: LocalDatabase, lot: Lot, reason: string, unsoldOverride = false) {
    if (lot.status === 'scouting') throw new Error('The scouting phase is still running.');
    if (lot.status === 'paused' && lot.paused_from_status === 'scouting') throw new Error('The scouting phase is still running.');
    if (!['bidding', 'paused'].includes(lot.status)) throw new Error('This lot is already closed.');
    const now = nowMs();
    const entry = db.pool.find((p) => p.id === lot.auction_player_id);
    if (!entry) throw new Error('Player is missing from this auction.');
    const player = this.player(db, entry.player_id);
    const team = unsoldOverride ? undefined : this.team(db, lot.leading_team_id);
    const price = lot.current_bid;
    lot.ends_at = iso(now);
    lot.paused_remaining_ms = null;
    lot.paused_at = null;
    lot.paused_from_status = null;
    lot.closed_at = iso(now);
    lot.closed_reason = reason;
    lot.updated_at = iso(now);
    lot.next_advance_at = db.auction.auto_advance ? iso(now + (team ? db.auction.sold_display_seconds : db.auction.unsold_display_seconds) * 1000) : null;
    if (team && price != null && lot.leading_bid_id) {
      lot.status = 'sold';
      lot.sold_price = price;
      lot.sold_to_team_id = team.id;
      const bid = db.bids.find((b) => b.id === lot.leading_bid_id);
      if (bid) bid.status = 'winning';
      entry.pool_status = 'sold';
      entry.team_id = team.id;
      entry.sale_price = price;
      entry.updated_at = iso(now);
      this.addTx(db, team, -price, 'sale', `${player.ign} sold to ${team.name}`, { playerId: player.id, lotId: lot.id, bidId: bid?.id });
      this.log(db, 'lot_sold', `${player.ign} sold to ${team.name} for ${price} credits`, { lot_id: lot.id, team_id: team.id, player_id: player.id, metadata: { amount: price, player_id: player.id, team_id: team.id } });
    } else {
      lot.status = 'unsold';
      lot.current_bid = null;
      lot.leading_team_id = null;
      lot.leading_bid_id = null;
      lot.leading_leader_name = null;
      if (lot.leading_bid_id) { /* pointer cleared below */ }
      entry.pool_status = 'unsold';
      entry.team_id = null;
      entry.sale_price = null;
      entry.updated_at = iso(now);
      this.log(db, 'lot_unsold', `${player.ign} went unsold`, { lot_id: lot.id, player_id: player.id });
    }
    // Any bid still marked leading on an unsold lot is outbid.
    if (lot.status === 'unsold') db.bids.filter((b) => b.lot_id === lot.id && b.status === 'leading').forEach((b) => { b.status = 'outbid'; });
    lot.version += 1;
  }

  /** Close due lots and auto-advance. Every local mutation calls this first. */
  private processClock(db: LocalDatabase): boolean {
    if (db.auction.status !== 'live') return false;
    const now = nowMs();
    let changed = false;
    for (let i = 0; i < 10; i += 1) {
      const active = this.openActiveLot(db);
      if (active) {
        if (active.status === 'scouting' && active.ends_at && new Date(active.ends_at).getTime() <= now) {
          this.startBiddingLot(db, active);
          changed = true;
          continue;
        }
        if (active.status === 'bidding' && active.ends_at && new Date(active.ends_at).getTime() <= now) {
          this.settle(db, active, 'timer');
          changed = true;
          continue;
        }
        return changed;
      }
      const latest = this.latestLot(db);
      if (latest && ['sold', 'unsold'].includes(latest.status)) {
        if (!db.auction.auto_advance) return changed;
        if (!latest.next_advance_at || new Date(latest.next_advance_at).getTime() > now) return changed;
        latest.next_advance_at = null;
        changed = true;
      }
      if (!this.nextPending(db)) {
        if (db.auction.status === 'live' && (!latest || latest.status === 'sold' || latest.status === 'unsold' || latest.status === 'cancelled')) {
          const wait = latest && ['sold', 'unsold'].includes(latest.status) ? 0 : 1;
          if (wait) return changed;
          db.auction.status = 'completed';
          db.auction.updated_at = iso();
          this.log(db, 'auction_completed', 'Auction complete. All lots have been closed.');
          changed = true;
        }
        return changed;
      }
      this.openLot(db, this.nextPending(db)!);
      return true;
    }
    return changed;
  }

  private mutate<T>(fn: (db: LocalDatabase) => T, opts: { admin?: boolean; broadcast?: boolean } = {}): T {
    const db = this.loadDb();
    let result: T;
    let clockChanged = false;
    try {
      clockChanged = this.processClock(db);
      if (clockChanged) this.saveDb(db);
      if (opts.admin) this.requireAdmin();
      result = fn(db);
      db.auction.updated_at = iso();
      this.saveDb(db);
    } catch (err) {
      this.invalidateDb();
      if (clockChanged) this.emit(opts.broadcast !== false);
      throw err;
    }
    this.emit(opts.broadcast !== false);
    return result;
  }

  async tick(): Promise<void> {
    const db = this.loadDb();
    if (this.processClock(db)) {
      this.saveDb(db);
      this.emit();
    }
  }

  isDemoRunning(): boolean {
    return this.demoDb !== null;
  }

  isDemoPaused(): boolean {
    return this.demoDb !== null && this.demoPaused;
  }

  async pauseDemoAuction(): Promise<void> {
    this.requireAdmin();
    const db = this.demoDb;
    if (!db || this.demoPaused) return;
    this.demoPaused = true;
    const now = nowMs();
    const activeLot = this.openActiveLot(db);
    if (activeLot && (activeLot.status === 'scouting' || activeLot.status === 'bidding')) {
      const remaining = activeLot.ends_at ? Math.max(0, new Date(activeLot.ends_at).getTime() - now) : 0;
      activeLot.paused_from_status = activeLot.status;
      activeLot.paused_remaining_ms = remaining;
      activeLot.paused_at = iso(now);
      activeLot.status = 'paused';
      activeLot.ends_at = null;
      activeLot.version += 1;
      activeLot.updated_at = iso(now);
    }
    this.log(db, 'lot_paused', 'Demo auction paused by admin.');
    db.auction.updated_at = iso(now);
    this.emit(false);
  }

  async resumeDemoAuction(): Promise<void> {
    this.requireAdmin();
    const db = this.demoDb;
    if (!db || !this.demoPaused) return;
    this.demoPaused = false;
    const now = nowMs();
    const activeLot = this.openActiveLot(db);
    if (activeLot && activeLot.status === 'paused') {
      const resumeStatus = activeLot.paused_from_status || 'bidding';
      const remaining = activeLot.paused_remaining_ms ?? db.auction.bid_timer_seconds * 1000;
      activeLot.status = resumeStatus;
      activeLot.ends_at = iso(now + Math.max(1000, remaining));
      activeLot.paused_from_status = null;
      activeLot.paused_remaining_ms = null;
      activeLot.paused_at = null;
      activeLot.version += 1;
      activeLot.updated_at = iso(now);
    }
    this.log(db, 'lot_resumed', 'Demo auction resumed by admin.');
    db.auction.updated_at = iso(now);
    this.emit(false);
  }

  private clearDemoLoop() {
    if (this.demoTimer !== null) {
      window.clearInterval(this.demoTimer);
      this.demoTimer = null;
    }
  }

  /**
   * Starts an isolated sandbox demo auction using fresh demo teams/players/leaders
   * while inheriting base prices, increment tiers, budgets, and timers from the
   * admin's configured auction. Never modifies real Admin Console data.
   */
  async startDemoAuction(): Promise<void> {
    this.requireAdmin();
    this.clearDemoLoop();

    const real = this.loadDb().auction;
    const demo = createSeedDatabase();

    // Inherit pricing, budget, squad, and timer rules from Admin Console settings.
    demo.auction = {
      ...demo.auction,
      name: 'DEMO AUCTION · SANDBOX',
      status: 'live',
      currency_symbol: real.currency_symbol,
      budget_total: real.budget_total,
      min_squad_size: real.min_squad_size,
      max_squad_size: real.max_squad_size,
      bid_timer_seconds: real.bid_timer_seconds,
      bid_extension_seconds: real.bid_extension_seconds,
      late_bid_window_seconds: real.late_bid_window_seconds,
      late_extension_seconds: real.late_extension_seconds,
      auto_advance: true,
      sold_display_seconds: real.sold_display_seconds,
      unsold_display_seconds: real.unsold_display_seconds,
      bid_increment_tiers: real.bid_increment_tiers.map((t) => ({ ...t })),
      rank_base_prices: real.rank_base_prices ? { ...real.rank_base_prices } : demo.auction.rank_base_prices,
      updated_at: iso(),
    };

    // Start all demo teams fresh with the admin's configured starting budget.
    demo.teams.forEach((team) => {
      team.budget_total = real.budget_total;
      team.budget_remaining = real.budget_total;
      team.updated_at = iso();
    });

    // Reset demo lots/bids/activity and apply the admin's rank base prices to demo players.
    demo.lots = [];
    demo.bids = [];
    demo.transactions = [];
    demo.activity = [];
    demo.pool.forEach((entry) => {
      const player = demo.players.find((p) => p.id === entry.player_id);
      entry.base_price = player ? basePriceForRank(player.rank, real.rank_base_prices) : entry.base_price;
      entry.pool_status = 'pending';
      entry.team_id = null;
      entry.sale_price = null;
      entry.updated_at = iso();
    });

    this.log(demo, 'auction_started', 'Demo sandbox started — using separate demo teams & players with your Admin Console rules.');
    this.advance(demo, true);
    this.demoDb = demo;
    this.demoPaused = false;
    this.emit(false);

    this.demoTimer = window.setInterval(() => {
      void this.simulateDemoStep(false).then((keepGoing) => {
        if (!keepGoing) this.clearDemoLoop();
      }).catch(() => {
        this.clearDemoLoop();
      });
    }, 1200);
  }

  async stopDemoAuction(): Promise<void> {
    this.clearDemoLoop();
    this.demoPaused = false;
    if (this.demoDb !== null) {
      this.demoDb = null;
      this.emit(false);
    }
  }

  /** Local-only, admin-only demo step running strictly inside the isolated demo sandbox. */
  async simulateDemoStep(startIfNeeded = false): Promise<boolean> {
    this.requireAdmin();
    if (!this.demoDb) {
      if (!startIfNeeded) return false;
      await this.startDemoAuction();
      return true;
    }

    const db = this.demoDb;
    if (this.demoPaused) return true;
    let changed = false;
    let keepRunning = true;

    if (this.processClock(db)) {
      changed = true;
    }

    if (db.auction.status !== 'live') {
      if (changed) this.emit(false);
      return false;
    }

    const activeLot = this.openActiveLot(db);
    if (!activeLot) {
      const nextPending = db.pool.some((p) => p.pool_status === 'pending');
      if (!nextPending) {
        this.finishAuction(db);
        this.clearDemoLoop();
        this.emit(false);
        return false;
      }
      const latest = this.latestLot(db);
      if (latest && latest.next_advance_at && nowMs() < new Date(latest.next_advance_at).getTime()) {
        if (changed) this.emit(false);
        return true;
      }
      try {
        this.advance(db, false);
        changed = true;
      } catch {
        keepRunning = false;
      }
    } else if (activeLot.status === 'scouting') {
      const startedMs = new Date(activeLot.starts_at).getTime();
      if (nowMs() - startedMs >= 2600) {
        this.startBiddingLot(db, activeLot);
        changed = true;
      }
    } else if (activeLot.status === 'bidding') {
      const now = nowMs();
      const endsMs = activeLot.ends_at ? new Date(activeLot.ends_at).getTime() : now + 10000;
      const msLeft = endsMs - now;
      if (msLeft > 1200) {
        const seed = (activeLot.lot_number * 37 + db.auction.season.length * 13) % 10;
        const targetBids = seed === 0 ? 0 : 2 + (seed % 5);
        if (activeLot.bid_count < targetBids) {
          const minBid = nextMinBid(db.auction, activeLot);
          const poolViews = this.poolViews(db);
          const eligible = db.teams.filter((t) => (
            t.is_active
            && t.id !== activeLot.leading_team_id
            && t.budget_remaining >= minBid
            && !bidConstraintError(db.auction, t, poolViews, activeLot.player_id)
          ));

          // Let the timer dip into the last 5 seconds occasionally so the crimson orb shows off!
          const snipeMode = (activeLot.bid_count === targetBids - 1) && (activeLot.lot_number % 2 === 0);
          const shouldBidNow = snipeMode
            ? msLeft <= 4600
            : msLeft <= 9500 || activeLot.bid_count === 0;

          if (eligible.length > 0 && shouldBidNow) {
            const pick = eligible[Math.floor(Math.random() * eligible.length)];
            const leader = db.leaders.find((l) => l.team_id === pick.id && l.status === 'active');
            const configuredStep = tierIncrement(minBid, db.auction.bid_increment_tiers);
            const jumpMultiple = activeLot.current_bid != null && Math.random() < 0.25 && pick.budget_remaining >= minBid + configuredStep ? 1 : 0;
            const amount = Math.min(pick.budget_remaining, minBid + configuredStep * jumpMultiple);
            try {
              this.placeBidInternal(db, activeLot.id, pick.id, amount, {
                name: leader?.display_name || `${pick.short_name} Captain`,
                leaderId: leader?.id ?? null,
                role: 'leader',
              });
              changed = true;
            } catch {
              /* ignore invalid random bid */
            }
          }
        }
      }
    }

    if (changed) {
      db.auction.updated_at = iso();
      this.emit(false);
    }
    return keepRunning;
  }

  async getPublicState(): Promise<PublicState> {
    const realDb = this.loadDb();
    const viewer = this.viewerFor(realDb);
    const useDemo = this.demoDb !== null && viewer?.role === 'admin';
    const db = useDemo ? this.demoDb! : realDb;
    if (this.processClock(db) && !useDemo) this.saveDb(db);
    const latest = this.latestLot(db);
    const activeLot = db.auction.status === 'live' && latest && latest.status !== 'cancelled' ? latest : null;
    return {
      auction: db.auction,
      teams: [...db.teams].sort((a, b) => a.sort_order - b.sort_order),
      pool: this.poolViews(db),
      leaders: db.leaders
        .filter((l) => l.status === 'active' && l.team_id)
        .map((l) => ({
          id: l.id,
          display_name: l.display_name,
          college: l.college,
          photo_url: l.photo_url ?? null,
          ign: l.ign ?? null,
          role: l.role ?? null,
          secondary_role: l.secondary_role ?? null,
          rank: l.rank ?? '',
          peak_rank: l.peak_rank ?? '',
          main_agents: l.main_agents ?? [],
          kd: l.kd ?? null,
          tracker_url: l.tracker_url ?? null,
          bio: l.bio ?? '',
          team_id: l.team_id,
          status: l.status,
        })),
      activeLot,
      activeLotBids: activeLot ? db.bids.filter((b) => b.lot_id === activeLot.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) : [],
      recentLots: [...db.lots].sort((a, b) => b.lot_number - a.lot_number).slice(0, 12),
      activity: db.activity.slice(0, 80),
      viewer,
      server_now: iso(),
      mode: 'local',
    };
  }

  async getAdminState(): Promise<AdminState> {
    const db = this.loadDb();
    this.requireAdmin();
    if (this.processClock(db)) this.saveDb(db);
    const leaders: LeaderView[] = db.leaders.map((l) => {
      const team = this.team(db, l.team_id);
      return { ...l, team_name: team?.name || null, team_short_name: team?.short_name || null, team_color: team?.primary_color || null, has_login: Boolean(db.credentials[l.email]) };
    });
    return {
      auctions: [db.auction], auction: db.auction, teams: [...db.teams].sort((a, b) => a.sort_order - b.sort_order), pool: this.poolViews(db),
      lots: [...db.lots].sort((a, b) => b.lot_number - a.lot_number), bids: [...db.bids].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      transactions: [...db.transactions].sort((a, b) => b.created_at.localeCompare(a.created_at)), activity: db.activity.slice(0, 120),
      leaders, audit: db.audit.slice(0, 150), viewer: this.viewerFor(db), server_now: iso(), mode: 'local',
    };
  }

  async placeBid(lotId: string, amount: number) {
    this.mutate((db) => {
      const viewer = this.requireViewer(db);
      if (viewer.role !== 'leader' || !viewer.team_id) throw new Error('Only team leaders can bid.');
      if (!db.auction.allow_leader_bids) throw new Error('Leader bidding is disabled for this auction.');
      this.placeBidInternal(db, lotId, viewer.team_id, amount, { name: viewer.display_name, leaderId: viewer.leader_id, role: 'leader' });
    });
  }

  private placeBidInternal(db: LocalDatabase, lotId: string, teamId: string, amount: number, actor: { name: string; leaderId: string | null; role: 'leader' | 'admin' }) {
    if (db.auction.status !== 'live') throw new Error('The auction is not live.');
    const lot = db.lots.find((l) => l.id === lotId);
    if (!lot) throw new Error('Lot not found.');
    if (lot.status === 'scouting' || (lot.status === 'paused' && lot.paused_from_status === 'scouting')) throw new Error('Bidding is closed during the scouting phase.');
    if (lot.status === 'paused') throw new Error('Bidding is paused.');
    if (lot.status !== 'bidding') throw new Error('Bidding is closed for this lot.');
    const now = nowMs();
    if (lot.ends_at && now >= new Date(lot.ends_at).getTime()) { this.settle(db, lot, 'timer'); throw new Error('Time is up. Bidding is closed.'); }
    const team = this.team(db, teamId);
    if (!team) throw new Error('Team not found.');
    if (!team.is_active) throw new Error('This team is inactive.');
    if (lot.leading_team_id === teamId) throw new Error('Your team is already the leading bidder.');
    const min = nextMinBid(db.auction, lot);
    const bidAmount = money(amount);
    if (!Number.isFinite(bidAmount) || bidAmount < min) throw new Error(`Minimum bid is ${min} credits.`);
    if (bidAmount > team.budget_remaining) throw new Error('Not enough budget for this bid.');
    const constraint = bidConstraintError(db.auction, team, this.poolViews(db), lot.player_id);
    if (constraint) throw new Error(constraint);
    const entry = db.pool.find((p) => p.id === lot.auction_player_id)!;
    const player = this.player(db, entry.player_id);

    db.bids.filter((b) => b.lot_id === lot.id && b.status === 'leading').forEach((b) => { b.status = 'outbid'; });
    const bid: Bid = {
      id: uid('bid'), auction_id: db.auction.id, lot_id: lot.id, team_id: team.id, amount: bidAmount, leader_id: actor.leaderId,
      placed_by_name: actor.name, placed_by_role: actor.role, status: 'leading', created_at: iso(now), voided_at: null, void_reason: null,
    };
    db.bids.push(bid);
    const baseEnds = lot.ends_at ? new Date(lot.ends_at).getTime() : now + db.auction.bid_timer_seconds * 1000;
    lot.ends_at = iso(computeExtendedEndsAt(baseEnds, now, db.auction));
    lot.current_bid = bidAmount;
    lot.leading_team_id = team.id;
    lot.leading_bid_id = bid.id;
    lot.leading_leader_name = actor.name;
    lot.bid_count = db.bids.filter((b) => b.lot_id === lot.id && b.status !== 'voided').length;
    lot.version += 1;
    lot.updated_at = iso(now);
    this.log(db, 'bid_placed', `${team.name} bid ${bidAmount} credits for ${player.ign}`, { lot_id: lot.id, team_id: team.id, player_id: player.id, metadata: { amount: bidAmount, bid_id: bid.id } });
    return bid;
  }

  async adminPlaceBid(lotId: string, teamId: string, amount: number, reason: string) {
    this.mutate((db) => {
      const viewer = this.requireViewer(db);
      const bid = this.placeBidInternal(db, lotId, teamId, amount, { name: `Admin · ${viewer.display_name}`, leaderId: null, role: 'admin' });
      this.audit(db, 'bid_placed_for_team', 'lot', `Placed ${bid.amount} bid for ${this.team(db, teamId)?.name}. Reason: ${reason || 'Admin bid'}`, lotId);
    }, { admin: true });
  }

  async adminVoidBid(bidId: string, reason: string) {
    this.mutate((db) => {
      const bid = db.bids.find((b) => b.id === bidId);
      if (!bid) throw new Error('Bid not found.');
      if (bid.status !== 'leading') throw new Error('Only the leading bid can be voided.');
      const lot = db.lots.find((l) => l.id === bid.lot_id);
      if (!lot || !['bidding', 'paused'].includes(lot.status)) throw new Error('This bid is already part of a closed lot.');
      bid.status = 'voided'; bid.voided_at = iso(); bid.void_reason = reason || 'Voided by admin';
      const candidates = db.bids.filter((b) => b.lot_id === lot.id && b.status !== 'voided').sort((a, b) => b.amount - a.amount || b.created_at.localeCompare(a.created_at));
      const previous = candidates[0];
      lot.bid_count = candidates.length;
      if (previous) {
        previous.status = 'leading';
        lot.current_bid = previous.amount; lot.leading_team_id = previous.team_id; lot.leading_bid_id = previous.id; lot.leading_leader_name = previous.placed_by_name;
      } else {
        lot.current_bid = null; lot.leading_team_id = null; lot.leading_bid_id = null; lot.leading_leader_name = null;
      }
      lot.version += 1; lot.updated_at = iso();
      this.log(db, 'bid_voided', `A bid was voided by the auction desk. ${reason || ''}`.trim(), { lot_id: lot.id, metadata: { bid_id: bid.id } });
      this.audit(db, 'bid_voided', 'bid', `Voided bid ${bid.amount} by ${this.team(db, bid.team_id)?.name}. Reason: ${reason || '—'}`, bid.id);
    }, { admin: true });
  }

  async adminPauseLot(lotId: string, reason = '') {
    this.mutate((db) => {
      const lot = db.lots.find((l) => l.id === lotId);
      if (!lot || (lot.status !== 'bidding' && lot.status !== 'scouting')) throw new Error('Only a scouting or bidding lot can be paused.');
      const now = nowMs();
      const remaining = lot.ends_at ? new Date(lot.ends_at).getTime() - now : 0;
      if (remaining <= 0) {
        if (lot.status === 'scouting') { this.startBiddingLot(db, lot); throw new Error('Scouting is over. Bidding is open.'); }
        this.settle(db, lot, 'timer');
        throw new Error('Time is up. The lot has closed.');
      }
      lot.paused_from_status = lot.status;
      lot.status = 'paused'; lot.paused_remaining_ms = remaining; lot.paused_at = iso(now); lot.ends_at = null; lot.next_advance_at = null; lot.version += 1; lot.updated_at = iso(now);
      this.log(db, 'lot_paused', `Lot paused by the auction desk${reason ? ` · ${reason}` : ''}`, { lot_id: lot.id });
      this.audit(db, 'lot_paused', 'lot', `Paused lot #${lot.lot_number}${reason ? `. Reason: ${reason}` : ''}`, lot.id);
    }, { admin: true });
  }

  async adminResumeLot(lotId: string) {
    this.mutate((db) => {
      const lot = db.lots.find((l) => l.id === lotId);
      if (!lot || lot.status !== 'paused') throw new Error('This lot is not paused.');
      const remaining = Math.max(1000, lot.paused_remaining_ms || 0);
      const resumeStatus = lot.paused_from_status === 'scouting' ? 'scouting' : 'bidding';
      lot.status = resumeStatus; lot.ends_at = iso(nowMs() + remaining); lot.paused_remaining_ms = null; lot.paused_at = null; lot.paused_from_status = null; lot.version += 1; lot.updated_at = iso();
      this.log(db, 'lot_resumed', 'Lot resumed by the auction desk', { lot_id: lot.id });
      this.audit(db, 'lot_resumed', 'lot', `Resumed lot #${lot.lot_number}`, lot.id);
    }, { admin: true });
  }

  async adminSkipScouting(lotId: string) {
    this.mutate((db) => {
      const lot = db.lots.find((l) => l.id === lotId);
      if (!lot) throw new Error('Lot not found.');
      const inScouting = lot.status === 'scouting' || (lot.status === 'paused' && lot.paused_from_status === 'scouting');
      if (!inScouting) throw new Error('This lot is not in the scouting phase.');
      this.startBiddingLot(db, lot);
      this.audit(db, 'scouting_skipped', 'lot', `Skipped scouting for lot #${lot.lot_number}`, lot.id);
    }, { admin: true });
  }

  async adminExtendLot(lotId: string, seconds: number) {
    this.mutate((db) => {
      const lot = db.lots.find((l) => l.id === lotId);
      if (!lot || lot.status !== 'bidding') throw new Error('Only a bidding lot can be extended.');
      const add = Math.min(120, Math.max(1, Math.round(seconds)));
      lot.ends_at = iso(Math.max(nowMs(), lot.ends_at ? new Date(lot.ends_at).getTime() : nowMs()) + add * 1000);
      lot.version += 1; lot.updated_at = iso();
      this.audit(db, 'lot_extended', 'lot', `Added ${add} seconds to lot #${lot.lot_number}`, lot.id);
    }, { admin: true });
  }

  async adminGavel(lotId: string) {
    this.mutate((db) => {
      const lot = db.lots.find((l) => l.id === lotId);
      if (!lot || lot.status !== 'bidding') throw new Error('Only a bidding lot can be closed.');
      if (!lot.leading_team_id) throw new Error('There is no leading bid. Mark the player unsold instead.');
      this.settle(db, lot, 'admin_gavel');
      this.audit(db, 'lot_sold', 'lot', `Closed lot #${lot.lot_number} with the gavel`, lot.id);
    }, { admin: true });
  }

  async adminMarkUnsold(lotId: string) {
    this.mutate((db) => {
      const lot = db.lots.find((l) => l.id === lotId);
      if (!lot || lot.status !== 'bidding') throw new Error('Only a bidding lot can be marked unsold.');
      if (lot.leading_bid_id) throw new Error('Void the leading bid first if this player must go unsold.');
      this.settle(db, lot, 'admin_unsold', true);
      this.audit(db, 'lot_unsold', 'lot', `Marked lot #${lot.lot_number} unsold`, lot.id);
    }, { admin: true });
  }

  async adminAdvance() {
    this.mutate((db) => { this.advance(db, true); this.audit(db, 'advanced_lot', 'auction', 'Advanced to the next lot'); }, { admin: true });
  }

  async adminOpenPlayer(auctionPlayerId: string) {
    this.mutate((db) => {
      if (db.auction.status !== 'live') throw new Error('Start the auction first.');
      const latest = this.latestLot(db);
      const active = this.openActiveLot(db);
      if (active) throw new Error('A lot is already open.');
      if (latest && ['sold', 'unsold'].includes(latest.status)) latest.next_advance_at = null;
      const entry = db.pool.find((p) => p.id === auctionPlayerId);
      if (!entry) throw new Error('Player is not in this auction.');
      if (entry.pool_status !== 'pending') throw new Error('Only pending players can be added to the block. Return an unsold player to the pool first.');
      const lot = this.openLot(db, entry);
      this.audit(db, 'lot_opened', 'lot', `Opened lot #${lot.lot_number}: ${this.player(db, entry.player_id).ign}`, lot.id);
    }, { admin: true });
  }

  async adminSetStatus(status: AuctionStatus) {
    this.mutate((db) => {
      if (status === 'live') {
        if (db.auction.status === 'live') return;
        if (!['draft', 'scheduled', 'cancelled'].includes(db.auction.status)) throw new Error('This auction cannot be started now.');
        if (!db.pool.some((p) => p.pool_status === 'pending')) throw new Error('Add at least one pending player first.');
        db.auction.status = 'live';
        if (!db.auction.scheduled_start_at) db.auction.scheduled_start_at = iso();
        this.audit(db, 'auction_started', 'auction', 'Started the live auction');
        this.processClock(db);
      } else if (status === 'scheduled' || status === 'draft') {
        if (!['draft', 'scheduled', 'cancelled'].includes(db.auction.status)) throw new Error('A live auction cannot be moved back to setup.');
        db.auction.status = status;
        this.audit(db, 'auction_status', 'auction', `Auction set to ${status}`);
      } else if (status === 'cancelled') {
        if (db.auction.status === 'completed') throw new Error('Completed auctions cannot be cancelled.');
        const active = this.openActiveLot(db);
        if (active) { active.status = 'cancelled'; active.closed_reason = 'auction_cancelled'; active.closed_at = iso(); active.next_advance_at = null; active.updated_at = iso(); const entry = db.pool.find((p) => p.id === active.auction_player_id); if (entry) entry.pool_status = 'pending'; }
        db.auction.status = 'cancelled';
        this.log(db, 'auction_cancelled', 'Auction cancelled by the auction desk');
        this.audit(db, 'auction_cancelled', 'auction', 'Cancelled the auction');
      } else if (status === 'completed') {
        this.finishAuction(db);
      }
    }, { admin: true });
  }

  private finishAuction(db: LocalDatabase) {
    const active = this.openActiveLot(db);
    if (active) {
      active.status = 'cancelled'; active.closed_reason = 'auction_ended'; active.closed_at = iso(); active.next_advance_at = null; active.updated_at = iso();
      const entry = db.pool.find((p) => p.id === active.auction_player_id);
      if (entry) { entry.pool_status = 'unsold'; entry.team_id = null; entry.sale_price = null; }
      db.bids.filter((b) => b.lot_id === active.id && b.status === 'leading').forEach((b) => { b.status = 'outbid'; });
    }
    if (db.auction.status !== 'completed') {
      db.auction.status = 'completed';
      this.log(db, 'auction_completed', 'Auction ended by the auction desk');
      this.audit(db, 'auction_completed', 'auction', 'Ended the auction');
    }
  }

  async adminEndAuction() { this.mutate((db) => this.finishAuction(db), { admin: true }); }

  async adminResetAuction() {
    this.mutate((db) => {
      db.lots = []; db.bids = []; db.transactions = []; db.activity = [];
      db.pool.forEach((p) => { p.pool_status = 'pending'; p.team_id = null; p.sale_price = null; p.updated_at = iso(); });
      db.teams.forEach((t) => { t.budget_remaining = t.budget_total; t.updated_at = iso(); });
      db.auction.status = 'scheduled';
      this.log(db, 'auction_reset', 'Auction reset. All lots, bids and ledger entries were cleared.');
      this.audit(db, 'auction_reset', 'auction', 'Reset auction results and restored all starting budgets');
    }, { admin: true });
  }

  async saveAuction(input: Auction) {
    this.mutate((db) => {
      if (!input.name.trim()) throw new Error('Auction name is required.');
      if (input.max_squad_size < input.min_squad_size) throw new Error('Max squad size must be at least the minimum.');
      if (input.budget_total <= 0) throw new Error('Budget must be greater than zero.');
      if (input.bid_timer_seconds < 3) throw new Error('Timer must be at least 3 seconds.');
      const tiers = input.bid_increment_tiers.filter((t) => Number.isFinite(t.min) && t.increment > 0).sort((a, b) => a.min - b.min);
      if (!tiers.length) throw new Error('Add at least one bid increment step.');
      const next: Auction = {
        ...db.auction,
        ...input,
        name: input.name.trim(),
        subtitle: input.subtitle.trim(),
        venue: input.venue.trim(),
        season: input.season.trim(),
        description: input.description.trim(),
        hero_line_one: input.hero_line_one?.trim() || DEMO_AUCTION_COPY.hero_line_one,
        hero_line_two: input.hero_line_two?.trim() || DEMO_AUCTION_COPY.hero_line_two,
        hero_line_three: input.hero_line_three?.trim() || DEMO_AUCTION_COPY.hero_line_three,
        registration_url: input.registration_url?.trim() || '',
        bid_increment_tiers: tiers,
        role_limits: input.role_limits || {},
        rank_base_prices: input.rank_base_prices ?? db.auction.rank_base_prices,
        updated_at: iso(),
      };
      const prevBudgetTotal = db.auction.budget_total;
      const statusChanged = next.status !== db.auction.status;
      if (db.auction.status === 'live' && next.status !== 'live') throw new Error('Use End auction on the live console to finish a live event.');
      db.auction = next;
      if (next.budget_total !== prevBudgetTotal) {
        db.teams.forEach((team) => {
          if (team.budget_total === prevBudgetTotal) {
            const delta = money(next.budget_total - team.budget_total);
            team.budget_total = next.budget_total;
            team.updated_at = iso();
            if (delta !== 0) {
              this.addTx(db, team, delta, 'adjustment', 'Default team budget updated in settings', {
                reason: 'Default team budget changed in auction settings',
              });
            }
          }
        });
      }
      this.audit(db, 'settings_updated', 'auction', 'Updated auction settings');
      if (statusChanged) this.audit(db, 'auction_status', 'auction', `Auction status changed to ${next.status}`);
    }, { admin: true });
  }

  async saveTeam(input: TeamInput) {
    this.mutate((db) => {
      if (!input.name.trim() || !input.short_name.trim()) throw new Error('Team name and short code are required.');
      if (input.budget_total <= 0) throw new Error('Team budget must be greater than zero.');
      if (input.max_squad_size != null && input.min_squad_size != null && input.max_squad_size < input.min_squad_size) throw new Error('Max squad size must be at least the minimum.');
      const short = input.short_name.trim().toUpperCase().slice(0, 5);
      if (input.id) {
        const team = db.teams.find((t) => t.id === input.id);
        if (!team) throw new Error('Team not found.');
        const delta = money(input.budget_total - team.budget_total);
        team.name = input.name.trim(); team.short_name = short; team.primary_color = input.primary_color; team.secondary_color = input.secondary_color;
        team.logo_url = input.logo_url || null; team.min_squad_size = input.min_squad_size; team.max_squad_size = input.max_squad_size; team.sort_order = input.sort_order; team.is_active = input.is_active; team.updated_at = iso();
        if (delta !== 0) {
          team.budget_total = input.budget_total;
          this.addTx(db, team, delta, 'adjustment', 'Team budget cap changed', { reason: 'Budget cap updated in team settings' });
        }
        this.audit(db, 'team_updated', 'team', `Updated team ${team.name}`);
      } else {
        if (db.teams.some((t) => t.short_name === short)) throw new Error('That short code is already in use.');
        const team: Team = {
          id: uid('team'), auction_id: db.auction.id, name: input.name.trim(), short_name: short, primary_color: input.primary_color, secondary_color: input.secondary_color,
          logo_url: input.logo_url || null, budget_total: input.budget_total, budget_remaining: input.budget_total, min_squad_size: input.min_squad_size, max_squad_size: input.max_squad_size,
          sort_order: input.sort_order || db.teams.length + 1, is_active: input.is_active, created_at: iso(), updated_at: iso(),
        };
        db.teams.push(team);
        this.audit(db, 'team_created', 'team', `Created team ${team.name} with ${team.budget_total} credits`, team.id);
      }
    }, { admin: true });
  }

  async clearTeamSquad(teamId: string) {
    this.mutate((db) => {
      const team = this.team(db, teamId);
      if (!team) throw new Error('Team not found.');
      const squad = db.pool.filter((p) => p.team_id === teamId);
      if (squad.length === 0) throw new Error('This team has no players to clear.');
      const nextOrder = () => db.pool.reduce((m, p) => Math.max(m, p.lot_order), 0) + 1;
      squad.forEach((entry) => {
        const player = this.player(db, entry.player_id);
        const price = entry.sale_price ?? 0;
        if (price > 0) {
          this.addTx(db, team, price, 'sale_reversal', `Squad cleared: ${player.ign} returned to the pool`, { playerId: player.id, reason: 'Team squad cleared by admin' });
        }
        entry.pool_status = 'pending';
        entry.team_id = null;
        entry.sale_price = null;
        entry.lot_order = nextOrder();
        entry.updated_at = iso();
      });
      this.log(db, 'team_cleared', `Cleared ${squad.length} player${squad.length === 1 ? '' : 's'} from ${team.name}`);
      this.audit(db, 'team_squad_cleared', 'team', `Cleared ${squad.length} player${squad.length === 1 ? '' : 's'} from ${team.name}`, team.id);
    }, { admin: true });
  }

  async deleteTeam(teamId: string) {
    this.mutate((db) => {
      const team = db.teams.find((t) => t.id === teamId);
      if (!team) throw new Error('Team not found.');
      if (db.teams.length <= 1) throw new Error('At least one team must remain in the auction.');
      if (db.lots.some((l) => ['scouting', 'bidding', 'paused'].includes(l.status) && l.leading_team_id === teamId)) {
        throw new Error('This team is leading the active lot. Settle or void the bid before deleting.');
      }
      db.pool.filter((p) => p.team_id === teamId).forEach((p) => {
        p.pool_status = 'pending';
        p.team_id = null;
        p.sale_price = null;
        p.updated_at = iso();
      });
      db.lots.forEach((l) => {
        if (l.leading_team_id === teamId) {
          l.leading_bid_id = null;
          l.leading_team_id = null;
          l.leading_leader_name = null;
        }
        if (l.sold_to_team_id === teamId) l.sold_to_team_id = null;
      });
      db.transactions = db.transactions.filter((t) => t.team_id !== teamId);
      db.bids = db.bids.filter((b) => b.team_id !== teamId);
      db.teams = db.teams.filter((t) => t.id !== teamId);
      db.leaders.filter((l) => l.team_id === teamId).forEach((l) => { l.team_id = null; });
      this.audit(db, 'team_deleted', 'team', `Deleted team ${team.name}`, teamId);
    }, { admin: true });
  }

  private upsertPlayerInDb(db: LocalDatabase, input: PlayerInput): Player {
    if (!input.full_name.trim() || !input.ign.trim()) throw new Error('Player name and in-game name are required.');
    const fields = {
      full_name: input.full_name.trim(),
      ign: input.ign.trim(),
      college: input.college.trim(),
      role: input.role,
      secondary_role: input.secondary_role || null,
      rank: input.rank.trim(),
      peak_rank: input.peak_rank?.trim() || undefined,
      main_agents: input.main_agents?.filter((a) => a.trim()).map((a) => a.trim()),
      tracker_url: (() => {
        const raw = input.tracker_url?.trim();
        if (!raw) return null;
        const clean = normalizeTrackerUrl(raw);
        if (!clean) throw new Error('Tracker link must be a valid HTTPS tracker.gg URL.');
        return clean;
      })(),
      kd: input.kd != null && Number.isFinite(Number(input.kd)) ? Number(input.kd) : null,
      photo_url: input.photo_url || null,
      bio: input.bio.trim(),
      contact_email: input.contact_email.trim(),
      contact_phone: input.contact_phone.trim(),
      is_active: input.is_active,
    };
    let player: Player;
    if (input.id) {
      const found = db.players.find((p) => p.id === input.id);
      if (!found) throw new Error('Player not found.');
      player = found;
      Object.assign(player, { ...fields, updated_at: iso() });
    } else {
      player = { id: uid('player'), ...fields, created_at: iso(), updated_at: iso() };
      db.players.push(player);
      const order = db.pool.reduce((m, p) => Math.max(m, p.lot_order), 0) + 1;
      const basePrice = Number.isFinite(Number(input.base_price)) ? Math.max(0, Number(input.base_price)) : 50;
      const lotOrder = input.lot_order != null && Number.isFinite(Number(input.lot_order)) ? Math.max(1, Math.round(Number(input.lot_order))) : order;
      db.pool.push({ id: uid('pool'), auction_id: db.auction.id, player_id: player.id, base_price: basePrice, lot_order: lotOrder, pool_status: 'pending', team_id: null, sale_price: null, created_at: iso(), updated_at: iso() });
    }
    return player;
  }

  async savePlayer(input: PlayerInput) {
    this.mutate((db) => {
      const player = this.upsertPlayerInDb(db, input);
      const entry = db.pool.find((p) => p.player_id === player.id);
      if (entry && input.auction_player_id) {
        const base = input.base_price ?? entry.base_price;
        if (entry.pool_status === 'active' || entry.pool_status === 'sold') {
          if (base !== entry.base_price) throw new Error('The base price cannot change while a player is active or sold.');
        } else {
          entry.base_price = Math.max(0, Number.isFinite(Number(base)) ? Number(base) : entry.base_price);
          if (input.lot_order != null && Number.isFinite(Number(input.lot_order))) {
            entry.lot_order = Math.max(1, Math.round(Number(input.lot_order)));
          }
          entry.updated_at = iso();
        }
      }
      this.audit(db, input.id ? 'player_updated' : 'player_created', 'player', `${input.id ? 'Updated' : 'Added'} player ${player.ign}`, player.id);
    }, { admin: true });
  }

  async deletePlayer(playerId: string) {
    this.mutate((db) => {
      const player = this.player(db, playerId);
      if (db.lots.some((l) => l.player_id === playerId && ['scouting', 'bidding', 'paused'].includes(l.status))) {
        throw new Error('Finish or cancel the active lot for this player before deleting.');
      }
      db.pool
        .filter((p) => p.player_id === playerId && p.pool_status === 'sold' && p.team_id && (p.sale_price ?? 0) > 0)
        .forEach((entry) => {
          const team = this.team(db, entry.team_id);
          if (team) {
            this.addTx(db, team, entry.sale_price!, 'sale_reversal', `Player deleted: ${player?.ign || 'Player'} removed`, {
              reason: 'Deleted player by admin',
            });
          }
        });
      const removedLotIds = new Set(db.lots.filter((l) => l.player_id === playerId).map((l) => l.id));
      db.bids = db.bids.filter((b) => !removedLotIds.has(b.lot_id));
      db.lots = db.lots.filter((l) => l.player_id !== playerId);
      db.players = db.players.filter((p) => p.id !== playerId);
      db.pool = db.pool.filter((p) => p.player_id !== playerId);
      this.audit(db, 'player_deleted', 'player', `Deleted player ${player?.ign || playerId}`, playerId);
    }, { admin: true });
  }

  async clearAllPlayers() {
    this.mutate((db) => {
      const count = db.players.length;
      db.players = [];
      db.pool = [];
      db.lots = [];
      db.bids = [];
      db.transactions = [];
      db.teams.forEach((t) => {
        t.budget_remaining = t.budget_total;
        t.updated_at = iso();
      });
      if (db.auction.status === 'live' || db.auction.status === 'completed') {
        db.auction.status = 'scheduled';
        db.auction.updated_at = iso();
      }
      this.log(db, 'players_cleared', `Cleared all ${count} players from the pool`);
      this.audit(db, 'players_cleared', 'player', `Cleared all ${count} players and reset the pool`);
    }, { admin: true });
  }

  async addPlayerToAuction(playerId: string, basePrice = 50) {
    this.mutate((db) => {
      if (db.pool.some((p) => p.player_id === playerId)) throw new Error('Player is already in this auction.');
      const player = db.players.find((p) => p.id === playerId);
      if (!player) throw new Error('Player not found.');
      db.pool.push({ id: uid('pool'), auction_id: db.auction.id, player_id: playerId, base_price: Math.max(0, basePrice), lot_order: db.pool.reduce((m, p) => Math.max(m, p.lot_order), 0) + 1, pool_status: 'pending', team_id: null, sale_price: null, created_at: iso(), updated_at: iso() });
      this.audit(db, 'player_added_to_auction', 'player', `Added ${player.ign} to the auction pool at base price ${basePrice}`, playerId);
    }, { admin: true });
  }

  async removePlayerFromAuction(auctionPlayerId: string) {
    this.mutate((db) => {
      const entry = db.pool.find((p) => p.id === auctionPlayerId);
      if (!entry) throw new Error('Pool entry not found.');
      if (!['pending', 'withdrawn'].includes(entry.pool_status)) throw new Error('Only pending or withdrawn players can be removed from the pool.');
      if (db.lots.some((l) => l.auction_player_id === auctionPlayerId)) throw new Error('This player has lot history. Withdraw them from the queue instead.');
      db.pool = db.pool.filter((p) => p.id !== auctionPlayerId);
      this.audit(db, 'player_removed_from_auction', 'player', `Removed ${this.player(db, entry.player_id).ign} from the auction pool`, entry.player_id);
    }, { admin: true });
  }

  async updatePoolEntry(auctionPlayerId: string, patch: { base_price?: number; lot_order?: number; pool_status?: PoolStatus }) {
    this.mutate((db) => {
      const entry = db.pool.find((p) => p.id === auctionPlayerId);
      if (!entry) throw new Error('Pool entry not found.');
      if (patch.base_price != null) { if (entry.pool_status === 'active' || entry.pool_status === 'sold') throw new Error('Base price is locked for active or sold players.'); entry.base_price = Math.max(0, patch.base_price); }
      if (patch.lot_order != null) entry.lot_order = Math.max(1, Math.round(patch.lot_order));
      if (patch.pool_status && patch.pool_status !== entry.pool_status) {
        const allowed: Record<string, PoolStatus[]> = { pending: ['withdrawn'], withdrawn: ['pending'], unsold: ['pending', 'withdrawn'], sold: [], active: [] };
        if (!allowed[entry.pool_status]?.includes(patch.pool_status)) throw new Error(`Cannot change status from ${entry.pool_status} to ${patch.pool_status}.`);
        entry.pool_status = patch.pool_status;
        if (patch.pool_status === 'pending') entry.lot_order = db.pool.reduce((m, p) => Math.max(m, p.lot_order), 0) + 1;
      }
      entry.updated_at = iso();
      this.audit(db, 'pool_updated', 'player', `Updated auction entry for ${this.player(db, entry.player_id).ign}`, entry.player_id);
    }, { admin: true });
  }

  async adminReauctionUnsold(auctionPlayerId: string) {
    this.mutate((db) => {
      const entry = db.pool.find((p) => p.id === auctionPlayerId);
      if (!entry || entry.pool_status !== 'unsold') throw new Error('Only an unsold player can return to the pool.');
      entry.pool_status = 'pending'; entry.lot_order = db.pool.reduce((m, p) => Math.max(m, p.lot_order), 0) + 1; entry.updated_at = iso();
      this.audit(db, 'player_reauctioned', 'player', `Returned ${this.player(db, entry.player_id).ign} to the queue for re-auction`, entry.player_id);
    }, { admin: true });
  }

  async randomizeQueue() {
    this.mutate((db) => {
      const pending = db.pool.filter((p) => p.pool_status === 'pending');
      for (let i = pending.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [pending[i], pending[j]] = [pending[j], pending[i]]; }
      const minOrder = Math.min(...db.pool.filter((p) => p.pool_status !== 'pending').map((p) => p.lot_order), 0) || 0;
      pending.forEach((p, idx) => { p.lot_order = minOrder + idx + 1; p.updated_at = iso(); });
      pending.sort((a, b) => a.lot_order - b.lot_order);
      const queue = pending.map((p) => p.id);
      const others = db.pool.filter((p) => p.pool_status !== 'pending').sort((a, b) => a.lot_order - b.lot_order);
      db.pool = [...others, ...queue.map((id) => pending.find((p) => p.id === id)!)];
      db.pool.forEach((p, i) => { p.lot_order = i + 1; });
      this.audit(db, 'queue_randomized', 'auction', 'Randomized the pending player queue');
    }, { admin: true });
  }

  async importPlayers(rows: ImportPlayerRow[]): Promise<number> {
    return this.mutate((db) => {
      let count = 0;
      for (const row of rows) {
        if (!row.full_name?.trim() && !row.ign?.trim()) continue;
        const roleKey = row.role?.trim().toLowerCase() as keyof typeof ROLE_LABELS;
        const role = ROLE_ORDER.includes(roleKey as never) ? roleKey as typeof ROLE_ORDER[number] : 'flex';
        const secKey = row.secondary_role?.trim().toLowerCase() as keyof typeof ROLE_LABELS;
        const secondary_role = ROLE_ORDER.includes(secKey as never) ? secKey as typeof ROLE_ORDER[number] : null;
        const agents = row.main_agents
          ? row.main_agents.split(/[;,/|]/).map((s) => s.trim()).filter(Boolean)
          : undefined;
        this.upsertPlayerInDb(db, {
          full_name: row.full_name?.trim() || row.ign.trim(),
          ign: row.ign?.trim() || row.full_name.trim(),
          college: row.college?.trim() || '',
          role,
          secondary_role,
          rank: row.rank?.trim() || 'Unranked',
          peak_rank: row.peak_rank?.trim() || undefined,
          main_agents: agents,
          tracker_url: normalizeTrackerUrl(row.tracker_url),
          kd: row.kd != null && Number.isFinite(Number(row.kd)) ? Number(row.kd) : null,
          photo_url: row.photo_url?.trim() || null,
          bio: row.bio?.trim() || '',
          contact_email: row.contact_email?.trim() || '',
          contact_phone: row.contact_phone?.trim() || '',
          is_active: true,
          base_price: row.base_price != null && Number.isFinite(Number(row.base_price)) && Number(row.base_price) >= 0
            ? Number(row.base_price)
            : basePriceForRank(row.rank?.trim() || 'Unranked', db.auction.rank_base_prices),
        });
        count += 1;
      }
      this.audit(db, 'players_imported', 'player', `Imported ${count} players from CSV`);
      return count;
    }, { admin: true });
  }

  async applyRankBasePrices(): Promise<number> {
    return this.mutate((db) => {
      let updated = 0;
      for (const entry of db.pool) {
        if (entry.pool_status === 'active' || entry.pool_status === 'sold') continue;
        const player = db.players.find((p) => p.id === entry.player_id);
        if (!player) continue;
        const nextPrice = basePriceForRank(player.rank, db.auction.rank_base_prices);
        if (entry.base_price !== nextPrice) {
          entry.base_price = nextPrice;
          entry.updated_at = iso();
          updated += 1;
        }
      }
      this.audit(db, 'rank_prices_applied', 'player', `Applied rank base prices to ${updated} pool entries`);
      return updated;
    }, { admin: true });
  }

  async saveLeader(input: LeaderInput) {
    this.mutate((db) => {
      const email = input.email.trim().toLowerCase();
      if (!email || !email.includes('@')) throw new Error('A valid email is required.');
      if (!input.display_name.trim()) throw new Error('Leader name is required.');
      if (input.team_id) {
        const team = this.team(db, input.team_id);
        if (!team) throw new Error('Team not found.');
        if (input.status === 'active' && db.leaders.some((l) => l.team_id === input.team_id && l.status === 'active' && l.id !== input.id)) {
          // Multiple leaders are allowed per team as co-managers; keep this explicit in the UI.
        }
      }
      if (input.id) {
        const leader = db.leaders.find((l) => l.id === input.id);
        if (!leader) throw new Error('Leader not found.');
        const oldEmail = leader.email;
        if (email !== oldEmail && db.leaders.some((l) => l.email === email && l.id !== leader.id)) throw new Error('That email is already used by another leader.');
        const oldCred = db.credentials[oldEmail];
        Object.assign(leader, {
          email,
          display_name: input.display_name.trim(),
          phone: input.phone.trim(),
          college: input.college.trim(),
          photo_url: input.photo_url !== undefined ? (input.photo_url || null) : (leader.photo_url ?? null),
          ign: input.ign !== undefined ? (input.ign?.trim() || null) : (leader.ign ?? null),
          role: input.role !== undefined ? (input.role || null) : (leader.role ?? null),
          secondary_role: input.secondary_role !== undefined ? (input.secondary_role || null) : (leader.secondary_role ?? null),
          rank: input.rank !== undefined ? input.rank.trim() : (leader.rank ?? ''),
          peak_rank: input.peak_rank !== undefined ? input.peak_rank.trim() : (leader.peak_rank ?? ''),
          main_agents: input.main_agents !== undefined ? input.main_agents.map((a) => a.trim()).filter(Boolean) : (leader.main_agents ?? []),
          kd: input.kd !== undefined ? (input.kd != null && Number.isFinite(Number(input.kd)) ? Number(input.kd) : null) : (leader.kd ?? null),
          tracker_url: input.tracker_url !== undefined ? normalizeTrackerUrl(input.tracker_url) : (leader.tracker_url ?? null),
          bio: input.bio !== undefined ? input.bio.trim() : (leader.bio ?? ''),
          status: input.status,
          team_id: input.team_id,
          updated_at: iso(),
        });
        if (oldCred) {
          delete db.credentials[oldEmail];
          const newCred = { ...oldCred, email, leader_id: leader.id };
          if (input.password) {
            if (input.password.length < 6) throw new Error('Password must be at least 6 characters.');
            const salt = makeSalt();
            newCred.salt = salt;
            newCred.password_hash = hashPassword(input.password, salt);
            delete newCred.password;
          }
          db.credentials[email] = newCred;
        } else if (input.password) {
          if (input.password.length < 6) throw new Error('Password must be at least 6 characters.');
          const salt = makeSalt();
          db.credentials[email] = {
            user_id: leader.user_id || uid('user-leader'),
            email,
            salt,
            password_hash: hashPassword(input.password, salt),
            role: 'leader',
            leader_id: leader.id,
          };
        }
        if (email !== oldEmail && db.sessions) {
          for (const sess of Object.values(db.sessions)) {
            if (sess.email === oldEmail) sess.email = email;
          }
        }
        this.audit(db, 'leader_updated', 'leader', `Updated leader ${leader.display_name}`);
      } else {
        if (db.leaders.some((l) => l.email === email) || db.credentials[email]) throw new Error('That email is already used by another leader.');
        if (!input.password || input.password.length < 6) throw new Error('Set a temporary password of at least 6 characters.');
        const leader: Leader = {
          id: uid('leader'),
          user_id: uid('user-leader'),
          email,
          display_name: input.display_name.trim(),
          phone: input.phone.trim(),
          college: input.college.trim(),
          photo_url: input.photo_url || null,
          ign: input.ign?.trim() || null,
          role: input.role || null,
          secondary_role: input.secondary_role || null,
          rank: input.rank?.trim() || '',
          peak_rank: input.peak_rank?.trim() || '',
          main_agents: input.main_agents ? input.main_agents.map((a) => a.trim()).filter(Boolean) : [],
          kd: input.kd != null && Number.isFinite(Number(input.kd)) ? Number(input.kd) : null,
          tracker_url: normalizeTrackerUrl(input.tracker_url),
          bio: input.bio?.trim() || '',
          status: input.status,
          team_id: input.team_id,
          created_at: iso(),
          updated_at: iso(),
        };
        db.leaders.push(leader);
        db.credentials[email] = { user_id: leader.user_id!, email, password: input.password, role: 'leader', leader_id: leader.id };
        this.audit(db, 'leader_created', 'leader', `Created leader account for ${leader.display_name}`, leader.id);
      }
    }, { admin: true });
  }

  async importLeaders(rows: ImportLeaderRow[]): Promise<number> {
    return this.mutate((db) => {
      let count = 0;
      for (const row of rows) {
        const email = row.email?.trim().toLowerCase();
        if (!email || !email.includes('@')) continue;
        const displayName = row.display_name?.trim() || email.split('@')[0];
        const teamKey = row.team?.trim().toLowerCase();
        const matchedTeam = teamKey
          ? db.teams.find((t) =>
              t.id.toLowerCase() === teamKey
              || t.short_name.toLowerCase() === teamKey
              || t.name.toLowerCase() === teamKey)
          : undefined;
        const roleKey = (row.role || '').trim().toLowerCase();
        const role = ROLE_ORDER.includes(roleKey as PlayerRole) ? (roleKey as PlayerRole) : undefined;
        const secKey = (row.secondary_role || '').trim().toLowerCase();
        const secondaryRole = ROLE_ORDER.includes(secKey as PlayerRole) ? (secKey as PlayerRole) : undefined;
        const mainAgents = row.main_agents
          ? row.main_agents.split(/[;,/|]/).map((s) => s.trim()).filter(Boolean)
          : undefined;
        const kdVal = row.kd != null && Number.isFinite(Number(row.kd)) ? Number(row.kd) : undefined;
        const existing = db.leaders.find((l) => l.email === email);
        if (existing) {
          existing.display_name = displayName;
          if (row.phone !== undefined) existing.phone = row.phone.trim();
          if (row.college !== undefined) existing.college = row.college.trim();
          if (row.photo_url !== undefined) existing.photo_url = row.photo_url.trim() || null;
          if (row.ign !== undefined) existing.ign = row.ign.trim() || null;
          if (role !== undefined) existing.role = role;
          if (secondaryRole !== undefined) existing.secondary_role = secondaryRole;
          if (row.rank !== undefined) existing.rank = row.rank.trim();
          if (row.peak_rank !== undefined) existing.peak_rank = row.peak_rank.trim();
          if (mainAgents !== undefined) existing.main_agents = mainAgents;
          if (kdVal !== undefined) existing.kd = kdVal;
          if (row.tracker_url !== undefined) existing.tracker_url = normalizeTrackerUrl(row.tracker_url);
          if (row.bio !== undefined) existing.bio = row.bio.trim();
          if (row.status) existing.status = row.status;
          if (matchedTeam) existing.team_id = matchedTeam.id;
          existing.updated_at = iso();
          if (row.password && row.password.length >= 6 && db.credentials[email]) {
            const salt = makeSalt();
            db.credentials[email].salt = salt;
            db.credentials[email].password_hash = hashPassword(row.password, salt);
            delete db.credentials[email].password;
          }
        } else {
          const password = row.password && row.password.length >= 6 ? row.password : 'leader123';
          const leader: Leader = {
            id: uid('leader'),
            user_id: uid('user-leader'),
            email,
            display_name: displayName,
            phone: row.phone?.trim() || '',
            college: row.college?.trim() || '',
            photo_url: row.photo_url?.trim() || null,
            ign: row.ign?.trim() || null,
            role: role ?? null,
            secondary_role: secondaryRole ?? null,
            rank: row.rank?.trim() || '',
            peak_rank: row.peak_rank?.trim() || '',
            main_agents: mainAgents ?? [],
            kd: kdVal ?? null,
            tracker_url: normalizeTrackerUrl(row.tracker_url),
            bio: row.bio?.trim() || '',
            status: row.status || 'active',
            team_id: matchedTeam?.id || null,
            created_at: iso(),
            updated_at: iso(),
          };
          db.leaders.push(leader);
          db.credentials[email] = {
            user_id: leader.user_id!,
            email,
            password,
            role: 'leader',
            leader_id: leader.id,
          };
        }
        count += 1;
      }
      this.audit(db, 'leaders_imported', 'leader', `Imported ${count} leaders from CSV`);
      return count;
    }, { admin: true });
  }

  async deleteLeader(leaderId: string) {
    this.mutate((db) => {
      const leader = db.leaders.find((l) => l.id === leaderId);
      if (!leader) throw new Error('Leader not found.');
      if (db.bids.some((b) => b.leader_id === leaderId)) throw new Error('This leader has bid history. Suspend the account instead.');
      delete db.credentials[leader.email];
      db.leaders = db.leaders.filter((l) => l.id !== leaderId);
      if (db.sessions) {
        for (const [tok, sess] of Object.entries(db.sessions)) {
          if (sess.email === leader.email) delete db.sessions[tok];
        }
      }
      this.audit(db, 'leader_deleted', 'leader', `Deleted leader ${leader.display_name}`, leaderId);
    }, { admin: true });
  }

  async clearAllLeaders() {
    this.mutate((db) => {
      const count = db.leaders.length;
      for (const leader of db.leaders) {
        delete db.credentials[leader.email];
      }
      for (const [email, cred] of Object.entries(db.credentials)) {
        if (cred.role === 'leader') {
          delete db.credentials[email];
          if (db.sessions) {
            for (const [tok, sess] of Object.entries(db.sessions)) {
              if (sess.email === email) delete db.sessions[tok];
            }
          }
        }
      }
      db.leaders = [];
      this.audit(db, 'leaders_cleared', 'leader', `Cleared all ${count} leader accounts`);
    }, { admin: true });
  }

  async adminAdjustBudget(teamId: string, delta: number, reason: string) {
    this.mutate((db) => {
      const team = this.team(db, teamId);
      if (!team) throw new Error('Team not found.');
      const amount = money(delta);
      if (!amount) throw new Error('Enter a non-zero adjustment.');
      if (!reason.trim()) throw new Error('A reason is required for every budget adjustment.');
      this.addTx(db, team, amount, 'adjustment', `Budget adjustment · ${reason.trim()}`, { reason: reason.trim() });
      this.audit(db, 'budget_adjusted', 'team', `${amount > 0 ? 'Credited' : 'Debited'} ${Math.abs(amount)} credits ${amount > 0 ? 'to' : 'from'} ${team.name}. Reason: ${reason.trim()}`, teamId);
    }, { admin: true });
  }

  async adminReverseTransaction(transactionId: string, reason: string) {
    this.mutate((db) => {
      const tx = db.transactions.find((t) => t.id === transactionId);
      if (!tx) throw new Error('Transaction not found.');
      if (!reason.trim()) throw new Error('A reason is required to reverse a transaction.');
      if (tx.type === 'sale_reversal' || tx.type === 'correction') throw new Error('This entry is already a reversal or correction.');
      if (db.transactions.some((t) => t.reverses_transaction_id === tx.id)) throw new Error('This transaction has already been reversed.');
      const team = this.team(db, tx.team_id);
      if (!team) throw new Error('Team not found.');
      if (tx.type === 'sale' || tx.type === 'manual_sale') {
        const entry = tx.player_id ? db.pool.find((p) => p.player_id === tx.player_id && p.team_id === team.id) : null;
        if (!entry) throw new Error('This player is no longer assigned to that team.');
        entry.pool_status = 'unsold'; entry.team_id = null; entry.sale_price = null; entry.updated_at = iso();
        const lot = tx.lot_id ? db.lots.find((l) => l.id === tx.lot_id) : null;
        if (lot) { lot.status = 'cancelled'; lot.closed_reason = 'sale_reversed'; lot.next_advance_at = null; lot.updated_at = iso(); db.bids.filter((b) => b.lot_id === lot.id && ['leading', 'winning'].includes(b.status)).forEach((b) => { b.status = 'voided'; b.voided_at = iso(); b.void_reason = `Sale reversed: ${reason.trim()}`; }); }
        this.addTx(db, team, -tx.amount, 'sale_reversal', `Reversal: ${tx.description}`, { playerId: tx.player_id, lotId: tx.lot_id, bidId: tx.bid_id, reason: reason.trim(), reverses: tx.id });
        this.log(db, 'sale_reversed', `A completed sale was reversed by the auction desk · ${reason.trim()}`, { lot_id: tx.lot_id, team_id: team.id, player_id: tx.player_id });
        this.audit(db, 'sale_reversed', 'transaction', `Reversed sale: ${tx.description}. Reason: ${reason.trim()}`, tx.id);
      } else {
        this.addTx(db, team, -tx.amount, 'correction', `Correction: ${tx.description}`, { reason: reason.trim(), reverses: tx.id });
        this.audit(db, 'transaction_reversed', 'transaction', `Reversed ledger entry: ${tx.description}. Reason: ${reason.trim()}`, tx.id);
      }
    }, { admin: true });
  }

  async adminAssignPlayer(auctionPlayerId: string, teamId: string, price: number, reason: string) {
    this.mutate((db) => {
      const entry = db.pool.find((p) => p.id === auctionPlayerId);
      if (!entry) throw new Error('Player is not in this auction.');
      if (!['pending', 'unsold', 'withdrawn'].includes(entry.pool_status)) throw new Error('Only a pending, unsold or withdrawn player can be assigned directly.');
      const team = this.team(db, teamId);
      if (!team) throw new Error('Team not found.');
      if (!reason.trim()) throw new Error('A reason is required for a manual assignment.');
      const amount = money(price);
      if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter a valid sale price.');
      if (amount > team.budget_remaining) throw new Error('Team does not have enough remaining budget. Adjust the budget first.');
      const player = this.player(db, entry.player_id);
      const error = bidConstraintError(db.auction, team, this.poolViews(db), player.id);
      if (error) throw new Error(error);
      const now = iso();
      const lotNo = db.lots.reduce((m, l) => Math.max(m, l.lot_number), 0) + 1;
      const lot: Lot = {
        id: uid('lot'), auction_id: db.auction.id, auction_player_id: entry.id, player_id: player.id, lot_number: lotNo, status: 'sold', opening_price: entry.base_price,
        current_bid: amount, leading_team_id: team.id, leading_bid_id: null, leading_leader_name: 'Manual assignment', starts_at: now, ends_at: now, paused_remaining_ms: null, paused_at: null,
        sold_price: amount, sold_to_team_id: team.id, closed_at: now, closed_reason: 'admin_assign', next_advance_at: null, bid_count: 0, version: 1, created_at: now, updated_at: now,
      };
      db.lots.push(lot);
      entry.pool_status = 'sold'; entry.team_id = team.id; entry.sale_price = amount; entry.updated_at = now;
      this.addTx(db, team, -amount, 'manual_sale', `${player.ign} assigned to ${team.name}`, { playerId: player.id, lotId: lot.id, reason: reason.trim() });
      this.log(db, 'lot_sold', `${player.ign} assigned to ${team.name} for ${amount} credits`, { lot_id: lot.id, team_id: team.id, player_id: player.id, metadata: { amount, player_id: player.id, team_id: team.id } });
      this.audit(db, 'player_assigned', 'player', `Assigned ${player.ign} to ${team.name} for ${amount} credits. Reason: ${reason.trim()}`, player.id);
    }, { admin: true });
  }
}

export { teamRequirementIssues, squadPlayers, effectiveMaxSquad };
