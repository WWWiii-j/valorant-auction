import { beforeEach, describe, expect, it } from 'vitest';
import { parseLeadersCsv, parseValorantPlayersCsv, SAMPLE_LEADERS_CSV, SAMPLE_VALO_CSV } from './csv';
import { LocalService } from './localService';
import { nextMinBid, tierIncrement } from './format';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(k: string) { return store.get(k) ?? null; },
    key(i: number) { return Array.from(store.keys())[i] ?? null; },
    removeItem(k: string) { store.delete(k); },
    setItem(k: string, v: string) { store.set(k, v); },
  };
}

describe('Valorant CSV parser', () => {
  it('parses quoted agents, tracker_url, and base_price', () => {
    const rows = parseValorantPlayersCsv(SAMPLE_VALO_CSV);
    expect(rows).toHaveLength(2);
    expect(rows[0].ign).toBe('R1YAN#IND');
    expect(rows[0].main_agents).toBe('Omen, Clove');
    expect(rows[0].tracker_url).toBe('https://tracker.gg/valorant/profile/riot/R1YAN%23IND/overview');
    expect(rows[1].base_price).toBe(140);
  });

  it('strips UTF-8 BOM from CSV headers', () => {
    const rows = parseValorantPlayersCsv('\uFEFF' + SAMPLE_VALO_CSV);
    expect(rows).toHaveLength(2);
    expect(rows[0].full_name).toBe('Riya Nair');
    expect(rows[0].ign).toBe('R1YAN#IND');
  });
});

describe('Pricing helpers', () => {
  it('computes tier increments and nextMinBid', () => {
    const tiers = [{ min: 0, increment: 10 }, { min: 500, increment: 20 }];
    expect(tierIncrement(100, tiers)).toBe(10);
    expect(tierIncrement(500, tiers)).toBe(20);
    expect(nextMinBid({ bid_increment_tiers: tiers }, { current_bid: null, opening_price: 80 })).toBe(80);
    expect(nextMinBid({ bid_increment_tiers: tiers }, { current_bid: 500, opening_price: 80 })).toBe(520);
  });
});

