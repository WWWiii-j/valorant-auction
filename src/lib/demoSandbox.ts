import {
  basePriceForRank,
  SCOUTING_SECONDS,
  type Auction,
  type AuctionPlayer,
  type AuctionPlayerView,
  type Bid,
  type Lot,
  type PublicState,
  type Viewer,
} from '../types';
import {
  bidConstraintError,
  computeExtendedEndsAt,
  nextMinBid,
  tierIncrement,
} from './format';
import { createSeedDatabase, type LocalDatabase } from './seed';

const nowMs = () => Date.now();
const iso = (ms = nowMs()) => new Date(ms).toISOString();
const uid = (prefix: string) => `${prefix}-demo-${crypto.randomUUID()}`;
const money = (n: number) => Math.round(n * 100) / 100;

/**
 * Purely in-memory demo auction sandbox.
 * Uses fresh demo teams, players, and leaders from `createSeedDatabase()` while
 * inheriting base prices, increment tiers, budgets, and timers from the real
 * auction config. Never writes to Supabase or localStorage.
 */
export class DemoAuctionSandbox {
  private db: LocalDatabase | null = null;
  private timer: number | null = null;
  private paused = false;
  private sessionId = '';
  private seq = 0;
  private onChange: () => void;

  constructor(onChange: () => void) {
    this.onChange = onChange;
  }

  isRunning(): boolean {
    return this.db !== null;
  }

  isPaused(): boolean {
    return this.db !== null && this.paused;
  }

  private clearTimer() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  start(realAuction: Auction) {
    this.clearTimer();
    const demo = createSeedDatabase();

    demo.auction = {
      ...demo.auction,
      name: 'DEMO AUCTION · SANDBOX',
      status: 'live',
      currency_symbol: realAuction.currency_symbol,
      budget_total: realAuction.budget_total,
      min_squad_size: realAuction.min_squad_size,
      max_squad_size: realAuction.max_squad_size,
      bid_timer_seconds: realAuction.bid_timer_seconds,
      bid_extension_seconds: realAuction.bid_extension_seconds,
      late_bid_window_seconds: realAuction.late_bid_window_seconds,
      late_extension_seconds: realAuction.late_extension_seconds,
      auto_advance: true,
      sold_display_seconds: realAuction.sold_display_seconds,
      unsold_display_seconds: realAuction.unsold_display_seconds,
      bid_increment_tiers: realAuction.bid_increment_tiers.map((t) => ({ ...t })),
      rank_base_prices: realAuction.rank_base_prices ? { ...realAuction.rank_base_prices } : demo.auction.rank_base_prices,
      updated_at: iso(),
    };

    demo.teams.forEach((team) => {
      team.budget_total = realAuction.budget_total;
      team.budget_remaining = realAuction.budget_total;
      team.updated_at = iso();
    });

    demo.lots = [];
    demo.bids = [];
    demo.transactions = [];
    demo.activity = [];
    demo.pool.forEach((entry) => {
      const player = demo.players.find((p) => p.id === entry.player_id);
      entry.base_price = player ? basePriceForRank(player.rank, realAuction.rank_base_prices) : entry.base_price;
      entry.pool_status = 'pending';
      entry.team_id = null;
      entry.sale_price = null;
      entry.updated_at = iso();
    });

    this.log(demo, 'auction_started', 'Demo sandbox started — using separate demo teams & players with your Admin Console prices & increment tiers.');
    this.advance(demo);
    this.db = demo;
    this.paused = false;
    this.sessionId = uid('sess');
    this.seq = 1;
    this.onChange();

    this.timer = window.setInterval(() => {
      if (!this.step()) this.clearTimer();
    }, 1200);
  }

  pause() {
    const db = this.db;
    if (!db || this.paused) return;
    this.paused = true;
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
    this.seq += 1;
    this.onChange();
  }

  resume() {
    const db = this.db;
    if (!db || !this.paused) return;
    this.paused = false;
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
    this.seq += 1;
    this.onChange();
  }

