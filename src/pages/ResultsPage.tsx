import { useMemo, useState } from 'react';
import {
  AlertCircle, Check, CheckCircle2, ChevronRight, Copy, Download, Gavel, Shield, Trophy, Users,
} from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { useToast } from '../contexts/ToastContext';
import { TeamLogo } from '../components/Brand';
import { LoadingBlock } from '../components/common';
import { HudPageShell, RoleLegend, TradingCardPortrait, ValorantRoleBadge } from '../components/hud/TacticalHud';
import pageStyles from '../components/hud/HudPages.module.css';
import { ROLE_LABELS } from '../types';
import { cn, displayIgn, formatMoney, formatTime, resolveImageUrl, squadPlayers, teamRequirementIssues } from '../lib/format';
import { parseRank } from '../lib/ranks';

type Tab = 'signings' | 'squads' | 'unsold' | 'lots';

function statusChipClass(status: string): string {
  if (status === 'live' || status === 'active' || status === 'bidding') return cn(pageStyles.chip, pageStyles.chipRed);
  if (status === 'sold' || status === 'completed') return cn(pageStyles.chip, pageStyles.chipSold);
  if (status === 'unsold' || status === 'cancelled') return cn(pageStyles.chip, pageStyles.chipUnsold);
  return pageStyles.chip;
}

