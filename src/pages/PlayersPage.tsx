import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Search, Users } from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { LoadingBlock } from '../components/common';
import { TabularNumber } from '../components/TabularNumber';
import { BroadcastAvatar, HudPageShell } from '../components/hud/TacticalHud';
import { BroadcastTrackerLink, PlayerDetailModal } from '../components/hud/PlayerDetailModal';
import pageStyles from '../components/hud/HudPages.module.css';
import { ROLE_LABELS, ROLE_ORDER, type AuctionPlayerView, type PlayerRole, type PoolStatus } from '../types';
import { cn, displayIgn, formatMoney } from '../lib/format';
import { parseRank } from '../lib/ranks';
import { isValidTrackerUrl } from '../lib/tracker';

type SortKey = 'lot_order' | 'base_desc' | 'price_desc' | 'ign_asc';

function statusChipClass(status: PoolStatus): string {
  if (status === 'active') return cn(pageStyles.chip, pageStyles.chipRed);
  if (status === 'sold') return cn(pageStyles.chip, pageStyles.chipSold);
  if (status === 'unsold') return cn(pageStyles.chip, pageStyles.chipUnsold);
  return pageStyles.chip;
}

function statusHeading(status: PoolStatus): string {
  if (status === 'active') return 'LIVE ON BLOCK';
  if (status === 'sold') return 'SIGNED';
  if (status === 'unsold') return 'UNSOLD';
  return 'IN QUEUE';
}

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
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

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

  const selectedTeam = selected?.team_id ? teamById.get(selected.team_id) ?? null : null;

  return (
    <HudPageShell>
      {/* Header */}
      <div className={pageStyles.headerBlock}>
        <div className={pageStyles.headerLead}>
          <div className={pageStyles.headerEyebrow}>
            <ChevronRight size={12} />
            <ChevronRight size={12} className="-ml-2.5 opacity-70" />
            <span>Draft Pool</span>
          </div>
          <h1 className={pageStyles.headerTitle}>
            The Players
            <span className={pageStyles.headerSlash} aria-hidden="true">//</span>
          </h1>
          <p className={pageStyles.headerSub}>
            Everyone in the draft: who&apos;s up now, what they start at and where they ended up.
          </p>
        </div>

        <span className={pageStyles.countChip}>
          {filtered.length}/{pool.length} Shown
        </span>
      </div>

      {/* Quick counts / Status filter */}
      <div className={pageStyles.filterRow}>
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
              className={cn(pageStyles.filterBtn, active && pageStyles.filterBtnActive)}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className={pageStyles.controlsGrid}>
        <div className={pageStyles.searchWrap}>
          <Search size={15} className={pageStyles.searchIcon} />
          <input
            type="text"
            className={cn(pageStyles.field, pageStyles.fieldSearch)}
            placeholder="Search IGN, name, college or rank…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className={pageStyles.field}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | PlayerRole)}
        >
          <option value="all">All roles</option>
          {ROLE_ORDER.map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </select>
        <select
          className={pageStyles.field}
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
        <div className={cn(pageStyles.emptyBox, 'mt-8')}>
          <span className={pageStyles.emptyIcon}><Users size={22} /></span>
          <div className={pageStyles.emptyTitle}>No matching players</div>
          <p className={pageStyles.emptyText}>Try a different search, or loosen the filters.</p>
        </div>
      ) : (
        <div className={pageStyles.cardGrid}>
          {filtered.map((entry) => {
            const team = entry.team_id ? teamById.get(entry.team_id) ?? null : null;
            const rank = parseRank(entry.player.rank);
            const isActive = entry.pool_status === 'active';
            const isSold = entry.pool_status === 'sold';
            const lotNum = String(entry.lot_order).padStart(2, '0');

            return (
              <div
                key={entry.id}
                role="button"
                tabIndex={0}
                data-cursor="blade"
                onClick={() => setSelected(entry)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(entry); } }}
                className={cn(pageStyles.cardInteractive, pageStyles.cardStretch, pageStyles.cardGridItem)}
              >
                <article
                  className={cn(
                    pageStyles.card,
                    isActive && pageStyles.cardAccentTop,
                    isSold && pageStyles.cardAccentSold,
                  )}
                >
                  {/* Broadcast header strip */}
                  <div className={pageStyles.cardHeaderBand}>
                    <span className={pageStyles.cardHeaderLeft}>
                      <span
                        className={cn(
                          pageStyles.cardHeaderDot,
                          isActive && pageStyles.cardHeaderDotLive,
                          isSold && pageStyles.cardHeaderDotSold,
                        )}
                      />
                      <span>{statusHeading(entry.pool_status)}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={statusChipClass(entry.pool_status)}>
                        {isActive ? 'LIVE' : entry.pool_status === 'pending' ? 'QUEUE' : entry.pool_status}
                      </span>
                      <span className={cn(pageStyles.cardLot, isActive && pageStyles.cardLotLive, isSold && pageStyles.cardLotSold)}>
                        LOT {lotNum}
                      </span>
                    </div>
                  </div>

                  {/* Card body with watermark & hero identity */}
                  <div className={pageStyles.cardBody}>
                    <span className={pageStyles.cardWatermark} aria-hidden="true">{lotNum}</span>

                    <div className={pageStyles.heroRow}>
                      <BroadcastAvatar
                        name={displayIgn(entry.player.ign)}
                        photoUrl={entry.player.photo_url}
                      />
                      <div className={pageStyles.heroIdentity}>
                        <div className={pageStyles.cardRealName}>{entry.player.full_name}</div>
                        <div className={pageStyles.cardIgn}>{displayIgn(entry.player.ign)}</div>
                        <div className={pageStyles.heroRoleLine}>
                          <span className={pageStyles.chip}>
                            {ROLE_LABELS[entry.player.role]}
                            {entry.player.secondary_role ? ` / ${ROLE_LABELS[entry.player.secondary_role]}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Agents row */}
                    {entry.player.main_agents && entry.player.main_agents.length > 0 && (
                      <div className="relative z-[1] mb-3.5 flex flex-wrap gap-1.5">
                        {entry.player.main_agents.slice(0, 3).map((agent) => (
                          <span key={agent} className={pageStyles.chip}>{agent}</span>
                        ))}
                      </div>
                    )}

                    {/* 3-column broadcast stat strip */}
                    <div className={pageStyles.statStrip}>
                      <div className={pageStyles.statCell}>
                        <span className={pageStyles.statLabel}>Rank</span>
                        <span className={cn(pageStyles.statValue, 'inline-flex items-center gap-1.5')}>
                          {rank.iconPath && (
                            <img src={rank.iconPath} alt="" className="h-4 w-4 shrink-0 object-contain" loading="lazy" />
                          )}
                          <span className="truncate">{rank.label}</span>
                        </span>
                      </div>
                      <div className={pageStyles.statCell}>
                        <span className={pageStyles.statLabel}>K/D</span>
                        <span className={pageStyles.statValue}>
                          {entry.player.kd != null ? entry.player.kd.toFixed(2) : '—'}
                        </span>
                      </div>
                      <div className={cn(pageStyles.statCell, pageStyles.statCellRight)}>
                        <span className={pageStyles.statLabel}>{isSold ? 'Sold' : 'Base'}</span>
                        <span
                          className={cn(
                            pageStyles.statValue,
                            pageStyles.statValueLg,
                            isSold && pageStyles.statValueSold,
                            isActive && pageStyles.statValueAccent,
                          )}
                        >
                          <TabularNumber value={formatMoney(isSold ? entry.sale_price : entry.base_price, auction)} />
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer strip */}
                  <div className={pageStyles.cardFooter}>
                    <div className="flex min-w-0 items-center gap-2">
                      {isValidTrackerUrl(entry.player.tracker_url) ? (
                        <BroadcastTrackerLink
                          url={entry.player.tracker_url}
                          onClick={(e) => e.stopPropagation()}
                        />
                      ) : team ? (
                        <span className={pageStyles.cardTeamPill}>
                          <span className={pageStyles.cardTeamBar} style={{ backgroundColor: team.primary_color }} />
                          <span className="truncate">{team.short_name}</span>
                        </span>
                      ) : (
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#A69E98]">
                          No tracker
                        </span>
                      )}
                      {isValidTrackerUrl(entry.player.tracker_url) && team && (
                        <span className={pageStyles.cardTeamPill}>
                          <span className={pageStyles.cardTeamBar} style={{ backgroundColor: team.primary_color }} />
                          <span className="truncate">{team.short_name}</span>
                        </span>
                      )}
                    </div>
                    <span className={pageStyles.viewHint}>
                      Inspect <ArrowUpRight size={12} />
                    </span>
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail modal */}
      <PlayerDetailModal
        entry={selected}
        auction={auction}
        team={selectedTeam}
        onClose={closeSelected}
      />
    </HudPageShell>
  );
}