  stop() {
    this.clearTimer();
    this.paused = false;
    this.sessionId = '';
    this.seq = 0;
    if (this.db !== null) {
      this.db = null;
      this.onChange();
    }
  }

  private poolViews(db: LocalDatabase): AuctionPlayerView[] {
    return db.pool
      .map((entry) => {
        const player = db.players.find((p) => p.id === entry.player_id);
        return player ? { ...entry, player } : null;
      })
      .filter((x): x is AuctionPlayerView => Boolean(x))
      .sort((a, b) => a.lot_order - b.lot_order);
  }

  private log(db: LocalDatabase, type: string, message: string, extra: { lot_id?: string; team_id?: string; player_id?: string } = {}) {
    db.activity.unshift({
      id: uid('evt'),
      auction_id: db.auction.id,
      lot_id: extra.lot_id ?? null,
      team_id: extra.team_id ?? null,
      player_id: extra.player_id ?? null,
      type,
      message,
      metadata: {},
      created_at: iso(),
    });
    db.activity = db.activity.slice(0, 120);
  }

  private openActiveLot(db: LocalDatabase): Lot | null {
    return db.lots.find((l) => l.status === 'scouting' || l.status === 'bidding' || l.status === 'paused') || null;
  }

  private latestLot(db: LocalDatabase): Lot | null {
    return [...db.lots].sort((a, b) => b.lot_number - a.lot_number)[0] || null;
  }

  private openLot(db: LocalDatabase, entry: AuctionPlayer) {
    const now = nowMs();
    const lotNo = db.lots.reduce((m, l) => Math.max(m, l.lot_number), 0) + 1;
    const lot: Lot = {
      id: uid('lot'),
      auction_id: db.auction.id,
      auction_player_id: entry.id,
      player_id: entry.player_id,
      lot_number: lotNo,
      status: 'scouting',
      opening_price: entry.base_price,
      current_bid: null,
      leading_team_id: null,
      leading_bid_id: null,
      leading_leader_name: null,
      starts_at: iso(now),
      ends_at: iso(now + SCOUTING_SECONDS * 1000),
      paused_remaining_ms: null,
      paused_at: null,
      paused_from_status: null,
      sold_price: null,
      sold_to_team_id: null,
      closed_at: null,
      closed_reason: null,
      next_advance_at: null,
      bid_count: 0,
      version: 1,
      created_at: iso(now),
      updated_at: iso(now),
    };
    db.lots.push(lot);
    entry.pool_status = 'active';
    entry.team_id = null;
    entry.sale_price = null;
    entry.updated_at = iso(now);
    const player = db.players.find((p) => p.id === entry.player_id);
    this.log(db, 'lot_opened', `${player?.ign || 'Player'} is on the block · scouting started · base ${entry.base_price}`, { lot_id: lot.id, player_id: entry.player_id });
  }

  private startBidding(db: LocalDatabase, lot: Lot) {
    const now = nowMs();
    lot.status = 'bidding';
    lot.starts_at = iso(now);
    lot.ends_at = iso(now + db.auction.bid_timer_seconds * 1000);
    lot.version += 1;
    lot.updated_at = iso(now);
    const player = db.players.find((p) => p.id === lot.player_id);
    this.log(db, 'scouting_ended', `Bidding open for ${player?.ign || 'Player'}.`, { lot_id: lot.id, player_id: lot.player_id });
  }

