import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Radio, Shield, Users, Wallet } from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { TeamLogo } from '../components/Brand';
import { EmptyState, LoadingBlock, SectionTitle, StatusPill } from '../components/common';
import { TabularNumber } from '../components/TabularNumber';
import { ROLE_LABELS, ROLE_ORDER, type Auction, type AuctionPlayerView, type PublicLeader, type Team } from '../types';
import { cn, effectiveMaxSquad, effectiveMinSquad, formatMoney, roleCounts, squadPlayers, teamRequirementIssues } from '../lib/format';
import { parseRank } from '../lib/ranks';
import { scrollToElement } from '../lib/smoothScroll';

function PlayerSilhouette() {
  return (
    <svg viewBox="0 0 96 120" className="h-full w-full" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="48" cy="43" r="19" fill="#D7D7D7" fillOpacity="0.2" />
      <path d="M15 120 L19 89 L35 72 L46 79 L50 79 L61 72 L77 89 L81 120 Z" fill="#D7D7D7" fillOpacity="0.14" />
      <path d="M35 72 L48 82 L61 72 L56 66 L48 71 L40 66 Z" fill="#D7D7D7" fillOpacity="0.23" />
      <path d="M48 50 L55 63 L48 78 L41 63 Z" fill="#E15F03" fillOpacity="0.65" />
      <path d="M20 120 L24 96 L33 84 L30 120 Z" fill="#F28316" fillOpacity="0.28" />
    </svg>
  );
}

function PlayerPortrait({ photoUrl }: { photoUrl?: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [photoUrl]);
  const showPhoto = Boolean(photoUrl) && !failed;
  return (
    <div className="player-portrait-frame absolute left-1/2 top-0 z-20" aria-hidden="true">
      <div className="player-portrait-inner">
        {showPhoto ? (
          <img
            src={photoUrl!}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <PlayerSilhouette />
        )}
      </div>
    </div>
  );
}

function RankEmblem({ rank }: { rank: string }) {
  const meta = parseRank(rank);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [meta.iconPath]);
  const showIcon = Boolean(meta.iconPath) && !failed;

  if (!showIcon) {
    return (
      <span className="mt-1.5 inline-flex max-w-full items-center rounded-md border border-[#D7D7D7]/15 bg-[#14110F]/70 px-2 py-1 font-pixel text-[14px] uppercase leading-none tracking-[0.04em] text-[#D7D7D7]/85">
        {meta.label}
      </span>
    );
  }

  return (
    <span className="mt-1 flex min-w-0 items-center gap-1.5">
      <img
        src={meta.iconPath!}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_4px_8px_rgba(20,17,15,0.5)]"
      />
      <span className="truncate font-pixel text-[14px] uppercase leading-none tracking-[0.04em] text-[#D7D7D7]/85">
        {meta.label}
      </span>
    </span>
  );
}

