import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronRight, Crosshair, Radio, Search, Shield, Sparkles, User, Users, Zap,
} from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { PlayerAvatar, TeamLogo } from '../components/Brand';
import { EmptyState, LoadingBlock, Modal, StatusPill, TrackerButton } from '../components/common';
import { ROLE_LABELS, ROLE_ORDER, type AuctionPlayerView, type PlayerRole, type PoolStatus } from '../types';
import { formatMoney } from '../lib/format';
import { parseRank } from '../lib/ranks';
import { isValidTrackerUrl } from '../lib/tracker';

type SortKey = 'lot_order' | 'base_desc' | 'price_desc' | 'ign_asc';

const ROLE_STYLES: Record<PlayerRole, { badge: string; icon: typeof Crosshair }> = {
  duelist: { badge: 'border-[#FF4655]/45 bg-[#FF4655]/15 text-[#FF7A85]', icon: Crosshair },
  controller: { badge: 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#7DD3FC]', icon: Radio },
  initiator: { badge: 'border-[#FF7A00]/45 bg-[#FF7A00]/15 text-[#FFA94D]', icon: Zap },
  sentinel: { badge: 'border-[#34D399]/40 bg-[#34D399]/12 text-[#6EE7B7]', icon: Shield },
  flex: { badge: 'border-[#C084FC]/40 bg-[#C084FC]/12 text-[#D8B4FE]', icon: Sparkles },
};

export default function PlayersPage() {
  const { state, loading } = useAuction();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPlayerId = searchParams.get('player');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | PlayerRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PoolStatus>('all');
  const [sort, setSort] = useState<SortKey>('lot_order');
  const [selected, setSelected] = useState<AuctionPlayerView | null>(null);

  const auction = state?.auction;
  const teams = state?.teams || [];
  const pool = state?.pool || [];

  useEffect(() => {
    if (!requestedPlayerId) return;
    const match = pool.find((entry) => entry.player_id === requestedPlayerId);
    if (match) setSelected(match);
  }, [pool, requestedPlayerId]);

  const closeSelected = () => {
    setSelected(null);
    if (!searchParams.has('player')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('player');
    setSearchParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pool.filter((entry) => {
      if (roleFilter !== 'all' && entry.player.role !== roleFilter) return false;
      if (statusFilter !== 'all' && entry.pool_status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.player.ign.toLowerCase().includes(q) ||
        entry.player.full_name.toLowerCase().includes(q) ||
        entry.player.college.toLowerCase().includes(q) ||
        entry.player.rank.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sort === 'base_desc') return b.base_price - a.base_price;
      if (sort === 'price_desc') return (b.sale_price ?? -1) - (a.sale_price ?? -1);
      if (sort === 'ign_asc') return a.player.ign.localeCompare(b.player.ign);
      return a.lot_order - b.lot_order;
    });
  }, [pool, query, roleFilter, statusFilter, sort]);

  const counts = useMemo(() => ({
    all: pool.length,
    pending: pool.filter((p) => p.pool_status === 'pending').length,
    active: pool.filter((p) => p.pool_status === 'active').length,
    sold: pool.filter((p) => p.pool_status === 'sold').length,
    unsold: pool.filter((p) => p.pool_status === 'unsold').length,
  }), [pool]);

  if (loading && !state) return <LoadingBlock label="Loading player pool…" />;

  const selectedTeam = selected?.team_id ? teams.find((t) => t.id === selected.team_id) : null;
  const selectedRank = selected ? parseRank(selected.player.rank) : null;

  return (
    <div className="page-enter relative min-h-screen overflow-hidden bg-[#0B0E14]">
      {/* Tactical micro-grid & topo glow backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-[28rem] w-[52rem] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(255,70,85,0.45), rgba(255,122,0,0.22) 45%, transparent 72%)' }}
      />

      <div className="relative mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        {/* Header with angular chevron accents */}
        <div className="relative border-l-2 border-[#FF4655] pl-4 sm:pl-5">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.24em] text-[#FF7A00]">
            <ChevronRight size={13} className="text-[#FF4655]" />
            <ChevronRight size={13} className="-ml-2.5 text-[#FF7A00]" />
            <span>Draft Pool</span>
          </div>
          <h1 className="mt-1.5 flex items-center gap-2 font-pixel text-3xl uppercase tracking-tight text-white sm:text-4xl">
            <span>The Players</span>
            <span className="hidden text-[#FF4655] sm:inline">//</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300/75">
            Everyone in the draft: who&apos;s up now, what they start at and where they ended up.
          </p>
        </div>

        {/* Quick counts */}
        <div className="mt-7 flex flex-wrap gap-2">
          {([
            ['all', `All (${counts.all})`],
            ['pending', `In Queue (${counts.pending})`],
            ['active', `On Block (${counts.active})`],
            ['sold', `Sold (${counts.sold})`],
            ['unsold', `Unsold (${counts.unsold})`],
          ] as const).map(([key, label]) => {
            const active = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`relative rounded-lg border px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.1em] transition-all ${
                  active
                    ? 'border-[#FF4655] bg-gradient-to-r from-[#FF4655] to-[#FF7A00] text-white shadow-[0_0_22px_rgba(255,70,85,0.42)]'
                    : 'border-white/10 bg-[#131823]/80 text-slate-300 hover:border-[#FF7A00]/45 hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_190px_200px]">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#FF7A00]" />
            <input
              type="text"
              className="w-full rounded-xl border border-white/12 bg-[#121722]/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md transition-colors focus:border-[#FF4655]"
              placeholder="Search IGN, name, college or rank…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="w-full rounded-xl border border-white/12 bg-[#121722]/90 px-3.5 py-2.5 text-sm text-white outline-none backdrop-blur-md transition-colors focus:border-[#FF4655]"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | PlayerRole)}
          >
            <option value="all">All roles</option>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
          <select
            className="w-full rounded-xl border border-white/12 bg-[#121722]/90 px-3.5 py-2.5 text-sm text-white outline-none backdrop-blur-md transition-colors focus:border-[#FF4655]"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
          >
            <option value="lot_order">Sort: Queue order</option>
            <option value="base_desc">Sort: Highest base</option>
            <option value="price_desc">Sort: Highest sold</option>
            <option value="ign_asc">Sort: IGN A–Z</option>
          </select>
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="mt-8">
            <EmptyState icon={<Users size={22} />} title="No matching players">
              Try a different search, or loosen the filters.
            </EmptyState>
          </div>
        ) : (
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((entry) => {
              const team = entry.team_id ? teams.find((t) => t.id === entry.team_id) : null;
              const rank = parseRank(entry.player.rank);
              const roleMeta = ROLE_STYLES[entry.player.role];
              const RoleIcon = roleMeta.icon;
              const letterTag = (entry.player.ign || entry.player.full_name || 'P')
                .replace(/[^a-zA-Z0-9]/g, '')
                .slice(0, 2)
                .toUpperCase() || 'VP';

              return (
                <div
                  key={entry.id}
                  role="button"
                  tabIndex={0}
                  data-cursor="blade"
                  onClick={() => setSelected(entry)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(entry); } }}
                  className="group relative flex min-h-[285px] cursor-pointer flex-col gap-4.5 overflow-hidden border border-white/10 bg-[#121722]/80 p-6 text-left backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FF4655]/55 hover:shadow-[0_12px_36px_-12px_rgba(255,70,85,0.35)]"
                  style={{ clipPath: 'polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 16px 100%, 0 calc(100% - 16px))' }}
                >
                  {/* Subtle corner brackets */}
                  <span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-[#FF4655]/75 transition-colors group-hover:border-[#FF7A00]" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-[#FF7A00]/65 transition-colors group-hover:border-[#FF4655]" />

                  {/* Top Row: Stylized Avatar Frame + Identity + Status */}
                  <div className="flex items-start justify-between gap-3.5">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div
                        className="relative flex h-[74px] w-[74px] shrink-0 items-center justify-center overflow-hidden border border-[#FF4655]/45 bg-gradient-to-br from-[#1C2333] to-[#0B0E14]"
                        style={{ clipPath: 'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))' }}
                      >
                        {entry.player.photo_url ? (
                          <img
                            src={entry.player.photo_url}
                            alt={entry.player.ign}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <>
                            <User size={28} className="text-slate-400/70" />
                            <span className="absolute bottom-1 right-1.5 font-pixel text-[10px] font-bold tracking-wider text-[#FF7A00]">
                              {letterTag}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-pixel text-base uppercase tracking-wide text-white group-hover:text-[#FF7A00]">
                          {entry.player.ign}
                        </div>
                        <div className="mt-0.5 truncate text-sm text-slate-300/80">{entry.player.full_name}</div>
                        <div className="truncate text-xs text-slate-400/75">{entry.player.college}</div>
                      </div>
                    </div>
                    <StatusPill status={entry.pool_status} />
                  </div>

                  {/* Rank Badge & Role Tags */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${roleMeta.badge}`}>
                      <RoleIcon size={10} />
                      {ROLE_LABELS[entry.player.role]}
                    </span>
                    {entry.player.secondary_role && (
                      <span className="inline-flex items-center rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        + {ROLE_LABELS[entry.player.secondary_role]}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#0B0E14]/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-200">
                      {rank.iconPath && (
                        <img
                          src={rank.iconPath}
                          alt={rank.label}
                          className="h-3.5 w-3.5 object-contain"
                          loading="lazy"
                        />
                      )}
                      {rank.label}
                    </span>
                    <span className="rounded border border-white/10 bg-[#0B0E14]/70 px-1.5 py-0.5 font-pixel text-[9px] text-slate-400">
                      #{String(entry.lot_order).padStart(2, '0')}
                    </span>
                  </div>

                  {/* Tracker.gg Badge Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0B0E14]/65 px-2.5 py-1.5">
                    <TrackerButton
                      url={entry.player.tracker_url}
                      onClick={(e) => e.stopPropagation()}
                      className="!rounded-md !border-[#FF4655]/45 !bg-[#FF4655]/15 !px-2.5 !py-1 !text-[9px] !text-[#FF7A85] hover:!bg-[#FF4655]/25"
                    />
                    {!isValidTrackerUrl(entry.player.tracker_url) && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        No Tracker Linked
                      </span>
                    )}
                    <div className="ml-auto flex items-center gap-1.5 text-[10px] font-semibold text-slate-300/80">
                      {entry.player.kd != null && (
                        <span className="font-pixel text-[10px] text-white">{entry.player.kd.toFixed(2)} K/D</span>
                      )}
                      {entry.player.peak_rank && (
                        <span className="truncate">{entry.player.kd != null ? '• ' : ''}Peak: {entry.player.peak_rank}</span>
                      )}
                      {entry.player.main_agents && entry.player.main_agents.length > 0 && (
                        <span className="truncate text-[#FF7A00]">
                          {(entry.player.kd != null || entry.player.peak_rank) ? '• ' : ''}
                          {entry.player.main_agents.slice(0, 2).join(', ')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bottom Card Bar */}
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/10 pt-3.5">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FF7A00]/45 bg-gradient-to-r from-[#FF4655]/20 to-[#FF7A00]/20 px-3.5 py-1.5 shadow-[0_0_16px_rgba(255,122,0,0.2)]">
                      <span className="text-[10px] font-normal uppercase tracking-[0.12em] text-[#FFA94D]">
                        {entry.pool_status === 'sold' ? 'Sold:' : 'Base Price:'}
                      </span>
                      <span className="text-xs font-normal tabular-nums text-white">
                        {formatMoney(entry.pool_status === 'sold' ? entry.sale_price : entry.base_price, auction)}
                      </span>
                    </div>

                    {team ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200">{team.short_name}</span>
                        <TeamLogo team={team} size="xs" />
                      </div>
                    ) : (
                      <span className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] ${
                        entry.pool_status === 'active'
                          ? 'text-[#FF4655]'
                          : entry.pool_status === 'unsold'
                            ? 'text-slate-400'
                            : 'text-[#34D399]'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${
                          entry.pool_status === 'active'
                            ? 'bg-[#FF4655]'
                            : entry.pool_status === 'unsold'
                              ? 'bg-slate-400'
                              : 'bg-[#34D399]'
                        }`} />
                        {entry.pool_status === 'active' ? 'Live Now' : entry.pool_status === 'unsold' ? 'Unsold' : 'Available'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Detail modal */}
        <Modal
          open={Boolean(selected)}
          onClose={closeSelected}
          title={selected ? selected.player.ign : 'Player'}
          subtitle={selected ? `${selected.player.full_name} · ${selected.player.college}` : undefined}
        >
          {selected && (
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                <PlayerAvatar name={selected.player.ign} photoUrl={selected.player.photo_url} size="lg" role={selected.player.role} />
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill status={selected.pool_status} />
                    <span className="chip">{ROLE_LABELS[selected.player.role]}</span>
                    {selected.player.secondary_role && <span className="chip">Secondary: {ROLE_LABELS[selected.player.secondary_role]}</span>}
                    <span className="chip inline-flex items-center gap-1.5">
                      {selectedRank?.iconPath && (
                        <img src={selectedRank.iconPath} alt={selectedRank.label} className="h-3.5 w-3.5 object-contain" />
                      )}
                      {selected.player.rank}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#D7D7D7]/65">
                    {selected.player.bio || 'No scouting notes yet.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-4">
                  <div className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50">Base price</div>
                  <div className="mt-1 font-pixel text-lg text-[#D7D7D7]">{formatMoney(selected.base_price, auction)}</div>
                </div>
                <div className="rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-4">
                  <div className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50">Queue position</div>
                  <div className="mt-1 font-pixel text-lg text-[#D7D7D7]">#{String(selected.lot_order).padStart(2, '0')}</div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/55 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#F28316]">Valorant Profile</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selected.player.peak_rank && <span className="chip !text-[9px]">Peak: {selected.player.peak_rank}</span>}
                    {selected.player.main_agents?.map((a) => (
                      <span key={a} className="chip !text-[9px] !border-[#F28316]/30 !bg-[#26211F] !text-[#F28316]">{a}</span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <TrackerButton url={selected.player.tracker_url} />
                  {!isValidTrackerUrl(selected.player.tracker_url) && (
                    <span className="text-xs text-[#D7D7D7]/50">No Tracker.gg profile linked.</span>
                  )}
                </div>
              </div>

              {selected.pool_status === 'sold' && selectedTeam && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F28316]/45 bg-[#E15F03]/15 p-4">
                  <div className="flex items-center gap-3">
                    <TeamLogo team={selectedTeam} size="md" />
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#F28316]">Signed by</div>
                      <div className="font-bold text-[#D7D7D7]">{selectedTeam.name}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#F28316]">Fee</div>
                    <div className="font-pixel text-base text-[#D7D7D7]">{formatMoney(selected.sale_price, auction)}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}