  private settle(db: LocalDatabase, lot: Lot) {
    const now = nowMs();
    const entry = db.pool.find((p) => p.id === lot.auction_player_id);
    if (!entry) return;
    const player = db.players.find((p) => p.id === entry.player_id);
    const team = db.teams.find((t) => t.id === lot.leading_team_id);
    const price = lot.current_bid;
    lot.ends_at = iso(now);
    lot.closed_at = iso(now);
    lot.closed_reason = 'timer';
    lot.updated_at = iso(now);
    lot.next_advance_at = iso(now + (team ? db.auction.sold_display_seconds : db.auction.unsold_display_seconds) * 1000);
    if (team && price != null && lot.leading_bid_id) {
      lot.status = 'sold';
      lot.sold_price = price;
      lot.sold_to_team_id = team.id;
      const bid = db.bids.find((b) => b.id === lot.leading_bid_id);
      if (bid) bid.status = 'winning';
      entry.pool_status = 'sold';
      entry.team_id = team.id;
      entry.sale_price = price;
      team.budget_remaining = money(team.budget_remaining - price);
      this.log(db, 'lot_sold', `${player?.ign || 'Player'} sold to ${team.name} for ${price}`, { lot_id: lot.id, team_id: team.id, player_id: entry.player_id });
    } else {
      lot.status = 'unsold';
      entry.pool_status = 'unsold';
      this.log(db, 'lot_unsold', `${player?.ign || 'Player'} went unsold`, { lot_id: lot.id, player_id: entry.player_id });
    }
    entry.updated_at = iso(now);
  }

  private advance(db: LocalDatabase) {
    const next = db.pool
      .filter((p) => p.pool_status === 'pending')
      .sort((a, b) => a.lot_order - b.lot_order)[0];
    if (next) {
      this.openLot(db, next);
    } else {
      db.auction.status = 'completed';
      this.log(db, 'auction_completed', 'Demo auction complete — all lots closed.');
    }
  }

  step(): boolean {
    const db = this.db;
    if (!db) return false;
    if (this.paused) {
      // Keep emitting fresh heartbeats so late joiners and remote viewers stay locked in sync.
      this.seq += 1;
      this.onChange();
      return true;
    }
    let changed = false;
    const now = nowMs();

    const activeLot = this.openActiveLot(db);
    if (activeLot?.status === 'bidding' && activeLot.ends_at && now >= new Date(activeLot.ends_at).getTime()) {
      this.settle(db, activeLot);
      changed = true;
    } else if (activeLot?.status === 'scouting') {
      const startedMs = new Date(activeLot.starts_at).getTime();
      if (now - startedMs >= 2600) {
        this.startBidding(db, activeLot);
        changed = true;
      }
    } else if (activeLot?.status === 'bidding') {
      const endsMs = activeLot.ends_at ? new Date(activeLot.ends_at).getTime() : now + 10000;
      const msLeft = endsMs - now;
      if (msLeft > 1200) {
        const seed = (activeLot.lot_number * 37 + db.auction.season.length * 13) % 10;
        const targetBids = seed === 0 ? 0 : 2 + (seed % 5);
        if (activeLot.bid_count < targetBids) {
          const minBid = nextMinBid(db.auction, activeLot);
          const views = this.poolViews(db);
          const eligible = db.teams.filter((t) => (
            t.is_active
            && t.id !== activeLot.leading_team_id
            && t.budget_remaining >= minBid
            && !bidConstraintError(db.auction, t, views, activeLot.player_id)
          ));
          const snipeMode = (activeLot.bid_count === targetBids - 1) && (activeLot.lot_number % 2 === 0);
          const shouldBidNow = snipeMode ? msLeft <= 4600 : msLeft <= 9500 || activeLot.bid_count === 0;
          if (eligible.length > 0 && shouldBidNow) {
            const pick = eligible[Math.floor(Math.random() * eligible.length)];
            const leader = db.leaders.find((l) => l.team_id === pick.id && l.status === 'active');
            const configuredStep = tierIncrement(minBid, db.auction.bid_increment_tiers);
            const jump = activeLot.current_bid != null && Math.random() < 0.25 && pick.budget_remaining >= minBid + configuredStep ? 1 : 0;
            const amount = Math.min(pick.budget_remaining, minBid + configuredStep * jump);
            const player = db.players.find((p) => p.id === activeLot.player_id);

            db.bids.filter((b) => b.lot_id === activeLot.id && b.status === 'leading').forEach((b) => { b.status = 'outbid'; });
            const bid: Bid = {
              id: uid('bid'),
              auction_id: db.auction.id,
              lot_id: activeLot.id,
              team_id: pick.id,
              amount: money(amount),
              leader_id: leader?.id ?? null,
              placed_by_name: leader?.display_name || `${pick.short_name} Captain`,
              placed_by_role: 'leader',
              status: 'leading',
              created_at: iso(now),
              voided_at: null,
              void_reason: null,
            };
            db.bids.push(bid);
            const baseEnds = activeLot.ends_at ? new Date(activeLot.ends_at).getTime() : now + db.auction.bid_timer_seconds * 1000;
            activeLot.ends_at = iso(computeExtendedEndsAt(baseEnds, now, db.auction));
            activeLot.current_bid = bid.amount;
            activeLot.leading_team_id = pick.id;
            activeLot.leading_bid_id = bid.id;
            activeLot.leading_leader_name = bid.placed_by_name;
            activeLot.bid_count = db.bids.filter((b) => b.lot_id === activeLot.id && b.status !== 'voided').length;
            activeLot.version += 1;
            activeLot.updated_at = iso(now);
            this.log(db, 'bid_placed', `${pick.name} bid ${bid.amount} for ${player?.ign || 'Player'}`, { lot_id: activeLot.id, team_id: pick.id, player_id: activeLot.player_id });
            changed = true;
          }
        }
      }
    } else if (!activeLot && db.auction.status === 'live') {
      const latest = this.latestLot(db);
      if (!latest?.next_advance_at || now >= new Date(latest.next_advance_at).getTime()) {
        if (latest) latest.next_advance_at = null;
        this.advance(db);
        changed = true;
      }
    }

    if (changed) {
      db.auction.updated_at = iso(now);
    }
    // Always advance seq and emit on every 1.2s tick so admin & leader clocks stay tightly synced.
    this.seq += 1;
    this.onChange();
    return db.auction.status === 'live';
  }

