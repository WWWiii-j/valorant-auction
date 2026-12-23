import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink, Search, Users } from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { PlayerAvatar, TeamLogo } from '../components/Brand';
import { EmptyState, LoadingBlock, Modal, SectionTitle, StatusPill } from '../components/common';
import { ROLE_LABELS, ROLE_ORDER, type AuctionPlayerView, type PlayerRole, type PoolStatus } from '../types';
import { formatMoney } from '../lib/format';

type SortKey = 'lot_order' | 'base_desc' | 'price_desc' | 'ign_asc';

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

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <SectionTitle
        eyebrow="Draft Pool"
        title="The Players"
        subtitle="Everyone in the draft: who's up now, what they start at and where they ended up."
      />

      {/* Quick counts */}
      <div className="mt-7 flex flex-wrap gap-2">
        {([
          ['all', `All (${counts.all})`],
          ['pending', `In Queue (${counts.pending})`],
          ['active', `On Block (${counts.active})`],
          ['sold', `Sold (${counts.sold})`],
          ['unsold', `Unsold (${counts.unsold})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`rounded-full border px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em] transition-colors ${
              statusFilter === key
                ? 'border-[#E15F03] bg-[#E15F03] text-[#14110F]'
                : 'border-[#D7D7D7]/15 bg-[#26211F]/55 text-[#D7D7D7]/80 hover:bg-[#26211F]/80'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_180px_180px]">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#D7D7D7]/50" />
          <input
            type="text"
            className="field !pl-10"
            placeholder="Search IGN, name, college or rank…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select className="field" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'all' | PlayerRole)}>
          <option value="all">All roles</option>
          {ROLE_ORDER.map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </select>
        <select className="field" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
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
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((entry) => {
            const team = entry.team_id ? teams.find((t) => t.id === entry.team_id) : null;
            return (
              <button
                key={entry.id}
                type="button"
                data-cursor="blade"
                onClick={() => setSelected(entry)}
                className="glass-soft flex flex-col gap-3 rounded-2xl p-4 text-left transition-all hover:border-[#F28316]/35 hover:bg-[#26211F]/55"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="md" role={entry.player.role} />
                    <div className="min-w-0">
                      <div className="truncate font-pixel text-sm uppercase text-[#D7D7D7]">{entry.player.ign}</div>
                      <div className="truncate text-xs text-[#D7D7D7]/65">{entry.player.full_name}</div>
                      <div className="truncate text-[11px] text-[#D7D7D7]/50">{entry.player.college}</div>
                    </div>
                  </div>
                  <StatusPill status={entry.pool_status} />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="chip !text-[9px]">{ROLE_LABELS[entry.player.role]}</span>
                  {entry.player.secondary_role && <span className="chip !text-[9px]">+ {ROLE_LABELS[entry.player.secondary_role]}</span>}
                  <span className="chip !text-[9px]">{entry.player.rank}</span>
                  {entry.player.stats?.acs != null && (
                    <span className="chip !text-[9px] !text-[#F28316]">{entry.player.stats.acs} ACS</span>
                  )}
                  {entry.player.stats?.kd != null && (
                    <span className="chip !text-[9px]">{entry.player.stats.kd} KD</span>
                  )}
                  <span className="chip !text-[9px] text-[#D7D7D7]/65">#{String(entry.lot_order).padStart(2, '0')}</span>
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-[#D7D7D7]/10 pt-3">
                  <div>
                    <div className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50">
                      {entry.pool_status === 'sold' ? 'Sold for' : 'Base price'}
                    </div>
                    <div className="mt-0.5 font-pixel text-xs text-[#D7D7D7]">
                      {formatMoney(entry.pool_status === 'sold' ? entry.sale_price : entry.base_price, auction)}
                    </div>
                  </div>
                  {team ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-[#D7D7D7]/80">{team.short_name}</span>
                      <TeamLogo team={team} size="xs" />
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#D7D7D7]/50">
                      {entry.pool_status === 'active' ? 'Live now' : entry.pool_status === 'unsold' ? 'Unsold' : 'Available'}
                    </span>
                  )}
                </div>
              </button>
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
                  <span className="chip">{selected.player.rank}</span>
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

            {(selected.player.main_agents?.length || selected.player.peak_rank || selected.player.stats) && (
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
                {selected.player.stats && (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {[
                      ['ACS', selected.player.stats.acs],
                      ['K/D', selected.player.stats.kd],
                      ['HS%', selected.player.stats.hs_pct != null ? `${selected.player.stats.hs_pct}%` : null],
                      ['Win%', selected.player.stats.win_pct != null ? `${selected.player.stats.win_pct}%` : null],
                      ['ADR', selected.player.stats.adr],
                      ['KAST%', selected.player.stats.kast_pct != null ? `${selected.player.stats.kast_pct}%` : null],
                    ].map(([label, val]) => (
                      <div key={String(label)} className="rounded-xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-2.5 text-center">
                        <div className="text-[9px] font-bold uppercase text-[#D7D7D7]/50">{label}</div>
                        <div className="mt-0.5 font-pixel text-xs text-[#D7D7D7]">{val ?? '—'}</div>
                      </div>
                    ))}
                  </div>
                )}
                {selected.player.tracker_url && (
                  <a
                    href={selected.player.tracker_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F28316] hover:underline"
                  >
                    View Tracker.gg Profile <ExternalLink size={12} />
                  </a>
                )}
              </div>
            )}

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
  );
}