export default function ResultsPage() {
  const { state, loading } = useAuction();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('signings');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const auction = state?.auction;
  const teams = state?.teams || [];
  const pool = state?.pool || [];
  const leaders = state?.leaders || [];
  const recentLots = state?.recentLots || [];

  const stats = useMemo(() => {
    const sold = pool.filter((p) => p.pool_status === 'sold').sort((a, b) => (b.sale_price || 0) - (a.sale_price || 0));
    const unsold = pool.filter((p) => p.pool_status === 'unsold');
    const totalSpend = sold.reduce((s, p) => s + (p.sale_price || 0), 0);
    const avg = sold.length ? Math.round(totalSpend / sold.length) : 0;
    const highest = sold[0] || null;
    return { sold, unsold, totalSpend, avg, highest };
  }, [pool]);

  const exportCsv = () => {
    const csvCell = (val: unknown): string => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    const headers = ['IGN', 'Full Name', 'College', 'Role', 'Rank', 'Status', 'Base Price', 'Sale Price', 'Team'];
    const rows = pool.map((e) => {
      const team = teams.find((t) => t.id === e.team_id);
      return [
        e.player.ign,
        e.player.full_name,
        e.player.college,
        ROLE_LABELS[e.player.role],
        e.player.rank,
        e.pool_status,
        e.base_price,
        e.sale_price ?? '',
        team?.name ?? '',
      ]
        .map(csvCell)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valorant-auction-results-${auction?.season || '2026'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !state) return <LoadingBlock label="Loading results…" />;
  if (!auction) {
    return (
      <HudPageShell>
        <div className={pageStyles.emptyBox}>
          <span className={pageStyles.emptyIcon}><Trophy size={22} /></span>
          <div className={pageStyles.emptyTitle}>No results yet</div>
          <p className={pageStyles.emptyText}>Results will appear once the auction starts.</p>
        </div>
      </HudPageShell>
    );
  }

  return (
    <HudPageShell>
      {/* Header */}
      <div className={pageStyles.headerBlock}>
        <div className={pageStyles.headerLead}>
          <div className={pageStyles.headerEyebrow}>
            <ChevronRight size={12} />
            <ChevronRight size={12} className="-ml-2.5 opacity-70" />
            <span>Season {auction.season} Summary</span>
          </div>
          <h1 className={pageStyles.headerTitle}>
            Auction Results
            <span className={pageStyles.headerSlash} aria-hidden="true">//</span>
          </h1>
          <p className={pageStyles.headerSub}>
            Who signed where, who&apos;s still unsold and how the latest lots went.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={statusChipClass(auction.status)}>{auction.status}</span>
          <button
            type="button"
            className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-[3px] border border-[#38312D] bg-[#26211F] px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#D7D7D7] transition-colors hover:border-[#ff4655] hover:text-[#ff4655]"
            onClick={exportCsv}
          >
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {/* Highlights */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total spent', value: formatMoney(stats.totalSpend, auction), sub: `${stats.sold.length} players sold`, accent: false, sold: false },
          { label: 'Average fee', value: formatMoney(stats.avg, auction), sub: 'Across sold lots', accent: false, sold: false },
          {
            label: 'Top signing',
            value: stats.highest ? formatMoney(stats.highest.sale_price, auction) : '—',
            sub: stats.highest ? displayIgn(stats.highest.player.ign) : 'No sales yet',
            accent: false,
            sold: Boolean(stats.highest),
          },
          { label: 'Unsold pool', value: String(stats.unsold.length), sub: 'Eligible for re-auction', accent: stats.unsold.length > 0, sold: false },
        ].map((item) => (
          <div
            key={item.label}
            className={cn(
              'rounded-[3px] border border-[#38312D] bg-[#1E1A18] px-4 py-4 sm:px-5',
              item.sold && 'border-t-2 border-t-[#22c55e]',
              item.accent && 'border-t-2 border-t-[#ff4655]',
            )}
          >
            <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#A69E98]">{item.label}</div>
            <div className={cn(
              'mt-2 text-2xl font-black tabular-nums leading-none sm:text-[26px]',
              item.sold ? 'text-[#22c55e]' : 'text-[#D7D7D7]',
            )}>
              {item.value}
            </div>
            <div className="mt-1.5 truncate text-[11px] font-medium text-[#A69E98]">{item.sub}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className={cn(pageStyles.filterRow, 'mt-7')}>
        {([
          ['signings', `Top Signings (${stats.sold.length})`],
          ['squads', `Final Squads (${teams.length})`],
          ['unsold', `Unsold (${stats.unsold.length})`],
          ['lots', `Recent Lots (${recentLots.length})`],
        ] as [Tab, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(pageStyles.filterBtn, tab === key && pageStyles.filterBtnActive)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="mt-6">
        {tab === 'signings' && (
          stats.sold.length === 0 ? (
            <div className={pageStyles.emptyBox}>
              <span className={pageStyles.emptyIcon}><Trophy size={22} /></span>
              <div className={pageStyles.emptyTitle}>No signings yet</div>
              <p className={pageStyles.emptyText}>Signings show up here, priciest first.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-[3px] border border-[#38312D] bg-[#1E1A18]">
              <div className="flex items-center justify-between border-b border-[#38312D] bg-[#191513] px-4 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#A69E98] sm:px-6">
                <span>Leaderboard · Sorted by Fee</span>
                <span>{stats.sold.length} Signed</span>
              </div>
              <div className="divide-y divide-[#38312D]">
                {stats.sold.map((entry, idx) => {
                  const team = teams.find((t) => t.id === entry.team_id);
                  const rank = parseRank(entry.player.rank);
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#1c2228] sm:px-6"
                    >
                      <span
                        className={cn(
                          'w-7 shrink-0 text-center text-sm font-black tabular-nums',
                          idx < 3 ? 'text-[#ff4655]' : 'text-[#A69E98]',
                        )}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="h-11 w-10 shrink-0 overflow-hidden rounded-[2px] border border-[#38312D] bg-[#26211F]">
                        {resolveImageUrl(entry.player.photo_url) ? (
                          <img src={resolveImageUrl(entry.player.photo_url)!} alt={displayIgn(entry.player.ign)} className="h-full w-full object-cover object-top" loading="lazy" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs font-extrabold text-[#D7D7D7]">
                            {displayIgn(entry.player.ign).slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-extrabold uppercase tracking-[0.03em] text-[#D7D7D7]">
                          {displayIgn(entry.player.ign)}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#A69E98]">
                          <span className="truncate">{entry.player.full_name}</span>
                          {rank.iconPath && <img src={rank.iconPath} alt="" className="h-3.5 w-3.5 object-contain" loading="lazy" />}
                          <span>{rank.label}</span>
                        </div>
                      </div>
                      <span className={cn(pageStyles.chip, 'hidden sm:inline-flex')}>{ROLE_LABELS[entry.player.role]}</span>
                      <div className="hidden items-center gap-2 md:flex">
                        <TeamLogo team={team} size="xs" />
                        <span className="text-xs font-bold text-[#D7D7D7]">{team?.name || '—'}</span>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-black tabular-nums text-[#22c55e]">
                          {formatMoney(entry.sale_price, auction)}
                        </div>
                        <div className="text-[10px] font-semibold text-[#A69E98]">
                          Base {formatMoney(entry.base_price, auction)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}

        {tab === 'squads' && (
          <div className="grid gap-4 md:grid-cols-2">
            {teams.map((team) => {
              const squad = squadPlayers(team.id, pool).sort((a, b) => (b.sale_price || 0) - (a.sale_price || 0));
              const teamLeaders = leaders.filter((l) => l.team_id === team.id);
              const issues = teamRequirementIssues(team, auction, pool);
              const spent = team.budget_total - team.budget_remaining;
              const pct = Math.min(100, (spent / Math.max(1, team.budget_total)) * 100);
              return (
                <article
                  key={team.id}
                  data-cursor="blade"
                  className="overflow-hidden rounded-[3px] border border-[#38312D] bg-[#1E1A18]"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#38312D] bg-[#191513] px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <TeamLogo team={team} size="md" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black uppercase tracking-[0.06em] text-[#D7D7D7]">{team.name}</div>
                        <div className="text-[11px] text-[#A69E98]">
                          {squad.length} drafted · {formatMoney(spent, auction)} spent
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-black tabular-nums text-[#ff4655]">{formatMoney(team.budget_remaining, auction)}</div>
                      <div className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#A69E98]">left</div>
                    </div>
                  </div>

                  <div className="px-4 pt-3">
                    <div className={pageStyles.purseTrack}>
                      <div className={pageStyles.purseFill} style={{ width: `${pct}%`, backgroundColor: '#ff4655' }} />
                    </div>
                  </div>

                  <div className="space-y-1.5 p-4">
                    {teamLeaders.map((leader) => (
                      <div
                        key={leader.id}
                        className="flex items-center justify-between gap-2 rounded-[2px] border border-[#ff4655]/35 bg-[#ff4655]/10 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-extrabold text-[#D7D7D7]">
                            {displayIgn(leader.ign) || leader.display_name}
                          </span>
                          <span className="hidden truncate text-[#A69E98] sm:inline">
                            {leader.role ? ROLE_LABELS[leader.role] : 'Captain'}
                          </span>
                        </div>
                        <span className={cn(pageStyles.chip, pageStyles.chipRed)}>
                          <Shield size={9} /> Captain
                        </span>
                      </div>
                    ))}
                    {teamLeaders.length === 0 && squad.length === 0 ? (
                      <div className="py-4 text-center text-xs text-[#A69E98]">No players drafted yet.</div>
                    ) : (
                      squad.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 rounded-[2px] border border-[#38312D] bg-[#191513] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-bold text-[#D7D7D7]">{displayIgn(p.player.ign)}</span>{' '}
                            <span className="text-[#A69E98]">· {ROLE_LABELS[p.player.role]}</span>
                          </div>
                          <span className="shrink-0 font-bold tabular-nums text-[#22c55e]">
                            {formatMoney(p.sale_price, auction)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[#38312D] bg-[#191513] px-4 py-2.5 text-[11px]">
                    {issues.length === 0 ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#22c55e]">
                        <CheckCircle2 size={12} /> Complete roster
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#ff4655]">
                        <AlertCircle size={12} /> {issues.join(' · ')}
                      </span>
                    )}
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-[2px] border border-[#38312D] bg-[#26211F] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#D7D7D7] transition-colors hover:border-[#ff4655] hover:text-[#ff4655]"
                      onClick={() => {
                        const text = [
                          `${team.name} (${team.short_name}) — ${formatMoney(team.budget_remaining, auction)} left`,
                          ...teamLeaders.map((l) => `• ${l.ign || l.display_name} (Captain)`),
                          ...squad.map((p) => `• ${p.player.ign} (${ROLE_LABELS[p.player.role]}) — ${formatMoney(p.sale_price, auction)}`),
                        ].join('\n');
                        void navigator.clipboard?.writeText(text);
                        setCopiedId(team.id);
                        toast.success(`Copied ${team.short_name} roster`);
                        window.setTimeout(() => setCopiedId((cur) => (cur === team.id ? null : cur)), 2000);
                      }}
                    >
                      {copiedId === team.id ? <Check size={11} className="text-[#22c55e]" /> : <Copy size={11} />}
                      {copiedId === team.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {tab === 'unsold' && (
          stats.unsold.length === 0 ? (
            <div className={pageStyles.emptyBox}>
              <span className={pageStyles.emptyIcon}><Users size={22} /></span>
              <div className={pageStyles.emptyTitle}>No unsold players</div>
              <p className={pageStyles.emptyText}>So far, everyone who&apos;s gone up has found a team.</p>
            </div>
          ) : (
            <>
              <RoleLegend className="mt-0 mb-3" />
              <div className={pageStyles.cardGrid}>
              {stats.unsold.map((entry) => {
                const rank = parseRank(entry.player.rank);
                const lotNum = String(entry.lot_order).padStart(2, '0');
                return (
                  <article key={entry.id} data-cursor="blade" className={pageStyles.card}>
                    <div className={pageStyles.cardHeaderBand}>
                      <span className={pageStyles.cardHeaderLeft}>
                        <span className={pageStyles.cardHeaderDot} />
                        <span>Unsold</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={cn(pageStyles.chip, pageStyles.chipUnsold)}>UNSOLD</span>
                        <span className={pageStyles.cardLot}>LOT {lotNum}</span>
                      </div>
                    </div>
                    <div className={pageStyles.tradingBody}>
                      <div className={pageStyles.tradingInfo}>
                        <div className={pageStyles.heroIdentity}>
                          <div className={pageStyles.cardRealName}>{entry.player.full_name}</div>
                          <div className={pageStyles.cardIgn}>{displayIgn(entry.player.ign)}</div>
                        </div>

                        <div className={pageStyles.tradingMetaStack}>
                          <div className={pageStyles.tradingStatRow}>
                            <span className={pageStyles.tradingStatLabel}>Rank</span>
                            <span className={cn(pageStyles.statValue, 'inline-flex items-center gap-1.5 min-w-0')}>
                              {rank.iconPath && <img src={rank.iconPath} alt="" className="h-6 w-6 shrink-0 object-contain" loading="lazy" />}
                              <span className="truncate">{rank.label}</span>
                            </span>
                          </div>
                          <div className={pageStyles.tradingStatRow}>
                            <span className={pageStyles.tradingStatLabel}>Roles</span>
                            <div className="flex items-center gap-1.5">
                              <ValorantRoleBadge role={entry.player.role} />
                              {entry.player.secondary_role && entry.player.secondary_role !== entry.player.role && (
                                <ValorantRoleBadge role={entry.player.secondary_role} />
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-[#38312D] pt-2.5">
                          <span className="text-[11px] font-semibold text-[#A69E98]">
                            K/D <span className="text-[#D7D7D7]">{entry.player.kd != null ? entry.player.kd.toFixed(2) : '—'}</span>
                          </span>
                          <span className={cn(pageStyles.statValue, pageStyles.statValueLg)}>
                            {formatMoney(entry.base_price, auction)}
                          </span>
                        </div>
                      </div>

                      <TradingCardPortrait
                        name={displayIgn(entry.player.ign)}
                        photoUrl={entry.player.photo_url}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
            </>
          )
        )}

        {tab === 'lots' && (
          recentLots.length === 0 ? (
            <div className={pageStyles.emptyBox}>
              <span className={pageStyles.emptyIcon}><Gavel size={22} /></span>
              <div className={pageStyles.emptyTitle}>No lots recorded yet</div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-[3px] border border-[#38312D] bg-[#1E1A18]">
              <div className="flex items-center justify-between border-b border-[#38312D] bg-[#191513] px-4 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#A69E98] sm:px-6">
                <span>Recent Lots</span>
                <span>{recentLots.length} Recorded</span>
              </div>
              <div className="divide-y divide-[#38312D]">
                {recentLots.map((lot) => {
                  const player = pool.find((p) => p.player_id === lot.player_id)?.player;
                  const team = lot.sold_to_team_id
                    ? teams.find((t) => t.id === lot.sold_to_team_id)
                    : lot.leading_team_id
                      ? teams.find((t) => t.id === lot.leading_team_id)
                      : null;
                  const isSold = lot.status === 'sold';
                  return (
                    <div
                      key={lot.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#1c2228] sm:px-6"
                    >
                      <div className="flex items-center gap-3">
                        <span className={pageStyles.cardLot}>LOT {String(lot.lot_number).padStart(2, '0')}</span>
                        <div>
                          <div className="text-sm font-extrabold uppercase tracking-[0.03em] text-[#D7D7D7]">
                            {displayIgn(player?.ign) || 'Unknown player'}
                          </div>
                          <div className="text-[11px] text-[#A69E98]">
                            {formatTime(lot.closed_at || lot.starts_at)} · {lot.bid_count} bid{lot.bid_count === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {team && (
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#D7D7D7]">
                            <TeamLogo team={team} size="xs" />
                            <span className="hidden sm:inline">{team.short_name}</span>
                          </div>
                        )}
                        <span className={cn('text-sm font-black tabular-nums', isSold ? 'text-[#22c55e]' : 'text-[#D7D7D7]')}>
                          {lot.sold_price != null
                            ? formatMoney(lot.sold_price, auction)
                            : lot.current_bid != null
                              ? formatMoney(lot.current_bid, auction)
                              : '—'}
                        </span>
                        <span className={statusChipClass(lot.status)}>{lot.status}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}
      </div>
    </HudPageShell>
  );
}
