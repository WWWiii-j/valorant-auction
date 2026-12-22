import type {
  ActivityEvent, Auction, AuctionPlayer, Bid, Leader, Lot, Player, Team, Transaction, PlayerRole,
} from '../types';
import { ROLE_ORDER } from '../types';

export interface LocalDatabase {
  auction: Auction;
  teams: Team[];
  players: Player[];
  pool: AuctionPlayer[];
  lots: Lot[];
  bids: Bid[];
  transactions: Transaction[];
  activity: ActivityEvent[];
  leaders: Leader[];
  audit: import('../types').AuditEntry[];
  credentials: Record<string, {
    user_id: string;
    email: string;
    password?: string;
    password_hash?: string;
    salt?: string;
    role: 'admin' | 'leader';
    leader_id?: string;
  }>;
  sessions?: Record<string, { email: string; created_at: string }>;
}

const PLAYER_NAMES: [string, string, string, string][] = [
  ['Aarav Mehta', 'AARAV', 'IIT Delhi', 'Radiant'],
  ['Rohan Iyer', 'ROH4N', 'BITS Pilani', 'Immortal 3'],
  ['Kabir Nair', 'KAB1R', 'VIT Vellore', 'Immortal 3'],
  ['Ishaan Verma', 'ISHXN', 'NIT Trichy', 'Immortal 2'],
  ['Aditya Rao', 'AD1TYA', 'SRM KTR', 'Immortal 3'],
  ['Vihaan Shah', 'VIH4AN', 'IIT Bombay', 'Radiant'],
  ['Arjun Kapoor', 'ARJXN', 'Manipal MIT', 'Immortal 2'],
  ['Dev Malhotra', 'D3V', 'DTU Delhi', 'Immortal 3'],
  ['Krishna Reddy', 'KR1SH', 'IIIT Hyderabad', 'Radiant'],
  ['Yash Joshi', 'Y4SH', 'COEP Pune', 'Immortal 2'],
  ['Neel Bhatt', 'NE3L', 'NIT Surathkal', 'Immortal 3'],
  ['Veer Singh', 'V3ER', 'Thapar Patiala', 'Immortal 2'],
  ['Ananya Das', 'ANXNYA', 'Jadavpur University', 'Immortal 3'],
  ['Diya Menon', 'D1YA', 'Ashoka University', 'Immortal 2'],
  ['Saanvi Kulkarni', 'SA4NVI', 'COEP Pune', 'Immortal 3'],
  ['Myra Shetty', 'MYR4', 'RVCE Bengaluru', 'Immortal 1'],
  ['Riya Chatterjee', 'R1YA', 'IIEST Shibpur', 'Immortal 2'],
  ['Kiara Gill', 'K1ARA', 'LPU Punjab', 'Immortal 3'],
  ['Tanvi Deshmukh', 'T4NVI', 'VNIT Nagpur', 'Immortal 2'],
  ['Aisha Khan', 'A1SHA', 'Jamia Millia', 'Immortal 3'],
  ['Siddharth Bose', 'S1D', 'IIT Kharagpur', 'Radiant'],
  ['Nikhil Pillai', 'N1KHIL', 'NIT Calicut', 'Immortal 3'],
  ['Rudra Pratap', 'RUDRA', 'IIT Roorkee', 'Immortal 2'],
  ['Om Prakash', '0MP', 'NIT Rourkela', 'Immortal 3'],
  ['Harsh Vardhan', 'H4RSH', 'IIIT Delhi', 'Immortal 2'],
  ['Pranav Kulkarni', 'PR4NAV', 'MIT WPU', 'Radiant'],
  ['Abhinav Jain', 'ABH1', 'MNIT Jaipur', 'Immortal 3'],
  ['Ritvik Sharma', 'R1TV1K', 'PEC Chandigarh', 'Immortal 2'],
  ['Sarthak Patil', 'S4RTHAK', 'VJTI Mumbai', 'Immortal 3'],
  ['Aryan Chauhan', '4RYAN', 'NSUT Delhi', 'Immortal 2'],
  ['Meera Krishnan', 'ME3RA', 'PSG Tech', 'Immortal 3'],
  ['Nandini Rao', 'N4NDINI', 'IIIT Bangalore', 'Radiant'],
  ['Ira Bhatia', '1RA', 'Ashoka University', 'Immortal 2'],
  ['Tara Nair', 'T4RA', 'Christ University', 'Immortal 3'],
  ['Sara Fernandes', 'S4RA', 'BITS Goa', 'Immortal 2'],
  ['Nyra Patel', 'NYRA', 'DAIICT Gandhinagar', 'Immortal 3'],
  ['Anvi Gupta', '4NVI', 'IIT Kanpur', 'Immortal 1'],
  ['Mira Sen', 'M1RA', 'Jadavpur University', 'Immortal 3'],
  ['Rhea Kapoor', 'RH3A', 'Symbiosis Pune', 'Immortal 2'],
  ['Zoya Ahmed', 'Z0YA', 'Aligarh Muslim University', 'Immortal 3'],
  ['Vivaan Chawla', 'V1VAAN', 'IIT Guwahati', 'Radiant'],
  ['Reyansh Gupta', 'R3Y', 'IIIT Allahabad', 'Immortal 3'],
  ['Kiaan Oberoi', 'K1AAN', 'Chandigarh University', 'Immortal 2'],
  ['Shaurya Rathore', 'SH4URYA', 'NIT Warangal', 'Immortal 3'],
  ['Ayaan Qureshi', '4YAAN', 'AMU Aligarh', 'Immortal 2'],
  ['Dhruv Bansal', 'DHRUV', 'IIT BHU', 'Immortal 3'],
  ['Ranbir Sethi', 'R4NBIR', 'SRM Chennai', 'Immortal 2'],
  ['Kunal Bajaj', 'KUN4L', 'NMIMS Mumbai', 'Immortal 3'],
  ['Aarush Tiwari', '4ARUSH', 'IIIT Gwalior', 'Immortal 2'],
  ['Lakshya Yadav', 'L4KSHYA', 'NIT Kurukshetra', 'Radiant'],
  ['Riyaan Mirza', 'R1YAAN', 'Jamia Millia', 'Immortal 3'],
  ['Advait Kulkarni', '4DVAIT', 'IIT Madras', 'Immortal 2'],
  ['Aryan Bhatia', '4RY4N', 'IIIT Pune', 'Immortal 3'],
  ['Samar Ali', 'S4MAR', 'Aligarh Muslim University', 'Immortal 2'],
  ['Tejas Shetty', 'T3JAS', 'NIT Surathkal', 'Immortal 3'],
  ['Gaurav Rawat', 'G4URAV', 'Graphic Era Dehradun', 'Immortal 2'],
  ['Mihir Soni', 'M1HIR', 'DAIICT Gandhinagar', 'Immortal 3'],
  ['Aryan Gill', '4RY', 'LPU Punjab', 'Immortal 2'],
  ['Raghav Dua', 'R4GHAV', 'IIT Mandi', 'Immortal 3'],
  ['Nakul Joshi', 'N4KUL', 'VNIT Nagpur', 'Immortal 2'],
];

