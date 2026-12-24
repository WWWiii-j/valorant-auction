import { useMemo, useState } from 'react';
import { Check, Copy, Download, Trophy, Users, Gavel, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { useToast } from '../contexts/ToastContext';
import { PlayerAvatar, TeamLogo } from '../components/Brand';
import { EmptyState, LoadingBlock, SectionTitle, StatusPill } from '../components/common';
import { ROLE_LABELS } from '../types';
import { formatMoney, formatTime, squadPlayers, teamRequirementIssues } from '../lib/format';

type Tab = 'signings' | 'squads' | 'unsold' | 'lots';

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
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState icon={<Trophy size={22} />} title="No results yet" />
      </div>
    );
  }

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <SectionTitle
        eyebrow={`Season ${auction.season} Summary`}
        title="Auction Results"
        subtitle="Who signed where, who's still unsold and how the latest lots went."
        right={
          <div className="flex items-center gap-2">
            <StatusPill status={auction.status} />
            <button type="button" className="btn-ghost !min-h-10 !px-4 !text-[11px]" onClick={exportCsv}>
              <Download size={14} /> Export CSV
            </button>
          </div>
        }
      />

      {/* Highlights */}
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total spent', value: formatMoney(stats.totalSpend, auction), sub: `${stats.sold.length} players sold` },
          { label: 'Average fee', value: formatMoney(stats.avg, auction), sub: 'Across sold lots' },
          {
            label: 'Top signing',
            value: stats.highest ? formatMoney(stats.highest.sale_price, auction) : '—',
            sub: stats.highest ? stats.highest.player.ign : 'No sales yet',
          },
          { label: 'Unsold pool', value: String(stats.unsold.length), sub: 'Eligible for re-auction' },
        ].map((item) => (
          <div key={item.label} className="glass-soft rounded-2xl px-4 py-4 sm:px-5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50">{item.label}</div>
            <div className="mt-2 font-pixel text-xl text-[#D7D7D7] sm:text-2xl">{item.value}</div>
            <div className="mt-1 truncate text-[11px] text-[#D7D7D7]/50">{item.sub}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2">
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
            className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
              tab === key
                ? 'border-[#E15F03] bg-[#E15F03] text-[#14110F]'
                : 'border-[#D7D7D7]/15 bg-[#26211F]/55 text-[#D7D7D7]/80 hover:bg-[#26211F]/80'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="mt-6">
        {tab === 'signings' && (
          stats.sold.length === 0 ? (
            <EmptyState icon={<Trophy size={22} />} title="No signings yet">Signings show up here, priciest first.</EmptyState>
          ) : (
            <div className="glass-soft overflow-hidden rounded-3xl">
              <div className="divide-y divide-white/[0.06]">
                {stats.sold.map((entry, idx) => {
                  const team = teams.find((t) => t.id === entry.team_id);
                  return (
                    <div key={entry.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
                      <span className={`w-7 text-center font-pixel text-xs ${idx < 3 ? 'text-[#F28316]' : 'text-[#D7D7D7]/50'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="sm" role={entry.player.role} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-[#D7D7D7]">{entry.player.ign}</div>
                        <div className="truncate text-xs text-[#D7D7D7]/50">{entry.player.full_name} · {entry.player.college}</div>
                      </div>
                      <span className="chip hidden sm:inline-flex">{ROLE_LABELS[entry.player.role]}</span>
                      <div className="hidden items-center gap-2 md:flex">
                        <TeamLogo team={team} size="xs" />
                        <span className="text-xs font-semibold text-[#D7D7D7]/80">{team?.name || '—'}</span>
                      </div>
                      <div className="text-right">
                        <div className="font-pixel text-sm text-[#D7D7D7]">{formatMoney(entry.sale_price, auction)}</div>
                        <div className="text-[10px] text-[#D7D7D7]/50">Base {formatMoney(entry.base_price, auction)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}

        {tab === 'squads' && (
          <div className="grid gap-5 md:grid-cols-2">
            {teams.map((team) => {
              const squad = squadPlayers(team.id, pool).sort((a, b) => (b.sale_price || 0) - (a.sale_price || 0));
              const teamLeaders = leaders.filter((l) => l.team_id === team.id);
              const issues = teamRequirementIssues(team, auction, pool);
              return (
                <div key={team.id} data-cursor="blade" className="glass-soft rounded-3xl p-5">
                  <div className="flex items-center justify-between gap-3 border-b border-[#D7D7D7]/10 pb-4">
                    <div className="flex items-center gap-3">
                      <TeamLogo team={team} size="md" />
                      <div>
                        <div className="font-pixel text-sm uppercase text-[#D7D7D7]">{team.name}</div>
                        <div className="text-xs text-[#D7D7D7]/65">
                          {squad.length} players · {formatMoney(team.budget_total - team.budget_remaining, auction)} spent
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-pixel text-xs text-[#D7D7D7]">{formatMoney(team.budget_remaining, auction)}</div>
                      <div className="text-[10px] text-[#D7D7D7]/50">left</div>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    {teamLeaders.map((leader) => (
                      <div key={leader.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#F28316]/25 bg-[#E15F03]/10 px-3 py-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <PlayerAvatar name={leader.display_name} photoUrl={leader.photo_url} size="xs" />
                          <div className="min-w-0 truncate">
                            <span className="font-bold text-[#D7D7D7]">{leader.display_name}</span>{' '}
                            <span className="text-[#F28316]">· Leader (Player)</span>
                          </div>
                        </div>
                        <span className="chip !border-[#F28316]/40 !bg-[#E15F03]/15 !text-[9px] !text-[#F28316]">Captain</span>
                      </div>
                    ))}
                    {teamLeaders.length === 0 && squad.length === 0 ? (
                      <div className="py-4 text-center text-xs text-[#D7D7D7]/50">No players drafted yet.</div>
                    ) : (
                      squad.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#14110F]/65 px-3 py-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-bold text-[#D7D7D7]">{p.player.ign}</span>{' '}
                            <span className="text-[#D7D7D7]/50">· {ROLE_LABELS[p.player.role]}</span>
                          </div>
                          <span className="font-pixel text-[11px] text-[#D7D7D7]/90">{formatMoney(p.sale_price, auction)}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#D7D7D7]/10 pt-3 text-[11px]">
                    {issues.length === 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-[#F28316]"><CheckCircle2 size={12} /> Complete roster</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[#F28316]"><AlertCircle size={12} /> {issues.join(' · ')}</span>
                    )}
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D7D7D7]/15 bg-[#26211F]/60 px-2.5 py-1 text-[10px] font-bold text-[#D7D7D7]/80 hover:bg-[#26211F] hover:text-[#D7D7D7]"
                      onClick={() => {
                        const text = [
                          `${team.name} (${team.short_name}) — ${formatMoney(team.budget_remaining, auction)} left`,
                          ...teamLeaders.map((l) => `• ${l.display_name} (Leader · Player)`),
                          ...squad.map((p) => `• ${p.player.ign} (${ROLE_LABELS[p.player.role]}) — ${formatMoney(p.sale_price, auction)}`),
                        ].join('\n');
                        void navigator.clipboard?.writeText(text);
                        setCopiedId(team.id);
                        toast.success(`Copied ${team.short_name} roster`);
                        window.setTimeout(() => setCopiedId((cur) => (cur === team.id ? null : cur)), 2000);
                      }}
                    >
                      {copiedId === team.id ? <Check size={11} className="text-[#F28316]" /> : <Copy size={11} />}
                      {copiedId === team.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'unsold' && (
          stats.unsold.length === 0 ? (
            <EmptyState icon={<Users size={22} />} title="No unsold players">So far, everyone who's gone up has found a team.</EmptyState>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stats.unsold.map((entry) => (
                <div key={entry.id} data-cursor="blade" className="glass-soft flex items-center gap-3 rounded-2xl p-4">
                  <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="md" role={entry.player.role} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-pixel text-sm uppercase text-[#D7D7D7]">{entry.player.ign}</div>
                    <div className="truncate text-xs text-[#D7D7D7]/65">{entry.player.college}</div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="chip !text-[9px]">{ROLE_LABELS[entry.player.role]}</span>
                      <span className="text-[11px] text-[#D7D7D7]/50">Base {formatMoney(entry.base_price, auction)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'lots' && (
          recentLots.length === 0 ? (
            <EmptyState icon={<Gavel size={22} />} title="No lots recorded yet" />
          ) : (
            <div className="glass-soft overflow-hidden rounded-3xl">
              <div className="divide-y divide-white/[0.06]">
                {recentLots.map((lot) => {
                  const player = pool.find((p) => p.player_id === lot.player_id)?.player;
                  const team = lot.sold_to_team_id
                    ? teams.find((t) => t.id === lot.sold_to_team_id)
                    : lot.leading_team_id
                      ? teams.find((t) => t.id === lot.leading_team_id)
                      : null;
                  return (
                    <div key={lot.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
                      <div className="flex items-center gap-3">
                        <span className="font-pixel text-[11px] text-[#D7D7D7]/50">#{String(lot.lot_number).padStart(2, '0')}</span>
                        <div>
                          <div className="text-sm font-bold text-[#D7D7D7]">{player?.ign || 'Unknown player'}</div>
                          <div className="text-xs text-[#D7D7D7]/50">
                            {formatTime(lot.closed_at || lot.starts_at)} · {lot.bid_count} bid{lot.bid_count === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {team && (
                          <div className="flex items-center gap-1.5 text-xs text-[#D7D7D7]/80">
                            <TeamLogo team={team} size="xs" />
                            <span className="hidden sm:inline">{team.short_name}</span>
                          </div>
                        )}
                        <span className="font-pixel text-xs text-[#D7D7D7]">
                          {lot.sold_price != null ? formatMoney(lot.sold_price, auction) : lot.current_bid != null ? formatMoney(lot.current_bid, auction) : '—'}
                        </span>
                        <StatusPill status={lot.status} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
