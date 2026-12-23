import type { ImportLeaderRow, ImportPlayerRow, LeaderStatus } from '../types';

/** Parse RFC-4180 CSV text (supports quoted fields, escaped quotes, CRLF/LF). */
export function parseCsvMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

const HEADER_ALIASES: Record<string, string> = {
  full_name: 'full_name',
  name: 'full_name',
  player_name: 'full_name',
  ign: 'ign',
  riot_id: 'ign',
  tag: 'ign',
  college: 'college',
  university: 'college',
  role: 'role',
  primary_role: 'role',
  secondary_role: 'secondary_role',
  rank: 'rank',
  current_rank: 'rank',
  peak_rank: 'peak_rank',
  main_agents: 'main_agents',
  agents: 'main_agents',
  tracker_url: 'tracker_url',
  tracker: 'tracker_url',
  photo_url: 'photo_url',
  photo: 'photo_url',
  avatar: 'photo_url',
  avatar_url: 'photo_url',
  bio: 'bio',
  acs: 'acs',
  avg_combat_score: 'acs',
  kd: 'kd',
  'k/d': 'kd',
  hs_pct: 'hs_pct',
  'hs%': 'hs_pct',
  hs: 'hs_pct',
  win_pct: 'win_pct',
  'win%': 'win_pct',
  wr: 'win_pct',
  adr: 'adr',
  kast_pct: 'kast_pct',
  'kast%': 'kast_pct',
  kast: 'kast_pct',
  matches: 'matches',
  games: 'matches',
  base_price: 'base_price',
  base: 'base_price',
  contact_email: 'contact_email',
  email: 'contact_email',
  contact_phone: 'contact_phone',
  phone: 'contact_phone',
};

const toNum = (v: string | undefined): number | undefined => {
  if (!v) return undefined;
  const cleaned = v.replace(/%/g, '').trim();
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
};

export function parseValorantPlayersCsv(text: string): ImportPlayerRow[] {
  const matrix = parseCsvMatrix(text);
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) => HEADER_ALIASES[h.toLowerCase().replace(/\s+/g, '_')] || h.toLowerCase().replace(/\s+/g, '_'));
  return matrix.slice(1).map((cols) => {
    const raw: Record<string, string> = {};
    headers.forEach((h, i) => { raw[h] = cols[i] ?? ''; });
    return {
      full_name: raw.full_name || raw.ign || '',
      ign: raw.ign || raw.full_name || '',
      college: raw.college || '',
      role: raw.role || 'flex',
      secondary_role: raw.secondary_role || undefined,
      rank: raw.rank || 'Immortal 1',
      peak_rank: raw.peak_rank || undefined,
      main_agents: raw.main_agents || undefined,
      tracker_url: raw.tracker_url || undefined,
      photo_url: raw.photo_url || undefined,
      bio: raw.bio || undefined,
      acs: toNum(raw.acs),
      kd: toNum(raw.kd),
      hs_pct: toNum(raw.hs_pct),
      win_pct: toNum(raw.win_pct),
      adr: toNum(raw.adr),
      kast_pct: toNum(raw.kast_pct),
      matches: toNum(raw.matches),
      base_price: toNum(raw.base_price),
      contact_email: raw.contact_email || '',
      contact_phone: raw.contact_phone || '',
    };
  }).filter((r) => Boolean(r.ign || r.full_name));
}

export const SAMPLE_VALO_CSV = [
  'full_name,ign,college,role,secondary_role,rank,peak_rank,main_agents,acs,kd,hs_pct,win_pct,adr,kast_pct,matches,base_price,photo_url,tracker_url,bio,contact_email,contact_phone',
  'Riya Nair,R1YAN#IND,GITAM Vizag,controller,flex,Immortal 2,Immortal 3,"Omen, Clove",218,1.16,27,56,144,76,84,80,,,Calm controller with crisp smoke timings,riyan@gitam.example,+91 9800000001',
  'Karthik Sen,K4RTHIK#VCT,GITAM Vizag,duelist,,Radiant,Radiant,"Jett, Raze",264,1.34,31,61,172,79,112,140,,,Explosive entry fragger and OP user,karthik@gitam.example,+91 9800000002',
].join('\n');

const LEADER_HEADER_ALIASES: Record<string, string> = {
  display_name: 'display_name',
  name: 'display_name',
  leader_name: 'display_name',
  full_name: 'display_name',
  email: 'email',
  phone: 'phone',
  contact_phone: 'phone',
  college: 'college',
  university: 'college',
  team: 'team',
  team_name: 'team',
  team_short_name: 'team',
  short_name: 'team',
  franchise: 'team',
  status: 'status',
  password: 'password',
  photo_url: 'photo_url',
  photo: 'photo_url',
  avatar: 'photo_url',
};

const VALID_LEADER_STATUSES: LeaderStatus[] = ['active', 'invited', 'suspended'];

export function parseLeadersCsv(text: string): ImportLeaderRow[] {
  const matrix = parseCsvMatrix(text);
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) => {
    const key = h.toLowerCase().replace(/\s+/g, '_');
    return LEADER_HEADER_ALIASES[key] || key;
  });
  return matrix.slice(1).map((cols) => {
    const raw: Record<string, string> = {};
    headers.forEach((h, i) => { raw[h] = cols[i] ?? ''; });
    const email = (raw.email || '').trim().toLowerCase();
    const statusRaw = (raw.status || '').trim().toLowerCase() as LeaderStatus;
    const status: LeaderStatus = VALID_LEADER_STATUSES.includes(statusRaw) ? statusRaw : 'active';
    return {
      display_name: (raw.display_name || '').trim() || email.split('@')[0] || '',
      email,
      phone: (raw.phone || '').trim() || undefined,
      college: (raw.college || '').trim() || undefined,
      team: (raw.team || '').trim() || undefined,
      status,
      password: (raw.password || '').trim() || undefined,
      photo_url: (raw.photo_url || '').trim() || undefined,
    };
  }).filter((r) => Boolean(r.email && r.email.includes('@') && r.display_name));
}

export const SAMPLE_LEADERS_CSV = [
  'display_name,email,phone,college,team,status,password,photo_url',
  'Arjun Mehta,arjun.leader@gitam.example,+91 9811111111,GITAM Vizag,Team Inferno,active,leader123,',
  'Sneha Rao,sneha.leader@gitam.example,+91 9822222222,GITAM Vizag,Nova Core,active,leader123,',
].join('\n');