const TEAM_SEEDS: [string, string, string, string][] = [
  ['Team Inferno', 'INF', '#E15F03', '#14110F'],
  ['Nova Core', 'NVA', '#F28316', '#14110F'],
  ['Ascent Five', 'ASC', '#D7D7D7', '#14110F'],
  ['Cypher Guard', 'CYG', '#26211F', '#D7D7D7'],
  ['Radiant Rivals', 'RAD', '#E15F03', '#D7D7D7'],
  ['Split Seconds', 'SPL', '#F28316', '#26211F'],
  ['Breeze Academy', 'BRZ', '#D7D7D7', '#26211F'],
  ['Haven United', 'HVN', '#26211F', '#F28316'],
];

const COLLEGE_COACHES = ['Coach Vikram', 'Coach Neha', 'Coach Arif', 'Coach Ritu', 'Coach Dev', 'Coach Sara', 'Coach Manav', 'Coach Ira'];

const iso = (d: Date) => d.toISOString();
const uid = (prefix: string, i: number) => `${prefix}-${String(i).padStart(3, '0')}`;

export function createSeedDatabase(): LocalDatabase {
  const now = new Date();
  const createdAt = iso(new Date(now.getTime() - 86400000));
  const auctionId = 'auction-demo';
  const auction: Auction = {
    id: auctionId,
    name: 'Valorant Auction League',
    subtitle: 'Season 2026 · National Collegiate Draft',
    description: 'Sixty college VALORANT players are up for grabs. Eight university teams want them. It all happens at one table.',
    hero_line_one: 'Sixty players.',
    hero_line_two: 'Eight teams.',
    hero_line_three: 'Who gets who?',
    registration_url: '',
    venue: 'National Esports Arena · Bengaluru',
    season: '2026',
    status: 'live',
    is_public: true,
    scheduled_start_at: iso(new Date(now.getTime() - 3600000)),
    currency_symbol: 'CR',
    budget_total: 1000,
    min_squad_size: 5,
    max_squad_size: 8,
    bid_timer_seconds: 15,
    bid_extension_seconds: 3,
    late_bid_window_seconds: 2,
    late_extension_seconds: 4,
    sold_display_seconds: 6,
    unsold_display_seconds: 3,
    auto_advance: true,
    auto_start: true,
    allow_leader_bids: true,
    bid_increment_tiers: [
      { min: 0, increment: 10 },
      { min: 500, increment: 20 },
      { min: 900, increment: 25 },
    ],
    role_limits: {
      duelist: { min: 1, max: 2 },
      controller: { min: 1, max: 2 },
      initiator: { min: 1, max: 2 },
      sentinel: { min: 1, max: 2 },
      flex: { min: 0, max: 2 },
    },
    created_at: createdAt,
    updated_at: iso(now),
  };

  const teams: Team[] = TEAM_SEEDS.map(([name, short, primary, secondary], i) => ({
    id: uid('team', i + 1),
    auction_id: auctionId,
    name,
    short_name: short,
    primary_color: primary,
    secondary_color: secondary,
    logo_url: null,
    budget_total: 1000,
    budget_remaining: 1000,
    min_squad_size: null,
    max_squad_size: null,
    sort_order: i + 1,
    is_active: true,
    created_at: createdAt,
    updated_at: iso(now),
  }));

  const ROLE_AGENTS: Record<PlayerRole, string[][]> = {
    duelist: [['Jett', 'Raze'], ['Reyna', 'Jett'], ['Neon', 'Raze'], ['Yoru', 'Iso']],
    controller: [['Omen', 'Clove'], ['Brimstone', 'Viper'], ['Astra', 'Omen'], ['Harbor', 'Viper']],
    initiator: [['Sova', 'Fade'], ['Skye', 'Breach'], ['Gekko', 'KAY/O'], ['Sova', 'Tejo']],
    sentinel: [['Killjoy', 'Cypher'], ['Cypher', 'Chamber'], ['Sage', 'Vyse'], ['Deadlock', 'Killjoy']],
    flex: [['KAY/O', 'Omen'], ['Clove', 'Gekko'], ['Viper', 'Skye'], ['Chamber', 'Jett']],
  };

  const players: Player[] = PLAYER_NAMES.map(([fullName, ign, college, rank], i) => {
    const role = ROLE_ORDER[i % ROLE_ORDER.length];
    const isRadiant = rank === 'Radiant';
    const agentPair = ROLE_AGENTS[role][i % ROLE_AGENTS[role].length];
    return {
      id: uid('player', i + 1),
      full_name: fullName,
      ign,
      college,
      role,
      secondary_role: i % 4 === 0 ? 'flex' : null,
      rank,
      peak_rank: isRadiant ? 'Radiant' : 'Immortal 3',
      main_agents: agentPair,
      tracker_url: null,
      stats: {
        acs: (isRadiant ? 245 : 205) + ((i * 11) % 45),
        kd: Number(((isRadiant ? 1.22 : 1.04) + ((i * 7) % 28) / 100).toFixed(2)),
        hs_pct: 22 + ((i * 3) % 14),
        win_pct: 52 + ((i * 5) % 16),
        adr: (isRadiant ? 158 : 136) + ((i * 9) % 28),
        kast_pct: 71 + ((i * 3) % 12),
        matches: 45 + ((i * 13) % 90),
      },
      photo_url: null,
      bio: `${ROLE_ORDER[i % ROLE_ORDER.length]} prospect from ${college}. Known for calm mid-round calls and sharp mechanics.`,
      contact_email: `${ign.toLowerCase()}@college.example`,
      contact_phone: `+91 98${String(10000000 + i * 137).slice(0, 8)}`,
      is_active: true,
      created_at: createdAt,
      updated_at: iso(now),
    };
  });

  const pool: AuctionPlayer[] = players.map((player, i) => ({
    id: uid('pool', i + 1),
    auction_id: auctionId,
    player_id: player.id,
    base_price: 50 + (i % 6) * 20,
    lot_order: i + 1,
    pool_status: 'pending',
    team_id: null,
    sale_price: null,
    created_at: createdAt,
    updated_at: iso(now),
  }));

  const lots: Lot[] = [];
  const bids: Bid[] = [];
  const transactions: Transaction[] = [];
  const activity: ActivityEvent[] = [];
  let txCount = 0;

  const soldPlan: { poolIdx: number; teamIdx: number; price: number }[] = [
    { poolIdx: 0, teamIdx: 0, price: 140 },
    { poolIdx: 1, teamIdx: 1, price: 120 },
    { poolIdx: 5, teamIdx: 2, price: 160 },
    { poolIdx: 6, teamIdx: 3, price: 110 },
    { poolIdx: 8, teamIdx: 4, price: 130 },
    { poolIdx: 12, teamIdx: 5, price: 90 },
    { poolIdx: 14, teamIdx: 0, price: 80 },
  ];

  const pushTx = (team: Team, amount: number, type: Transaction['type'], description: string, playerId: string | null, when: string) => {
    const budgetBefore = team.budget_remaining;
    team.budget_remaining += amount;
    txCount += 1;
    transactions.push({
      id: uid('tx', txCount),
      auction_id: auctionId,
      team_id: team.id,
      lot_id: null,
      player_id: playerId,
      bid_id: null,
      type,
      amount,
      budget_before: budgetBefore,
      budget_after: team.budget_remaining,
      description,
      reason: '',
      created_by_name: 'Auction Desk',
      reverses_transaction_id: null,
      created_at: when,
    });
  };

  // Six completed lots plus one unsold lot before the live lot.
  soldPlan.slice(0, 6).forEach((item, lotIdx) => {
    const when = iso(new Date(now.getTime() - (7 - lotIdx) * 180000));
    const poolRow = pool[item.poolIdx];
    const team = teams[item.teamIdx];
    const player = players[item.poolIdx];
    const lot: Lot = {
      id: uid('lot', lotIdx + 1),
      auction_id: auctionId,
      auction_player_id: poolRow.id,
      player_id: player.id,
      lot_number: lotIdx + 1,
      status: 'sold',
      opening_price: poolRow.base_price,
      current_bid: item.price,
      leading_team_id: team.id,
      leading_bid_id: null,
      leading_leader_name: COLLEGE_COACHES[item.teamIdx],
      starts_at: when,
      ends_at: when,
      paused_remaining_ms: null,
      paused_at: null,
      sold_price: item.price,
      sold_to_team_id: team.id,
      closed_at: when,
      closed_reason: 'timer',
      next_advance_at: null,
      bid_count: 3,
      version: 1,
      created_at: when,
      updated_at: when,
    };
    lots.push(lot);
    poolRow.pool_status = 'sold';
    poolRow.team_id = team.id;
    poolRow.sale_price = item.price;
    const bidId = uid('bid', bids.length + 1);
    lot.leading_bid_id = bidId;
    bids.push({
      id: bidId, auction_id: auctionId, lot_id: lot.id, team_id: team.id, amount: item.price,
      leader_id: `leader-${item.teamIdx + 1}`, placed_by_name: COLLEGE_COACHES[item.teamIdx],
      placed_by_role: 'leader', status: 'winning', created_at: when, voided_at: null, void_reason: null,
    });
    pushTx(team, -item.price, 'sale', `${player.ign} sold to ${team.name}`, player.id, when);
    activity.push({
      id: uid('act', activity.length + 1), auction_id: auctionId, lot_id: lot.id, team_id: team.id,
      player_id: player.id, type: 'lot_sold',
      message: `${player.ign} sold to ${team.name} for ${item.price} credits`,
      metadata: { player_id: player.id, team_id: team.id, amount: item.price }, created_at: when,
    });
  });

  // One unsold lot.
  {
    const when = iso(new Date(now.getTime() - 12 * 60000));
    const poolRow = pool[3];
    const player = players[3];
    const lot: Lot = {
      id: uid('lot', 7), auction_id: auctionId, auction_player_id: poolRow.id, player_id: player.id,
      lot_number: 7, status: 'unsold', opening_price: poolRow.base_price, current_bid: null,
      leading_team_id: null, leading_bid_id: null, leading_leader_name: null, starts_at: when, ends_at: when,
      paused_remaining_ms: null, paused_at: null, sold_price: null, sold_to_team_id: null, closed_at: when,
      closed_reason: 'timer', next_advance_at: null, bid_count: 0, version: 1, created_at: when, updated_at: when,
    };
    lots.push(lot);
    poolRow.pool_status = 'unsold';
    activity.push({
      id: uid('act', activity.length + 1), auction_id: auctionId, lot_id: lot.id, team_id: null,
      player_id: player.id, type: 'lot_unsold', message: `${player.ign} went unsold`,
      metadata: { player_id: player.id }, created_at: when,
    });
  }

  // Seed a re-auction of the unsold player? Keep one unsold in history, open next pending player as live.
  const livePoolIdx = 7; // Ishaan Verma, Duelist, first pending after the demo lots
  const livePool = pool[livePoolIdx];
  const livePlayer = players[livePoolIdx];
  const liveStarts = iso(new Date(now.getTime() - 4000));
  const liveLot: Lot = {
    id: 'lot-live',
    auction_id: auctionId,
    auction_player_id: livePool.id,
    player_id: livePlayer.id,
    lot_number: 8,
    status: 'bidding',
    opening_price: livePool.base_price,
    current_bid: 90,
    leading_team_id: teams[1].id,
    leading_bid_id: 'bid-live-2',
    leading_leader_name: 'Coach Neha',
    starts_at: liveStarts,
    ends_at: iso(new Date(now.getTime() + 18000)),
    paused_remaining_ms: null,
    paused_at: null,
    sold_price: null,
    sold_to_team_id: null,
    closed_at: null,
    closed_reason: null,
    next_advance_at: null,
    bid_count: 2,
    version: 2,
    created_at: liveStarts,
    updated_at: iso(now),
  };
  lots.push(liveLot);
  livePool.pool_status = 'active';
  bids.push(
    {
      id: 'bid-live-1', auction_id: auctionId, lot_id: liveLot.id, team_id: teams[0].id, amount: 80,
      leader_id: 'leader-1', placed_by_name: 'Coach Vikram', placed_by_role: 'leader', status: 'outbid',
      created_at: iso(new Date(now.getTime() - 3000)), voided_at: null, void_reason: null,
    },
    {
      id: 'bid-live-2', auction_id: auctionId, lot_id: liveLot.id, team_id: teams[1].id, amount: 90,
      leader_id: 'leader-2', placed_by_name: 'Coach Neha', placed_by_role: 'leader', status: 'leading',
      created_at: iso(new Date(now.getTime() - 1000)), voided_at: null, void_reason: null,
    },
  );
  activity.unshift({
    id: 'act-live', auction_id: auctionId, lot_id: liveLot.id, team_id: null, player_id: livePlayer.id,
    type: 'lot_opened', message: `${livePlayer.ign} is on the block · base price ${livePool.base_price} credits`,
    metadata: { player_id: livePlayer.id }, created_at: liveStarts,
  });

  const leaders: Leader[] = teams.map((team, i) => ({
    id: `leader-${i + 1}`,
    user_id: `user-leader-${i + 1}`,
    email: `leader${i + 1}@demo.local`,
    display_name: COLLEGE_COACHES[i],
    phone: `+91 90000 000${i + 1}`,
    college: players[i].college,
    photo_url: null,
    status: 'active',
    team_id: team.id,
    created_at: createdAt,
    updated_at: iso(now),
  }));

  const credentials: LocalDatabase['credentials'] = {
    'admin@demo.local': { user_id: 'user-admin', email: 'admin@demo.local', password: 'admin123', role: 'admin' },
  };
  leaders.forEach((leader, i) => {
    credentials[leader.email] = {
      user_id: leader.user_id!, email: leader.email, password: 'leader123', role: 'leader', leader_id: leader.id,
    };
  });

  return {
    auction,
    teams,
    players,
    pool,
    lots,
    bids,
    transactions,
    activity,
    leaders,
    audit: [
      {
        id: 'audit-seed', auction_id: auctionId, actor_name: 'System', action: 'auction_seeded',
        entity_type: 'auction', entity_id: auctionId, summary: 'Demo auction created with 60 players and 8 teams',
        created_at: createdAt,
      },
    ],
    credentials,
  };
}