function PlayerCard({ entry, auction, captain = false, photoUrl }: { entry: AuctionPlayerView; auction: Auction; captain?: boolean; photoUrl?: string | null }) {
  const secondary = entry.player.secondary_role;
  return (
    <article className={cn('player-card group relative flex h-full flex-col pt-14', captain && 'captain-card')}>
      <PlayerPortrait photoUrl={photoUrl ?? entry.player.photo_url} />
      <div className="angle-frame flex flex-1">
        <div className="angle-panel player-card-panel flex flex-1 flex-col px-4 pb-4 pt-16">
          <div className="text-center">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {captain && (
                <span className="chip !border-[#F28316]/60 !bg-[#E15F03]/25 !text-[#F28316]">
                  <Shield size={11} /> Captain
                </span>
              )}
              <span className="chip !border-[#F28316]/40 !bg-[#E15F03]/12 !text-[#F28316]">
                {ROLE_LABELS[entry.player.role]}
              </span>
              {secondary && secondary !== entry.player.role && (
                <span className="chip !text-[#D7D7D7]/65">{ROLE_LABELS[secondary]}</span>
              )}
            </div>
            <h4 className="mt-2.5 break-words font-pixel text-[26px] uppercase leading-none tracking-[0.04em] text-[#D7D7D7]">
              {entry.player.ign}
            </h4>
            <p className="mt-1.5 truncate text-[11px] font-medium text-[#D7D7D7]/55">{entry.player.full_name}</p>
            <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D7D7D7]/35">
              {entry.player.college}
            </p>
          </div>

          <div className="mt-auto pt-5">
            <div className="flex items-end justify-between gap-3 border-t border-[#D7D7D7]/10 pt-3.5">
              <div className="min-w-0">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-[#D7D7D7]/40">Rank</div>
                <RankEmblem rank={entry.player.rank} />
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-[#D7D7D7]/40">Paid</div>
                <div className="mt-1 font-pixel text-[22px] leading-none text-[#F28316]">
                  <TabularNumber value={formatMoney(entry.sale_price, auction)} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function CaptainCard({ leader, team }: { leader: PublicLeader; team: Team }) {
  return (
    <article className="player-card captain-card group relative flex h-full flex-col pt-14">
      <PlayerPortrait photoUrl={leader.photo_url} />
      <div className="angle-frame flex flex-1">
        <div className="angle-panel player-card-panel flex flex-1 flex-col px-4 pb-4 pt-16">
          <div className="text-center">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="chip !border-[#F28316]/60 !bg-[#E15F03]/25 !text-[#F28316]">
                <Shield size={11} /> Captain
              </span>
              <span className="chip !text-[#D7D7D7]/65">Player</span>
            </div>
            <h4 className="mt-2.5 break-words font-pixel text-[26px] uppercase leading-none tracking-[0.04em] text-[#D7D7D7]">
              {leader.display_name}
            </h4>
            <p className="mt-1.5 truncate text-[11px] font-medium text-[#D7D7D7]/55">
              {leader.college || 'Team captain'}
            </p>
            <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D7D7D7]/35">
              {team.name}
            </p>
          </div>

          <div className="mt-auto pt-5">
            <div className="flex items-end justify-between gap-3 border-t border-[#D7D7D7]/10 pt-3.5">
              <div className="min-w-0">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-[#D7D7D7]/40">Role</div>
                <div className="mt-1.5 inline-flex items-center gap-1.5 font-pixel text-[16px] uppercase leading-none tracking-[0.04em] text-[#F28316]">
                  <Shield size={13} /> Team Captain
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-[#D7D7D7]/40">Franchise</div>
                <div className="mt-1 font-pixel text-[22px] leading-none text-[#D7D7D7]">{team.short_name}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function leaderMatchesPlayer(leader: PublicLeader, entry: AuctionPlayerView): boolean {
  const target = normalizeName(leader.display_name);
  if (!target) return false;
  return [entry.player.full_name, entry.player.ign, entry.player.ign.split('#')[0]]
    .some((name) => normalizeName(name) === target);
}

export default function TeamsPage() {
  const { state, loading } = useAuction();
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [scrollRequest, setScrollRequest] = useState(0);
  const squadContentRef = useRef<HTMLDivElement | null>(null);

  const auction = state?.auction;
  const teams = state?.teams || [];
  const pool = state?.pool || [];
  const leaders = state?.leaders || [];

  useEffect(() => {
    if (scrollRequest === 0) return;
    const target = squadContentRef.current;
    if (!target) return;
    scrollToElement(target, { block: 'center' });
  }, [scrollRequest]);

  const selectTeam = (teamId: string) => {
    setSelectedTeamId(teamId);
    setScrollRequest((count) => count + 1);
  };

  const totals = useMemo(() => {
    const active = teams.filter((t) => t.is_active);
    const totalSpent = active.reduce((sum, team) => sum + (team.budget_total - team.budget_remaining), 0);
    const totalSigned = pool.filter((entry) => entry.pool_status === 'sold').length;
    return { activeCount: active.length, totalSpent, totalSigned };
  }, [teams, pool]);

  if (loading && !state) return <LoadingBlock label="Loading teams…" />;
  if (!auction) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState icon={<Users size={22} />} title="No auction found">Come back once the season's been set up.</EmptyState>
      </div>
    );
  }

  const selectedTeam: Team | null = teams.find((team) => team.id === selectedTeamId) ?? teams[0] ?? null;
  const selectedSquad = selectedTeam
    ? squadPlayers(selectedTeam.id, pool).slice().sort((a, b) => {
        const rankDiff = parseRank(b.player.rank).score - parseRank(a.player.rank).score;
        if (rankDiff !== 0) return rankDiff;
        const priceDiff = (b.sale_price || 0) - (a.sale_price || 0);
        if (priceDiff !== 0) return priceDiff;
        return a.player.ign.localeCompare(b.player.ign);
      })
    : [];
  const selectedLeaders = selectedTeam ? leaders.filter((leader) => leader.team_id === selectedTeam.id) : [];
  const captainEntries = selectedLeaders.map((leader) => ({
    leader,
    matchedEntry: selectedSquad.find((entry) => leaderMatchesPlayer(leader, entry)) ?? null,
  }));
  const matchedCaptainPlayerIds = new Set(
    captainEntries.flatMap(({ matchedEntry }) => (matchedEntry ? [matchedEntry.id] : [])),
  );
  const remainingSquad = selectedSquad.filter((entry) => !matchedCaptainPlayerIds.has(entry.id));
  const standaloneCaptainCount = captainEntries.filter(({ matchedEntry }) => !matchedEntry).length;
  const rosterCount = selectedSquad.length + standaloneCaptainCount;
  const selectedCounts = selectedTeam ? roleCounts(selectedTeam.id, pool) : null;
  const selectedIssues = selectedTeam ? teamRequirementIssues(selectedTeam, auction, pool) : [];
  const selectedSpent = selectedTeam ? selectedTeam.budget_total - selectedTeam.budget_remaining : 0;
  const selectedSpendPct = selectedTeam ? Math.min(100, (selectedSpent / Math.max(1, selectedTeam.budget_total)) * 100) : 0;

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <SectionTitle
        eyebrow="Franchises"
        title="Teams & Budgets"
        subtitle="Pick a franchise to inspect its roster, roles, ranks, and auction spend."
        right={
          <Link to="/live" className="btn-ghost !min-h-10 !px-4 !text-[11px]">
            <Radio size={14} /> Live Room
          </Link>
        }
      />

      <section aria-labelledby="franchise-picker-heading" className="mt-7">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 id="franchise-picker-heading" className="font-pixel text-[15px] uppercase tracking-[0.1em] text-[#D7D7D7]">Pick a franchise</h3>
            <p className="mt-1 text-xs text-[#D7D7D7]/55">
              {totals.activeCount} active team{totals.activeCount === 1 ? '' : 's'} · {totals.totalSigned} signing{totals.totalSigned === 1 ? '' : 's'} ·{' '}
              <span className="font-pixel text-[14px] tracking-wide text-[#F28316]"><TabularNumber value={formatMoney(totals.totalSpent, auction)} /></span> spent
            </p>
          </div>
          <span className="hidden text-[10px] font-bold uppercase tracking-[0.12em] text-[#D7D7D7]/35 sm:inline">Click a crest to load its squad</span>
        </div>

        {teams.length === 0 ? (
          <div className="mt-4">
            <EmptyState icon={<Users size={20} />} title="No teams yet">Franchises will appear here once the auction desk adds them.</EmptyState>
          </div>
        ) : (
          <div role="group" aria-label="Teams" data-lenis-prevent className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-8">
            {teams.map((team) => {
              const active = selectedTeam?.id === team.id;
              return (
                <span
                  key={team.id}
                  className={cn(
                    'angle-frame-sm team-tab-frame block min-w-[84px] flex-1 shrink-0 lg:min-w-0',
                    active ? 'bg-[#F28316]' : 'bg-[#D7D7D7]/12 hover:bg-[#D7D7D7]/28',
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectTeam(team.id)}
                    title={team.name}
                    className={cn(
                      'angle-panel-sm flex h-full w-full flex-col items-center gap-2 px-2 py-3 text-center transition-colors focus-visible:outline-none',
                      active ? 'bg-[#E15F03]/20' : 'bg-[#26211F]/85 hover:bg-[#26211F]',
                    )}
                  >
                    <TeamLogo team={team} size="md" />
                    <span className="block w-full">
                      <span className={cn(
                        'block font-pixel text-[14px] uppercase leading-none tracking-[0.08em]',
                        active ? 'text-[#F28316]' : 'text-[#D7D7D7]',
                      )}>
                        {team.short_name}
                      </span>
                      <span className="mt-1 block truncate text-[9px] font-semibold uppercase tracking-[0.05em] text-[#D7D7D7]/45">
                        {team.name}
                      </span>
                    </span>
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </section>

      {selectedTeam && selectedCounts && (
        <>
          <section className="mt-5">
            <div className="angle-frame">
              <div className="angle-panel bg-[#26211F]/90 p-5 sm:p-6">
                <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex items-center gap-4">
                    <TeamLogo team={selectedTeam} size="lg" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-pixel text-[24px] uppercase leading-none tracking-tight text-[#D7D7D7] sm:text-[28px]">
                          {selectedTeam.name}
                        </h3>
                        {!selectedTeam.is_active && <StatusPill status="withdrawn" />}
                      </div>
                      <p className="mt-1.5 text-xs text-[#D7D7D7]/60">
                        {selectedTeam.short_name} · Squad {selectedSquad.length}/{effectiveMaxSquad(auction, selectedTeam)}{' '}
                        <span className="text-[#D7D7D7]/35">(min {effectiveMinSquad(auction, selectedTeam)})</span>
                      </p>
                      {selectedLeaders.length > 0 && (
                        <p className="mt-1 text-[11px] font-semibold text-[#F28316]">
                          Captain: {selectedLeaders.map((leader) => leader.display_name).join(', ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-6 gap-y-2 border-t border-[#D7D7D7]/10 pt-4 sm:flex sm:items-center sm:gap-8 xl:border-0 xl:pt-0">
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/45">Spent</div>
                      <div className="mt-1 flex items-center gap-1.5 font-pixel text-xl leading-none text-[#D7D7D7]">
                        <Wallet size={14} className="shrink-0 text-[#D7D7D7]/55" />
                        <TabularNumber value={formatMoney(selectedSpent, auction)} />
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/45">Remaining</div>
                      <div className="mt-1 font-pixel text-xl leading-none text-[#F28316]">
                        <TabularNumber value={formatMoney(selectedTeam.budget_remaining, auction)} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="flex items-center justify-between text-[11px] text-[#D7D7D7]/55">
                    <span>Budget used</span>
                    <span><TabularNumber value={`${Math.round(selectedSpendPct)}%`} /></span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#14110F]/80">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${selectedSpendPct}%`, backgroundColor: selectedTeam.primary_color }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {ROLE_ORDER.map((role) => {
                    const limit = auction.role_limits[role];
                    const minimum = limit?.min ?? 0;
                    const missing = selectedCounts[role] < minimum;
                    return (
                      <span
                        key={role}
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em]',
                          missing
                            ? 'border-[#F28316]/40 bg-[#E15F03]/15 text-[#F28316]'
                            : selectedCounts[role] > 0
                              ? 'border-[#D7D7D7]/20 bg-[#26211F]/80 text-[#D7D7D7]'
                              : 'border-[#D7D7D7]/10 bg-[#14110F]/55 text-[#D7D7D7]/45',
                        )}
                      >
                        {ROLE_LABELS[role]} {selectedCounts[role]}
                        {limit?.max != null ? `/${limit.max}` : ''}
                      </span>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {selectedIssues.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F28316]/40 bg-[#E15F03]/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.07em] text-[#F28316]">
                      <CheckCircle2 size={12} /> Roster requirements met
                    </span>
                  ) : (
                    selectedIssues.map((issue) => (
                      <span
                        key={issue}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#F28316]/40 bg-[#E15F03]/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.07em] text-[#F28316]"
                      >
                        <AlertCircle size={12} /> {issue}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>

          <section aria-labelledby="signed-squad-heading" className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#D7D7D7]/10 pb-4">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">Team roster</div>
                <h3 id="signed-squad-heading" className="mt-1.5 font-pixel text-[22px] uppercase leading-none tracking-tight text-[#D7D7D7] sm:text-[26px]">
                  {selectedTeam.name}{' '}
                  <span className="text-[#D7D7D7]/35">/ {rosterCount} player{rosterCount === 1 ? '' : 's'}</span>
                </h3>
              </div>
              {rosterCount > 0 && (
                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#D7D7D7]/40">Captain first · rank order</span>
              )}
            </div>

            <div ref={squadContentRef}>
              {rosterCount === 0 ? (
                <div className="mt-6">
                  <EmptyState icon={<Users size={20} />} title="No players yet">
                    When {selectedTeam.name} signs players or names a captain, their cards show up here.
                  </EmptyState>
                </div>
              ) : (
                <div className="mt-12 grid grid-cols-1 gap-x-5 gap-y-16 lg:grid-cols-3">
                  {captainEntries.map(({ leader, matchedEntry }) =>
                    matchedEntry ? (
                      <PlayerCard
                        key={`captain-${leader.id}`}
                        entry={matchedEntry}
                        auction={auction}
                        captain
                        photoUrl={matchedEntry.player.photo_url || leader.photo_url}
                      />
                    ) : (
                      <CaptainCard key={`captain-${leader.id}`} leader={leader} team={selectedTeam} />
                    ),
                  )}
                  {remainingSquad.map((entry) => (
                    <PlayerCard key={entry.id} entry={entry} auction={auction} />
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
