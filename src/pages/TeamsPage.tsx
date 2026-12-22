import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Radio, Users, Wallet } from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { PlayerAvatar, TeamLogo } from '../components/Brand';
import { EmptyState, LoadingBlock, Modal, SectionTitle, StatusPill } from '../components/common';
import { ROLE_LABELS, ROLE_ORDER, type Team } from '../types';
import {
  effectiveMaxSquad,
  effectiveMinSquad,
  formatMoney,
  roleCounts,
  squadPlayers,
  teamRequirementIssues,
} from '../lib/format';

export default function TeamsPage() {
  const { state, loading } = useAuction();
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);

  const auction = state?.auction;
  const teams = state?.teams || [];
  const pool = state?.pool || [];
  const leaders = state?.leaders || [];

  const totals = useMemo(() => {
    const active = teams.filter((t) => t.is_active);
    const totalBudget = active.reduce((s, t) => s + t.budget_total, 0);
    const totalSpent = active.reduce((s, t) => s + (t.budget_total - t.budget_remaining), 0);
    const totalSigned = pool.filter((p) => p.pool_status === 'sold').length;
    return { activeCount: active.length, totalBudget, totalSpent, totalRemaining: totalBudget - totalSpent, totalSigned };
  }, [teams, pool]);

  if (loading && !state) return <LoadingBlock label="Loading teams…" />;
  if (!auction) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState icon={<Users size={22} />} title="No auction found">Come back once the season's been set up.</EmptyState>
      </div>
    );
  }

  const selectedTeam: Team | null = selectedTeamId ? teams.find((t) => t.id === selectedTeamId) || null : null;
  const selectedSquad = selectedTeam ? squadPlayers(selectedTeam.id, pool) : [];
  const selectedLeaders = selectedTeam ? leaders.filter((l) => l.team_id === selectedTeam.id) : [];

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <SectionTitle
        eyebrow="Franchises"
        title="Teams & Budgets"
        subtitle="Who's been signed, who's got money left, and which roles still need filling."
        right={
          <Link to="/live" className="btn-ghost !min-h-10 !px-4 !text-[11px]">
            <Radio size={14} /> Live Room
          </Link>
        }
      />

      {/* Summary strip */}
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Active teams', value: String(totals.activeCount), sub: `${teams.length} total` },
          { label: 'Combined purse', value: formatMoney(totals.totalBudget, auction), sub: 'Season cap' },
          { label: 'Total spent', value: formatMoney(totals.totalSpent, auction), sub: `${totals.totalSigned} signings` },
          { label: 'Remaining purse', value: formatMoney(totals.totalRemaining, auction), sub: 'Still available' },
        ].map((item) => (
          <div key={item.label} className="glass-soft rounded-2xl px-4 py-4 sm:px-5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50">{item.label}</div>
            <div className="mt-2 font-pixel text-xl text-[#D7D7D7] sm:text-2xl">{item.value}</div>
            <div className="mt-1 text-[11px] text-[#D7D7D7]/50">{item.sub}</div>
          </div>
        ))}
      </div>

      {/* Teams grid */}
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {teams.map((team) => {
          const squad = squadPlayers(team.id, pool);
          const counts = roleCounts(team.id, pool);
          const issues = teamRequirementIssues(team, auction, pool);
          const spent = team.budget_total - team.budget_remaining;
          const spendPct = Math.min(100, (spent / Math.max(1, team.budget_total)) * 100);
          const minSize = effectiveMinSquad(auction, team);
          const maxSize = effectiveMaxSquad(auction, team);

          return (
            <button
              key={team.id}
              type="button"
              data-cursor="blade"
              onClick={() => setSelectedTeamId(team.id)}
              className="glass-soft group relative overflow-hidden rounded-[1.75rem] p-5 text-left transition-all hover:border-[#F28316]/35 hover:bg-[#26211F]/55 sm:p-6"
            >
              <div
                className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-15 blur-3xl transition-opacity group-hover:opacity-25"
                style={{ backgroundColor: team.primary_color }}
              />
              <div className="relative flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <TeamLogo team={team} size="lg" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-pixel text-base uppercase text-[#D7D7D7]">{team.name}</h3>
                      {!team.is_active && <StatusPill status="withdrawn" />}
                    </div>
                    <div className="mt-1 text-xs text-[#D7D7D7]/65">
                      {team.short_name} · Squad {squad.length}/{maxSize} <span className="text-[#D7D7D7]/35">(min {minSize})</span>
                    </div>
                    {(() => {
                      const teamLeaders = leaders.filter((l) => l.team_id === team.id);
                      if (!teamLeaders.length) return null;
                      return (
                        <div className="mt-1 text-[11px] font-semibold text-[#F28316]">
                          Captain (Player): {teamLeaders.map((l) => l.display_name).join(', ')}
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-pixel text-base text-[#D7D7D7]">{formatMoney(team.budget_remaining, auction)}</div>
                  <div className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#D7D7D7]/50">Left</div>
                </div>
              </div>

              {/* Budget bar */}
              <div className="relative mt-5">
                <div className="flex items-center justify-between text-[11px] text-[#D7D7D7]/65">
                  <span className="inline-flex items-center gap-1"><Wallet size={11} /> Spent {formatMoney(spent, auction)}</span>
                  <span>{Math.round(spendPct)}% used</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#26211F]/80">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${spendPct}%`, backgroundColor: team.primary_color }}
                  />
                </div>
              </div>

              {/* Role distribution */}
              <div className="relative mt-4 flex flex-wrap gap-1.5">
                {ROLE_ORDER.map((role) => {
                  const limit = auction.role_limits[role];
                  const missing = limit?.min ? counts[role] < limit.min : false;
                  return (
                    <span
                      key={role}
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em] ${
                        missing
                          ? 'border-[#F28316]/40 bg-[#E15F03]/15 text-[#F28316]'
                          : counts[role] > 0
                            ? 'border-[#D7D7D7]/20 bg-[#26211F]/80 text-[#D7D7D7]'
                            : 'border-[#D7D7D7]/10 bg-[#26211F]/55 text-[#D7D7D7]/50'
                      }`}
                    >
                      {ROLE_LABELS[role]} {counts[role]}
                      {limit?.max != null ? `/${limit.max}` : ''}
                    </span>
                  );
                })}
              </div>

              {/* Recent squad preview + status */}
              <div className="relative mt-4 flex items-center justify-between border-t border-[#D7D7D7]/10 pt-3.5 text-xs">
                {issues.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-[#F28316]">
                    <AlertCircle size={13} /> {issues[0]}
                    {issues.length > 1 ? ` (+${issues.length - 1})` : ''}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[#F28316]">
                    <CheckCircle2 size={13} /> Roster requirements met
                  </span>
                )}
                <span className="font-semibold text-[#D7D7D7]/80 group-hover:text-[#D7D7D7]">View squad →</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Team detail modal */}
      <Modal
        open={Boolean(selectedTeam)}
        onClose={() => setSelectedTeamId(null)}
        title={selectedTeam ? selectedTeam.name : 'Team'}
        subtitle={
          selectedTeam
            ? `${formatMoney(selectedTeam.budget_remaining, auction)} remaining of ${formatMoney(selectedTeam.budget_total, auction)} · ${selectedSquad.length}/${effectiveMaxSquad(auction, selectedTeam)} players`
            : undefined
        }
        size="lg"
      >
        {selectedTeam && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#E15F03]/[0.025] p-4">
              <TeamLogo team={selectedTeam} size="xl" />
              <div className="min-w-0 flex-1">
                <div className="font-pixel text-lg uppercase text-[#D7D7D7]">{selectedTeam.name}</div>
                <div className="mt-1 text-xs text-[#D7D7D7]/65">Code: {selectedTeam.short_name}</div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {teamRequirementIssues(selectedTeam, auction, pool).length === 0 ? (
                    <span className="chip !border-[#F28316]/45 !bg-[#E15F03]/15 !text-[#F28316]">
                      <CheckCircle2 size={11} /> Ready for tournament
                    </span>
                  ) : (
                    teamRequirementIssues(selectedTeam, auction, pool).map((issue) => (
                      <span key={issue} className="chip !border-[#F28316]/40 !bg-[#E15F03]/15 !text-[#F28316]">
                        <AlertCircle size={11} /> {issue}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50">Spent</div>
                <div className="mt-1 font-pixel text-xl text-[#D7D7D7]">
                  {formatMoney(selectedTeam.budget_total - selectedTeam.budget_remaining, auction)}
                </div>
              </div>
            </div>

            {selectedLeaders.length === 0 && selectedSquad.length === 0 ? (
              <EmptyState icon={<Users size={20} />} title="No signings yet">
                Anyone {selectedTeam.name} wins at auction shows up here right away.
              </EmptyState>
            ) : (
              <div className="space-y-2">
                {selectedLeaders.map((leader) => (
                  <div
                    key={leader.id}
                    className="flex items-center gap-3 rounded-2xl border border-[#F28316]/30 bg-[#E15F03]/10 px-4 py-3"
                  >
                    <PlayerAvatar name={leader.display_name} photoUrl={leader.photo_url} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-[#D7D7D7]">{leader.display_name}</div>
                      <div className="truncate text-xs text-[#D7D7D7]/65">
                        {leader.college || 'Team Captain'}
                      </div>
                    </div>
                    <span className="chip !border-[#F28316]/45 !bg-[#E15F03]/20 !text-[#F28316]">Leader · Player</span>
                  </div>
                ))}
                {selectedSquad
                  .sort((a, b) => (b.sale_price || 0) - (a.sale_price || 0))
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 px-4 py-3"
                    >
                      <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="sm" role={entry.player.role} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-[#D7D7D7]">{entry.player.ign}</div>
                        <div className="truncate text-xs text-[#D7D7D7]/65">
                          {entry.player.full_name} · {entry.player.college}
                        </div>
                      </div>
                      <span className="chip hidden sm:inline-flex">{ROLE_LABELS[entry.player.role]}</span>
                      <span className="chip hidden md:inline-flex">{entry.player.rank}</span>
                      <div className="text-right">
                        <div className="font-pixel text-xs text-[#D7D7D7]">{formatMoney(entry.sale_price, auction)}</div>
                        <div className="text-[10px] text-[#D7D7D7]/50">Base {formatMoney(entry.base_price, auction)}</div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