  /**
   * Compact snapshot optimized for Realtime Broadcast (strips PII/unused timestamps
   * and caps activity events so payloads stay tiny and never get dropped).
   */
  getBroadcastState(): PublicState | null {
    const db = this.db;
    if (!db) return null;
    const latest = this.latestLot(db);
    const activeLot = db.auction.status === 'live' && latest && latest.status !== 'cancelled' ? latest : null;
    const pool = this.poolViews(db).map((entry) => ({
      ...entry,
      player: {
        ...entry.player,
        contact_email: '',
        contact_phone: '',
        bio: '',
      },
    }));
    return {
      auction: db.auction,
      teams: [...db.teams].sort((a, b) => a.sort_order - b.sort_order),
      pool,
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
          bio: '',
          team_id: l.team_id,
          status: l.status,
        })),
      activeLot,
      activeLotBids: activeLot
        ? db.bids
            .filter((b) => b.lot_id === activeLot.id)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, 15)
        : [],
      recentLots: [...db.lots].sort((a, b) => b.lot_number - a.lot_number).slice(0, 12),
      activity: db.activity.slice(0, 20).map((e) => ({ ...e, metadata: {} })),
      viewer: null,
      server_now: iso(),
      mode: 'supabase',
      is_demo: true,
      demo_session_id: this.sessionId,
      demo_seq: this.seq,
    };
  }

  getPublicState(viewer: Viewer | null, mode: 'local' | 'supabase'): PublicState | null {
    const db = this.db;
    if (!db) return null;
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
      activeLotBids: activeLot
        ? db.bids.filter((b) => b.lot_id === activeLot.id).sort((a, b) => b.created_at.localeCompare(a.created_at))
        : [],
      recentLots: [...db.lots].sort((a, b) => b.lot_number - a.lot_number).slice(0, 12),
      activity: db.activity.slice(0, 80),
      viewer,
      server_now: iso(),
      mode,
      is_demo: true,
      demo_session_id: this.sessionId,
      demo_seq: this.seq,
    };
  }
}