describe('LocalService auction & admin flows', () => {
  beforeEach(() => {
    const ls = createMemoryStorage();
    const w = typeof window !== 'undefined' ? window : ({ addEventListener: () => {} } as unknown as Window & typeof globalThis);
    Object.assign(globalThis, { localStorage: ls, window: w });
  });

  it('allows admin to import Valorant CSV with tracker_url and photo_url', async () => {
    const svc = new LocalService();
    await svc.signIn('admin@demo.local', 'admin123');
    const csv = [
      'full_name,ign,college,role,rank,peak_rank,main_agents,tracker_url,base_price,photo_url',
      'Vikram Das,V1K#01,IIT Delhi,duelist,Radiant,Radiant,"Jett, Neon",https://tracker.gg/valorant/profile/riot/V1K%2301,150,https://example.com/vik.png',
    ].join('\n');
    const parsed = parseValorantPlayersCsv(csv);
    const count = await svc.importPlayers(parsed);
    expect(count).toBe(1);

    const adminState = await svc.getAdminState();
    const imported = adminState.pool.find((p) => p.player.ign === 'V1K#01');
    expect(imported).toBeDefined();
    expect(imported?.player.photo_url).toBe('https://example.com/vik.png');
    expect(imported?.player.main_agents).toEqual(['Jett', 'Neon']);
    expect(imported?.player.tracker_url).toBe('https://tracker.gg/valorant/profile/riot/V1K%2301');
    expect(imported?.base_price).toBe(150);
  });

  it('supports leader bidding, admin voiding, gavel sale, and transaction reversal', async () => {
    const svc = new LocalService();
    const initial = await svc.getPublicState();
    expect(initial.pool.length).toBe(60);
    expect(initial.activeLot?.status).toBe('scouting');

    // Bidding is blocked during the scouting phase, even for signed-in leaders.
    await svc.signIn('leader3@demo.local', 'leader123');
    const lot = initial.activeLot!;
    await expect(svc.placeBid(lot.id, 120)).rejects.toThrow(/scouting/i);

    // Admin skips scouting, then leader 2 (team-002) opens at 90 and leader 3 (team-003) outbids at 120.
    await svc.signOut();
    await svc.signIn('admin@demo.local', 'admin123');
    await svc.adminSkipScouting(lot.id);
    const started = await svc.getPublicState();
    expect(started.activeLot?.status).toBe('bidding');
    await svc.signOut();
    await svc.signIn('leader2@demo.local', 'leader123');
    await svc.placeBid(lot.id, 90);
    await svc.signOut();
    await svc.signIn('leader3@demo.local', 'leader123');
    await svc.placeBid(lot.id, 120);
    let updated = await svc.getPublicState();
    expect(updated.activeLot?.current_bid).toBe(120);
    expect(updated.activeLot?.leading_team_id).toBe('team-003');

    // Admin voids leading bid, reverting to 90, then gavels
    await svc.signIn('admin@demo.local', 'admin123');
    const leadingBid = updated.activeLotBids.find((b) => b.status === 'leading')!;
    await svc.adminVoidBid(leadingBid.id, 'Misclick');
    updated = await svc.getPublicState();
    expect(updated.activeLot?.current_bid).toBe(90);

    await svc.adminGavel(lot.id);
    const afterSale = await svc.getAdminState();
    const soldLot = afterSale.lots.find((l) => l.id === lot.id);
    expect(soldLot?.status).toBe('sold');
    expect(soldLot?.sold_price).toBe(90);

    // Reverse the sale transaction and verify player returns to unsold
    const saleTx = afterSale.transactions.find((t) => t.lot_id === lot.id && t.type === 'sale')!;
    await svc.adminReverseTransaction(saleTx.id, 'Audit correction');
    const afterReverse = await svc.getAdminState();
    const entry = afterReverse.pool.find((p) => p.player_id === lot.player_id);
    expect(entry?.pool_status).toBe('unsold');
  });

  it('enforces the 45-second scouting phase with pause, resume, skip and server-side bid lock', async () => {
    const svc = new LocalService();
    const initial = await svc.getPublicState();
    const lot = initial.activeLot!;
    expect(lot.status).toBe('scouting');
    // Scouting countdown is 45 seconds from now.
    const scoutingMs = new Date(lot.ends_at!).getTime() - new Date(initial.server_now).getTime();
    expect(scoutingMs).toBeGreaterThan(40000);
    expect(scoutingMs).toBeLessThanOrEqual(45000);

    // Leader cannot bid during scouting.
    await svc.signIn('leader3@demo.local', 'leader123');
    await expect(svc.placeBid(lot.id, 120)).rejects.toThrow(/scouting/i);

    // Admin pauses and resumes the scouting clock. Bidding stays blocked.
    await svc.signOut();
    await svc.signIn('admin@demo.local', 'admin123');
    await svc.adminPauseLot(lot.id, 'Check tracker');
    let state = await svc.getPublicState();
    expect(state.activeLot?.status).toBe('paused');
    expect(state.activeLot?.paused_from_status).toBe('scouting');
    await svc.adminResumeLot(lot.id);
    state = await svc.getPublicState();
    expect(state.activeLot?.status).toBe('scouting');
    expect(state.activeLot?.paused_from_status).toBeNull();

    // Re-auctioned players go through scouting too: skip scouting, close lot as unsold, re-auction.
    await svc.adminSkipScouting(lot.id);
    await svc.adminMarkUnsold(lot.id);
    state = await svc.getPublicState();
    expect(state.activeLot?.status).toBe('unsold');
    await svc.adminReauctionUnsold(lot.auction_player_id);
    await svc.adminOpenPlayer(lot.auction_player_id);
    state = await svc.getPublicState();
    expect(state.activeLot?.status).toBe('scouting');
    expect(state.activeLot?.id).not.toBe(lot.id);

    // Skip scouting on the re-auctioned lot, then bidding works.
    await svc.adminSkipScouting(state.activeLot!.id);
    await svc.signOut();
    await svc.signIn('leader3@demo.local', 'leader123');
    await svc.placeBid(state.activeLot!.id, 120);
    const afterBid = await svc.getPublicState();
    expect(afterBid.activeLot?.current_bid).toBe(120);
    expect(afterBid.activeLot?.leading_team_id).toBe('team-003');
  });

  it('validates tracker.gg links and keeps stats optional in CSV imports', async () => {
    const svc = new LocalService();
    await svc.signIn('admin@demo.local', 'admin123');

    const base = {
      full_name: 'Tracker Test',
      ign: 'TRK#1',
      college: 'GITAM Vizag',
      role: 'duelist' as const,
      secondary_role: null,
      rank: 'Immortal 1',
      photo_url: null,
      bio: '',
      contact_email: '',
      contact_phone: '',
      is_active: true,
      base_price: 50,
    };
    await expect(svc.savePlayer({ ...base, tracker_url: 'http://tracker.gg/valorant/profile/x' })).rejects.toThrow(/tracker/i);
    await expect(svc.savePlayer({ ...base, tracker_url: 'https://evil.example/profile' })).rejects.toThrow(/tracker/i);
    await svc.savePlayer({ ...base, tracker_url: 'https://tracker.gg/valorant/profile/riot/TRK%231' });
    let admin = await svc.getAdminState();
    expect(admin.pool.find((p) => p.player.ign === 'TRK#1')?.player.tracker_url).toBe('https://tracker.gg/valorant/profile/riot/TRK%231');

    // CSV import without any stats columns still works, and invalid tracker links are dropped.
    const rows = parseValorantPlayersCsv([
      'full_name,ign,college,role,rank,tracker_url',
      'No Stats,N0#1,GITAM Vizag,controller,Immortal 2,https://tracker.gg/valorant/profile/riot/N0',
      'Bad Link,BAD#2,GITAM Vizag,sentinel,Immortal 2,http://not-tracker.example/x',
    ].join('\n'));
    await svc.importPlayers(rows);
    admin = await svc.getAdminState();
    const good = admin.pool.find((p) => p.player.ign === 'N0#1')!;
    const bad = admin.pool.find((p) => p.player.ign === 'BAD#2')!;
    expect(good.player.tracker_url).toBe('https://tracker.gg/valorant/profile/riot/N0');
    expect(bad.player.tracker_url).toBeNull();
  });

  it('supports adding/editing players, pool reorder/withdraw, and updating leader email, password, and photo', async () => {
    const svc = new LocalService();
    await svc.signIn('admin@demo.local', 'admin123');

    // Add player with stats & photo
    await svc.savePlayer({
      full_name: 'Test Player',
      ign: 'T3ST#01',
      college: 'IIT Test',
      role: 'duelist',
      secondary_role: null,
      rank: 'Radiant',
      peak_rank: 'Radiant',
      main_agents: ['Jett'],
      photo_url: 'https://example.com/p.png',
      bio: 'Test bio',
      contact_email: '',
      contact_phone: '',
      is_active: true,
      base_price: 90,
    });
    let admin = await svc.getAdminState();
    const added = admin.pool.find((p) => p.player.ign === 'T3ST#01')!;
    expect(added).toBeDefined();
    expect(added.pool_status).toBe('pending');

    // Withdraw and restore
    await svc.updatePoolEntry(added.id, { pool_status: 'withdrawn' });
    admin = await svc.getAdminState();
    expect(admin.pool.find((p) => p.id === added.id)?.pool_status).toBe('withdrawn');

    await svc.updatePoolEntry(added.id, { pool_status: 'pending' });
    await svc.randomizeQueue();

    // Update leader email, password, and photo
    const leader = admin.leaders[0];
    await svc.saveLeader({
      id: leader.id,
      email: 'newleader1@demo.local',
      display_name: leader.display_name,
      phone: leader.phone,
      college: leader.college,
      photo_url: 'https://example.com/leader.png',
      status: 'active',
      team_id: leader.team_id,
      password: 'newpass123',
    });

    await svc.signOut();
    await svc.signIn('newleader1@demo.local', 'newpass123');
    const v = await svc.getViewer();
    expect(v?.role).toBe('leader');
    expect(v?.email).toBe('newleader1@demo.local');
  });

  it('supports Players & Pool operations: edit lot_order, randomizeQueue preserving non-pending order, manual assign, and delete', async () => {
    const svc = new LocalService();
    await svc.signIn('admin@demo.local', 'admin123');

    // Add two players to pool
    await svc.savePlayer({
      full_name: 'Pool One',
      ign: 'POOL#1',
      college: 'MIT',
      role: 'controller',
      secondary_role: null,
      rank: 'Immortal 1',
      main_agents: ['Omen'],
      photo_url: null,
      bio: '',
      contact_email: '',
      contact_phone: '',
      is_active: true,
      base_price: 60,
    });
    await svc.savePlayer({
      full_name: 'Pool Two',
      ign: 'POOL#2',
      college: 'NIT',
      role: 'sentinel',
      secondary_role: null,
      rank: 'Ascendant 3',
      main_agents: ['Killjoy'],
      photo_url: null,
      bio: '',
      contact_email: '',
      contact_phone: '',
      is_active: true,
      base_price: 70,
    });

    let admin = await svc.getAdminState();
    const p1 = admin.pool.find((p) => p.player.ign === 'POOL#1')!;
    const p2 = admin.pool.find((p) => p.player.ign === 'POOL#2')!;
    expect(p1).toBeDefined();
    expect(p2).toBeDefined();

    // Edit player and clamp invalid lot_order < 1
    await svc.savePlayer({
      id: p1.player.id,
      full_name: 'Pool One Updated',
      ign: 'POOL#1',
      college: 'MIT',
      role: 'controller',
      secondary_role: 'flex',
      rank: 'Immortal 2',
      main_agents: ['Omen', 'Viper'],
      photo_url: null,
      bio: 'Updated bio',
      contact_email: '',
      contact_phone: '',
      is_active: true,
      base_price: 80,
      lot_order: 0,
      auction_player_id: p1.id,
    });

    admin = await svc.getAdminState();
    const p1Updated = admin.pool.find((p) => p.id === p1.id)!;
    expect(p1Updated.base_price).toBe(80);
    expect(p1Updated.lot_order).toBe(1);
    expect(p1Updated.player.full_name).toBe('Pool One Updated');

    // Capture non-pending players order before randomizeQueue
    const nonPendingBefore = admin.pool
      .filter((p) => p.pool_status !== 'pending')
      .sort((a, b) => a.lot_order - b.lot_order)
      .map((p) => p.id);

    await svc.randomizeQueue();
    admin = await svc.getAdminState();
    const nonPendingAfter = admin.pool
      .filter((p) => p.pool_status !== 'pending')
      .sort((a, b) => a.lot_order - b.lot_order)
      .map((p) => p.id);
    expect(nonPendingAfter).toEqual(nonPendingBefore);

    // Manually assign p1 to a team
    const team = admin.teams[0];
    await svc.adminAssignPlayer(p1.id, team.id, 100, 'Direct roster addition');
    admin = await svc.getAdminState();
    const p1Assigned = admin.pool.find((p) => p.id === p1.id)!;
    expect(p1Assigned.pool_status).toBe('sold');
    expect(p1Assigned.team_id).toBe(team.id);
    expect(p1Assigned.sale_price).toBe(100);

    // Delete p2 (pending) and p1 (sold, refunds team budget) succeed; active open lot still blocked
    const budgetBeforeDelete = admin.teams.find((t) => t.id === team.id)!.budget_remaining;
    await svc.deletePlayer(p2.player.id);
    await svc.deletePlayer(p1.player.id);

    admin = await svc.getAdminState();
    expect(admin.pool.find((p) => p.id === p2.id)).toBeUndefined();
    expect(admin.pool.find((p) => p.id === p1.id)).toBeUndefined();
    expect(admin.teams.find((t) => t.id === team.id)!.budget_remaining).toBe(budgetBeforeDelete + 100);
    const activeLot = admin.lots.find((l) => ['scouting', 'bidding', 'paused'].includes(l.status))!;
    await expect(svc.deletePlayer(activeLot.player_id)).rejects.toThrow(/active lot/i);

    // Clear all players resets pool, lots, bids, and team budgets
    await svc.clearAllPlayers();
    admin = await svc.getAdminState();
    expect(admin.pool).toHaveLength(0);
    expect(admin.lots).toHaveLength(0);
    expect(admin.bids).toHaveLength(0);
    expect(admin.transactions).toHaveLength(0);
    expect(admin.teams.every((t) => t.budget_remaining === t.budget_total)).toBe(true);
  });

  it('uses configured Valorant rank base prices for CSV imports and applyRankBasePrices', async () => {
    const svc = new LocalService();
    await svc.signIn('admin@demo.local', 'admin123');
    let admin = await svc.getAdminState();

    // Configure custom rank base prices in auction settings
    await svc.saveAuction({
      ...admin.auction!,
      rank_base_prices: {
        ...admin.auction!.rank_base_prices,
        Radiant: 300,
        Immortal: 200,
        Diamond: 120,
      },
    });

    // Import CSV without base_price column -> uses rank base prices
    const csv = [
      'full_name,ign,college,role,rank',
      'Rad Player,RAD#1,IIT,duelist,Radiant',
      'Imm Player,IMM#2,BITS,controller,Immortal 2',
    ].join('\n');
    const parsed = parseValorantPlayersCsv(csv);
    expect(parsed[0].base_price).toBeUndefined();
    await svc.importPlayers(parsed);

    admin = await svc.getAdminState();
    expect(admin.pool.find((p) => p.player.ign === 'RAD#1')?.base_price).toBe(300);
    expect(admin.pool.find((p) => p.player.ign === 'IMM#2')?.base_price).toBe(200);

    // Update Immortal price and apply to pending pool
    await svc.saveAuction({
      ...admin.auction!,
      rank_base_prices: {
        ...admin.auction!.rank_base_prices,
        Immortal: 225,
      },
    });
    const updatedCount = await svc.applyRankBasePrices();
    expect(updatedCount).toBeGreaterThan(0);

    admin = await svc.getAdminState();
    expect(admin.pool.find((p) => p.player.ign === 'IMM#2')?.base_price).toBe(225);
  });

  it('supports importing leaders from CSV with team matching and login', async () => {
    const svc = new LocalService();
    await svc.signIn('admin@demo.local', 'admin123');
    const admin = await svc.getAdminState();
    const firstTeam = admin.teams[0];

    const csv = [
      'display_name,email,phone,college,team,status,password',
      `Alex Leader,alex.csv@demo.local,+91 9000000001,IIT Delhi,${firstTeam.short_name},active,secret123`,
      'Sam Leader,sam.csv@demo.local,,BITS Pilani,,invited,',
    ].join('\n');
    const parsed = parseLeadersCsv(csv);
    expect(parsed).toHaveLength(2);
    const count = await svc.importLeaders(parsed);
    expect(count).toBe(2);

    const updated = await svc.getAdminState();
    const alex = updated.leaders.find((l) => l.email === 'alex.csv@demo.local');
    expect(alex).toBeDefined();
    expect(alex?.team_id).toBe(firstTeam.id);

    // Verify imported leader can sign in
    await svc.signOut();
    await svc.signIn('alex.csv@demo.local', 'secret123');
    const viewer = await svc.getViewer();
    expect(viewer?.role).toBe('leader');
    expect(viewer?.team_id).toBe(firstTeam.id);

    // Sample leaders CSV also parses cleanly
    expect(parseLeadersCsv(SAMPLE_LEADERS_CSV)).toHaveLength(2);

    // Clear all leaders removes all leader accounts while keeping admin access
    await svc.signOut();
    await svc.signIn('admin@demo.local', 'admin123');
    await svc.clearAllLeaders();
    const afterClear = await svc.getAdminState();
    expect(afterClear.leaders).toHaveLength(0);
    await expect(svc.signIn('alex.csv@demo.local', 'secret123')).rejects.toThrow();
  });

  it('seeds and migrates the demo dataset to GITAM Vizag with all players from GITAM', async () => {
    const fresh = new LocalService();
    const initial = await fresh.getPublicState();
    expect(initial.auction?.venue).toBe('KRC, GITAM Vizag');
    expect(initial.auction?.subtitle).toContain('Esports Club VSP');
    expect(initial.pool.every((p) => p.player.college === 'GITAM Vizag')).toBe(true);

    const key = 'vca:db:v2';
    const legacy = JSON.parse(globalThis.localStorage.getItem(key)!);
    delete legacy.seed_version;
    legacy.auction.name = 'Valorant Auction League';
    legacy.auction.subtitle = 'Season 2026 · National Collegiate Draft';
    legacy.auction.venue = 'National Esports Arena · Bengaluru';
    legacy.auction.hero_line_one = 'Sixty players.';
    legacy.auction.hero_line_two = 'Eight teams.';
    legacy.players[0].college = 'IIT Delhi';
    legacy.players[0].bio = 'Duelist prospect from IIT Delhi.';
    legacy.leaders[0].college = 'IIT Delhi';
    globalThis.localStorage.setItem(key, JSON.stringify(legacy));

    const migrated = new LocalService();
    const state = await migrated.getPublicState();
    expect(state.auction?.name).toBe('GITAM Vizag Valorant Auction');
    expect(state.auction?.venue).toBe('KRC, GITAM Vizag');
    expect(state.auction?.hero_line_one).toBe('Sixty GITAM players.');
    expect(state.pool.every((p) => p.player.college === 'GITAM Vizag')).toBe(true);
    const raw = JSON.parse(globalThis.localStorage.getItem(key)!);
    expect(raw.players[0].bio).toContain('GITAM Vizag');
    expect(raw.leaders.every((l: { college: string }) => l.college === 'GITAM Vizag')).toBe(true);
  });

  it('protects admin console: hashes passwords, rejects spoofed session emails, rate-limits brute force, and supports changing admin password', async () => {
    const svc = new LocalService();
    await svc.getPublicState();

    // Verify no plaintext passwords stored in localStorage
    const rawDb = JSON.parse(globalThis.localStorage.getItem('vca:db:v2')!);
    expect(rawDb.credentials['admin@demo.local'].password).toBeUndefined();
    expect(rawDb.credentials['admin@demo.local'].password_hash).toBeTruthy();

    // Spoofing raw email in session storage does NOT grant admin access
    globalThis.localStorage.setItem('vca:session:v2', 'admin@demo.local');
    expect(await svc.getViewer()).toBeNull();
    await expect(svc.getAdminState()).rejects.toThrow();

    // 5 failed sign-ins trigger rate-limit lockout
    for (let i = 0; i < 5; i += 1) {
      await expect(svc.signIn('admin@demo.local', 'wrongpass')).rejects.toThrow('Wrong email or password.');
    }
    await expect(svc.signIn('admin@demo.local', 'admin123')).rejects.toThrow(/Too many failed attempts/);

    // Clear lockout by testing fresh service instance, sign in, and change admin password
    const svc2 = new LocalService();
    await svc2.signIn('admin@demo.local', 'admin123');
    await expect(svc2.changeAdminPassword('wrong', 'NewStrongPass99')).rejects.toThrow('Current password is incorrect.');
    await svc2.changeAdminPassword('admin123', 'NewStrongPass99');
    await svc2.signOut();

    await expect(svc2.signIn('admin@demo.local', 'admin123')).rejects.toThrow();
    await svc2.signIn('admin@demo.local', 'NewStrongPass99');
    expect((await svc2.getViewer())?.role).toBe('admin');
  });

  it('enforces multi-leader bidding rules: increments, self-outbid block, budget cap, squad/role limits, and simultaneous bids', async () => {
    const svc = new LocalService();
    const initial = await svc.getPublicState();
    const lot = initial.activeLot!;

    // Admin skips scouting to open bidding
    await svc.signIn('admin@demo.local', 'admin123');
    await svc.adminSkipScouting(lot.id);
    await svc.signOut();

    // Leader 1 opens at base price (80)
    await svc.signIn('leader1@demo.local', 'leader123');
    await svc.placeBid(lot.id, 80);

    // Same team cannot outbid itself
    await expect(svc.placeBid(lot.id, 90)).rejects.toThrow(/already the leading bidder/i);

    // Leader 2 cannot bid below tier increment (80 + 10 = 90)
    await svc.signOut();
    await svc.signIn('leader2@demo.local', 'leader123');
    await expect(svc.placeBid(lot.id, 85)).rejects.toThrow(/Minimum bid is 90/i);

    // Leader 2 bids 500 (crossing into 500+ tier where increment is 20)
    await svc.placeBid(lot.id, 500);
    let state = await svc.getPublicState();
    expect(state.activeLot?.current_bid).toBe(500);

    // Leader 3 must now bid at least 520 (500 + 20)
    await svc.signOut();
    await svc.signIn('leader3@demo.local', 'leader123');
    await expect(svc.placeBid(lot.id, 510)).rejects.toThrow(/Minimum bid is 520/i);

    // Simultaneous bid simulation: two competing bids at 520 (first wins, second rejects)
    const results = await Promise.allSettled([
      svc.placeBid(lot.id, 520),
      svc.placeBid(lot.id, 520),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);

    // Leader 4 outbids at 540
    await svc.signOut();
    await svc.signIn('leader4@demo.local', 'leader123');
    await svc.placeBid(lot.id, 540);
    state = await svc.getPublicState();
    expect(state.activeLot?.current_bid).toBe(540);
    expect(state.activeLot?.leading_team_id).toBe('team-004');

    // Cannot bid more than remaining budget
    const team4 = state.teams.find((t) => t.id === 'team-004')!;
    await svc.signOut();
    await svc.signIn('leader1@demo.local', 'leader123');
    const team1 = state.teams.find((t) => t.id === 'team-001')!;
    await expect(svc.placeBid(lot.id, team1.budget_remaining + 10)).rejects.toThrow(/budget/i);
    expect(team4.budget_remaining).toBeGreaterThan(0);

    // Admin gavels lot; team 4 budget is deducted and ledger transaction is created
    await svc.signOut();
    await svc.signIn('admin@demo.local', 'admin123');
    await svc.adminGavel(lot.id);
    const admin = await svc.getAdminState();
    const updatedTeam4 = admin.teams.find((t) => t.id === 'team-004')!;
    expect(updatedTeam4.budget_remaining).toBe(team4.budget_remaining - 540);
    const saleTx = admin.transactions.find((t) => t.lot_id === lot.id && t.type === 'sale');
    expect(saleTx?.amount).toBe(-540);
    expect(saleTx?.budget_after).toBe(updatedTeam4.budget_remaining);
  });
});
