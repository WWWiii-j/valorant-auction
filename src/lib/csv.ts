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
  kd: 'kd',
  'k/d': 'kd',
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
      kd: toNum(raw.kd),
      photo_url: raw.photo_url || undefined,
      bio: raw.bio || undefined,
      base_price: toNum(raw.base_price),
      contact_email: raw.contact_email || '',
      contact_phone: raw.contact_phone || '',
    };
  }).filter((r) => Boolean(r.ign || r.full_name));
}

export const SAMPLE_VALO_CSV = [
  'full_name,ign,college,role,secondary_role,rank,peak_rank,main_agents,kd,base_price,photo_url,tracker_url,bio,contact_email,contact_phone',
  'Riya Nair,R1YAN#IND,GITAM Vizag,controller,flex,Immortal 2,Immortal 3,"Omen, Clove",1.16,80,,https://tracker.gg/valorant/profile/riot/R1YAN%23IND/overview,Calm controller with crisp smoke timings,riyan@gitam.example,+91 9800000001',
  'Karthik Sen,K4RTHIK#VCT,GITAM Vizag,duelist,,Radiant,Radiant,"Jett, Raze",1.34,140,,https://tracker.gg/valorant/profile/riot/K4RTHIK%23VCT/overview,Explosive entry fragger and OP user,karthik@gitam.example,+91 9800000002',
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
  ign: 'ign',
  riot_id: 'ign',
  gamertag: 'ign',
  in_game_name: 'ign',
  role: 'role',
  primary_role: 'role',
  secondary_role: 'secondary_role',
  rank: 'rank',
  current_rank: 'rank',
  peak_rank: 'peak_rank',
  main_agents: 'main_agents',
  agents: 'main_agents',
  kd: 'kd',
  k_d: 'kd',
  'k/d': 'kd',
  tracker_url: 'tracker_url',
  tracker: 'tracker_url',
  tracker_link: 'tracker_url',
  bio: 'bio',
  notes: 'bio',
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
    const kdNum = raw.kd ? Number(raw.kd) : NaN;
    return {
      display_name: (raw.display_name || '').trim() || email.split('@')[0] || '',
      email,
      phone: (raw.phone || '').trim() || undefined,
      college: (raw.college || '').trim() || undefined,
      team: (raw.team || '').trim() || undefined,
      status,
      password: (raw.password || '').trim() || undefined,
      photo_url: (raw.photo_url || '').trim() || undefined,
      ign: (raw.ign || '').trim() || undefined,
      role: (raw.role || '').trim().toLowerCase() || undefined,
      secondary_role: (raw.secondary_role || '').trim().toLowerCase() || undefined,
      rank: (raw.rank || '').trim() || undefined,
      peak_rank: (raw.peak_rank || '').trim() || undefined,
      main_agents: (raw.main_agents || '').trim() || undefined,
      kd: Number.isFinite(kdNum) && kdNum >= 0 ? kdNum : undefined,
      tracker_url: (raw.tracker_url || '').trim() || undefined,
      bio: (raw.bio || '').trim() || undefined,
    };
  }).filter((r) => Boolean(r.email && r.email.includes('@') && r.display_name));
}

export const SAMPLE_LEADERS_CSV = [
  'display_name,email,phone,college,team,status,password,photo_url,ign,role,secondary_role,rank,peak_rank,main_agents,kd,tracker_url,bio',
  'Arjun Mehta,arjun.leader@gitam.example,+91 9811111111,GITAM Vizag,Team Inferno,active,,,ARJUN#INF,controller,flex,Immortal 2,Immortal 3,"Omen, Viper",1.18,https://tracker.gg/valorant/profile/riot/ARJUN%23INF/overview,IGL and primary smoke player',
  'Sneha Rao,sneha.leader@gitam.example,+91 9822222222,GITAM Vizag,Nova Core,active,,,SNEHA#NVA,initiator,sentinel,Ascendant 3,Immortal 1,"Sova, Fade",1.12,https://tracker.gg/valorant/profile/riot/SNEHA%23NVA/overview,Mid-round caller and recon specialist',
].join('\n');
