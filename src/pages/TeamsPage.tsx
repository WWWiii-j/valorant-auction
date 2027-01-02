import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, CheckCircle2, ChevronRight, Radio, Shield, Users, Wallet } from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { TeamLogo } from '../components/Brand';
import { LoadingBlock } from '../components/common';
import { TabularNumber } from '../components/TabularNumber';
import { BroadcastAvatar, HudCard, HudPageShell } from '../components/hud/TacticalHud';
import { BroadcastTrackerLink, CaptainDetailModal, PlayerDetailModal } from '../components/hud/PlayerDetailModal';
import pageStyles from '../components/hud/HudPages.module.css';
import { ROLE_LABELS, ROLE_ORDER, type Auction, type AuctionPlayerView, type PublicLeader, type Team } from '../types';
import { cn, displayIgn, effectiveMaxSquad, effectiveMinSquad, formatMoney, roleCounts, squadPlayers, teamRequirementIssues } from '../lib/format';
import { parseRank } from '../lib/ranks';
import { scrollToElement } from '../lib/smoothScroll';
import { isValidTrackerUrl } from '../lib/tracker';

function PlayerCard({
  entry,
  auction,
  captain = false,
  photoUrl,
  onSelect,
}: {
  entry: AuctionPlayerView;
  auction: Auction;
  captain?: boolean;
  photoUrl?: string | null;
  onSelect: () => void;
}) {
  const secondary = entry.player.secondary_role;
  const rankMeta = parseRank(entry.player.rank);
  const [iconFailed, setIconFailed] = useState(false);
  useEffect(() => { setIconFailed(false); }, [rankMeta.iconPath]);
  const lotNum = entry.lot_order ? String(entry.lot_order).padStart(2, '0') : 'CP';

  return (
    <div
      role="button"
      tabIndex={0}
      data-cursor="blade"
      onClick={onSelect}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
      className={cn('h-full', pageStyles.cardGridItem, pageStyles.cardInteractive)}
    >
      <article className={cn(pageStyles.card, captain ? pageStyles.cardAccentTop : pageStyles.cardAccentSold)}>
        <div className={pageStyles.cardHeaderBand}>
          <span className={pageStyles.cardHeaderLeft}>
            <span className={cn(pageStyles.cardHeaderDot, captain ? pageStyles.cardHeaderDotLive : pageStyles.cardHeaderDotSold)} />
            <span>{captain ? 'Team Captain' : 'Signed Player'}</span>
          </span>
          <div className="flex items-center gap-1.5">
            {captain && (
              <span className={cn(pageStyles.chip, pageStyles.chipRed)}>
                <Shield size={10} /> CAP
              </span>
            )}
            <span className={cn(pageStyles.cardLot, captain ? pageStyles.cardLotLive : pageStyles.cardLotSold)}>
              {entry.lot_order ? `LOT ${lotNum}` : 'SIGNED'}
            </span>
          </div>
        </div>

        <div className={pageStyles.cardBody}>
          <span className={pageStyles.cardWatermark} aria-hidden="true">{lotNum}</span>

          <div className={pageStyles.heroRow}>
            <BroadcastAvatar
              name={displayIgn(entry.player.ign)}
              photoUrl={photoUrl ?? entry.player.photo_url}
            />
            <div className={pageStyles.heroIdentity}>
              <div className={pageStyles.cardRealName}>{entry.player.full_name}</div>
              <div className={pageStyles.cardIgn}>{displayIgn(entry.player.ign)}</div>
              <div className={pageStyles.heroRoleLine}>
                <span className={pageStyles.chip}>
                  {ROLE_LABELS[entry.player.role]}
                  {secondary && secondary !== entry.player.role ? ` / ${ROLE_LABELS[secondary]}` : ''}
                </span>
              </div>
            </div>
          </div>

          {entry.player.main_agents && entry.player.main_agents.length > 0 && (
            <div className="relative z-[1] mb-3.5 flex flex-wrap gap-1.5">
              {entry.player.main_agents.slice(0, 3).map((agent) => (
                <span key={agent} className={pageStyles.chip}>{agent}</span>
              ))}
            </div>
          )}

          <div className={pageStyles.statStrip}>
            <div className={pageStyles.statCell}>
              <span className={pageStyles.statLabel}>Rank</span>
              <span className={cn(pageStyles.statValue, 'inline-flex items-center gap-1.5')}>
                {rankMeta.iconPath && !iconFailed && (
                  <img
                    src={rankMeta.iconPath}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() => setIconFailed(true)}
                    className="h-4 w-4 shrink-0 object-contain"
                  />
                )}
                <span className="truncate">{rankMeta.label}</span>
              </span>
            </div>
            <div className={pageStyles.statCell}>
              <span className={pageStyles.statLabel}>K/D</span>
              <span className={pageStyles.statValue}>
                {entry.player.kd != null ? entry.player.kd.toFixed(2) : '—'}
              </span>
            </div>
            <div className={cn(pageStyles.statCell, pageStyles.statCellRight)}>
              <span className={pageStyles.statLabel}>Paid</span>
              <span className={cn(pageStyles.statValue, pageStyles.statValueLg, captain ? pageStyles.statValueAccent : pageStyles.statValueSold)}>
                <TabularNumber value={formatMoney(entry.sale_price, auction)} />
              </span>
            </div>
          </div>
        </div>

        <div className={pageStyles.cardFooter}>
          <div className="flex min-w-0 items-center gap-2">
            {isValidTrackerUrl(entry.player.tracker_url) ? (
              <BroadcastTrackerLink
                url={entry.player.tracker_url}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#A69E98]">
                No tracker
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
}

function CaptainCard({ leader, team, onSelect }: { leader: PublicLeader; team: Team; onSelect: () => void }) {
  const rankMeta = leader.rank ? parseRank(leader.rank) : null;
  const [iconFailed, setIconFailed] = useState(false);
  useEffect(() => { setIconFailed(false); }, [rankMeta?.iconPath]);

  return (
    <div
      role="button"
      tabIndex={0}
      data-cursor="blade"
      onClick={onSelect}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
      className={cn('h-full', pageStyles.cardGridItem, pageStyles.cardInteractive)}
    >
      <article className={cn(pageStyles.card, pageStyles.cardAccentTop)}>
        <div className={pageStyles.cardHeaderBand}>
          <span className={pageStyles.cardHeaderLeft}>
            <span className={cn(pageStyles.cardHeaderDot, pageStyles.cardHeaderDotLive)} />
            <span>Team Captain</span>
          </span>
          <div className="flex items-center gap-1.5">
            <span className={cn(pageStyles.chip, pageStyles.chipRed)}>
              <Shield size={10} /> CAP
            </span>
            <span className={cn(pageStyles.cardLot, pageStyles.cardLotLive)}>
              {team.short_name}
            </span>
          </div>
        </div>

        <div className={pageStyles.cardBody}>
          <span className={pageStyles.cardWatermark} aria-hidden="true">C</span>

          <div className={pageStyles.heroRow}>
            <BroadcastAvatar
              name={displayIgn(leader.ign) || leader.display_name}
              photoUrl={leader.photo_url}
            />
            <div className={pageStyles.heroIdentity}>
              <div className={pageStyles.cardRealName}>{leader.display_name}</div>
              <div className={pageStyles.cardIgn}>{displayIgn(leader.ign) || leader.display_name}</div>
              <div className={pageStyles.heroRoleLine}>
                <span className={pageStyles.chip}>
                  {leader.role
                    ? `${ROLE_LABELS[leader.role]}${leader.secondary_role && leader.secondary_role !== leader.role ? ` / ${ROLE_LABELS[leader.secondary_role]}` : ''}`
                    : 'Franchise Lead'}
                </span>
              </div>
            </div>
          </div>

          {leader.main_agents && leader.main_agents.length > 0 && (
            <div className="relative z-[1] mb-3.5 flex flex-wrap gap-1.5">
              {leader.main_agents.slice(0, 3).map((agent) => (
                <span key={agent} className={pageStyles.chip}>{agent}</span>
              ))}
            </div>
          )}

          <div className={pageStyles.statStrip}>
            <div className={pageStyles.statCell}>
              <span className={pageStyles.statLabel}>Rank</span>
              <span className={cn(pageStyles.statValue, 'inline-flex items-center gap-1.5')}>
                {rankMeta?.iconPath && !iconFailed && (
                  <img
                    src={rankMeta.iconPath}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() => setIconFailed(true)}
                    className="h-4 w-4 shrink-0 object-contain"
                  />
                )}
                <span className="truncate">{rankMeta ? rankMeta.label : '—'}</span>
              </span>
            </div>
            <div className={pageStyles.statCell}>
              <span className={pageStyles.statLabel}>K/D</span>
              <span className={pageStyles.statValue}>
                {leader.kd != null ? leader.kd.toFixed(2) : '—'}
              </span>
            </div>
            <div className={cn(pageStyles.statCell, pageStyles.statCellRight)}>
              <span className={pageStyles.statLabel}>Role</span>
              <span className={cn(pageStyles.statValue, pageStyles.statValueAccent)}>
                IGL / CAP
              </span>
            </div>
          </div>
        </div>

        <div className={pageStyles.cardFooter}>
          <div className="flex min-w-0 items-center gap-2">
            {isValidTrackerUrl(leader.tracker_url) ? (
              <BroadcastTrackerLink
                url={leader.tracker_url}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#A69E98]">
                No tracker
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
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function leaderMatchesPlayer(leader: PublicLeader, entry: AuctionPlayerView): boolean {
  const targets = [leader.display_name, leader.ign, leader.ign?.split('#')[0]]
    .filter((v): v is string => Boolean(v))
    .map(normalizeName);
  if (targets.length === 0) return false;
  const entryNames = [entry.player.full_name, entry.player.ign, entry.player.ign.split('#')[0]].map(normalizeName);
  return targets.some((t) => entryNames.includes(t));
}

function mergeLeaderIntoEntry(entry: AuctionPlayerView, leader: PublicLeader): AuctionPlayerView {
  return {
    ...entry,
    player: {
      ...entry.player,
      photo_url: entry.player.photo_url || leader.photo_url || null,
      tracker_url: entry.player.tracker_url || leader.tracker_url || null,
      kd: entry.player.kd ?? leader.kd ?? null,
      peak_rank: entry.player.peak_rank || leader.peak_rank || '',
      main_agents: entry.player.main_agents?.length ? entry.player.main_agents : (leader.main_agents || []),
      bio: entry.player.bio || leader.bio || '',
      secondary_role: entry.player.secondary_role ?? leader.secondary_role ?? null,
    },
  };
}

export default function TeamsPage() {
  const { state, loading } = useAuction();
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<{ entry: AuctionPlayerView; captain: boolean; photoUrl?: string | null } | null>(null);
  const [selectedCaptain, setSelectedCaptain] = useState<PublicLeader | null>(null);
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
      <HudPageShell>
        <div className={pageStyles.emptyBox}>
          <span className={pageStyles.emptyIcon}><Users size={22} /></span>
          <div className={pageStyles.emptyTitle}>No auction found</div>
          <p className={pageStyles.emptyText}>Come back once the season&apos;s been set up.</p>
        </div>
      </HudPageShell>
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
    <HudPageShell>
      <div className={pageStyles.headerBlock}>
        <div className={pageStyles.headerLead}>
          <div className={pageStyles.headerEyebrow}>
            <ChevronRight size={12} />
            <ChevronRight size={12} className="-ml-2.5 opacity-70" />
            <span>Franchises</span>
          </div>
          <h1 className={pageStyles.headerTitle}>
            Teams &amp; Budgets
            <span className={pageStyles.headerSlash} aria-hidden="true">//</span>
          </h1>
          <p className={pageStyles.headerSub}>
            Pick a franchise to inspect its roster, roles, ranks, and auction spend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={pageStyles.countChip}>
            {totals.activeCount} Teams · {totals.totalSigned} Signed
          </span>
          <Link to="/live" className={pageStyles.topActionBtn}>
            <Radio size={14} /> Live Room
          </Link>
        </div>
      </div>

      {/* Franchise selector */}
      <section aria-labelledby="franchise-picker-heading">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="franchise-picker-heading" className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]">
              Pick a franchise
            </h2>
            <p className="mt-1 text-xs text-[#A69E98]">
              {totals.activeCount} active team{totals.activeCount === 1 ? '' : 's'} · {totals.totalSigned} signing{totals.totalSigned === 1 ? '' : 's'} ·{' '}
              <span className="font-bold tabular-nums text-[#D7D7D7]">
                <TabularNumber value={formatMoney(totals.totalSpent, auction)} />
              </span>{' '}
              spent
            </p>
          </div>
          <span className="hidden text-[10px] font-bold uppercase tracking-[0.12em] text-[#A69E98] sm:inline">
            Click a crest to load its squad
          </span>
        </div>

        {teams.length === 0 ? (
          <div className={pageStyles.emptyBox}>
            <span className={pageStyles.emptyIcon}><Users size={20} /></span>
            <div className={pageStyles.emptyTitle}>No teams yet</div>
            <p className={pageStyles.emptyText}>Franchises will appear here once the auction desk adds them.</p>
          </div>
        ) : (
          <div role="group" aria-label="Teams" data-lenis-prevent className={cn('no-scrollbar', pageStyles.teamGrid)}>
            {teams.map((team) => {
              const active = selectedTeam?.id === team.id;
              return (
                <button
                  key={team.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectTeam(team.id)}
                  title={team.name}
                  className={cn(pageStyles.teamTab, active && pageStyles.teamTabActive)}
                >
                  <TeamLogo team={team} size="md" />
                  <span className="block w-full min-w-0">
                    <span className={pageStyles.teamTabCode}>{team.short_name}</span>
                    <span className={pageStyles.teamTabName}>{team.name}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {selectedTeam && selectedCounts && (
        <>
          {/* Selected franchise summary card */}
          <section className="mt-6">
            <HudCard
              heading={selectedTeam.name}
              sub={
                <span className={pageStyles.cardLot}>
                  {selectedTeam.short_name} · {selectedSquad.length}/{effectiveMaxSquad(auction, selectedTeam)} SQUAD
                </span>
              }
            >
              <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div className={pageStyles.logoBox}>
                    <TeamLogo team={selectedTeam} size="lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {!selectedTeam.is_active && (
                        <span className={cn(pageStyles.chip, pageStyles.chipUnsold)}>Withdrawn</span>
                      )}
                      <span className={pageStyles.chip}>
                        Min {effectiveMinSquad(auction, selectedTeam)} Players
                      </span>
                      {selectedLeaders.length > 0 && (
                        <span className={cn(pageStyles.chip, pageStyles.chipRed)}>
                          <Shield size={10} /> Captain: {selectedLeaders.map((leader) => leader.display_name).join(', ')}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#A69E98]">
                      Total Purse:{' '}
                      <span className="font-bold tabular-nums text-[#D7D7D7]">
                        <TabularNumber value={formatMoney(selectedTeam.budget_total, auction)} />
                      </span>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-8 gap-y-2 border-t border-[#38312D] pt-4 sm:flex sm:items-center sm:gap-10 xl:border-0 xl:pt-0">
                  <div>
                    <div className={pageStyles.figLabel}>Spent</div>
                    <div className="mt-1 flex items-center gap-1.5 text-xl font-extrabold leading-none tabular-nums text-[#D7D7D7]">
                      <Wallet size={15} className="shrink-0 text-[#A69E98]" />
                      <TabularNumber value={formatMoney(selectedSpent, auction)} />
                    </div>
                  </div>
                  <div>
                    <div className={pageStyles.figLabel}>Remaining</div>
                    <div className="mt-1 text-xl font-extrabold leading-none tabular-nums text-[#ff4655]">
                      <TabularNumber value={formatMoney(selectedTeam.budget_remaining, auction)} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <div className={pageStyles.purseMeta}>
                  <span>Budget used</span>
                  <span className="font-bold tabular-nums text-[#D7D7D7]">
                    <TabularNumber value={`${Math.round(selectedSpendPct)}%`} />
                  </span>
                </div>
                <div className={cn(pageStyles.purseTrack, 'mt-2')}>
                  <div
                    className={pageStyles.purseFill}
                    style={{ width: `${selectedSpendPct}%`, backgroundColor: '#ff4655' }}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {ROLE_ORDER.map((role) => (
                  <span
                    key={role}
                    className={cn(
                      pageStyles.chip,
                      selectedCounts[role] > 0 && 'text-[#D7D7D7]',
                    )}
                  >
                    {ROLE_LABELS[role]} {selectedCounts[role]}
                  </span>
                ))}
                <span className="mx-1 hidden h-4 w-px bg-[#38312D] sm:inline-block" aria-hidden="true" />
                {selectedIssues.length === 0 ? (
                  <span className={cn(pageStyles.chip, pageStyles.chipSold)}>
                    <CheckCircle2 size={11} /> Roster requirements met
                  </span>
                ) : (
                  selectedIssues.map((issue) => (
                    <span key={issue} className={cn(pageStyles.chip, pageStyles.chipRed)}>
                      <AlertCircle size={11} /> {issue}
                    </span>
                  ))
                )}
              </div>
            </HudCard>
          </section>

          {/* Roster section */}
          <section aria-labelledby="signed-squad-heading" className="mt-10">
            <div className={pageStyles.sectionBar}>
              <div>
                <div className={pageStyles.sectionEyebrow}>Team roster</div>
                <h2 id="signed-squad-heading" className={pageStyles.sectionTitle}>
                  {selectedTeam.name}{' '}
                  <span className="text-[#A69E98]">/ {rosterCount} player{rosterCount === 1 ? '' : 's'}</span>
                </h2>
              </div>
              {rosterCount > 0 && (
                <span className={pageStyles.sectionNote}>Captain first · rank order</span>
              )}
            </div>

            <div ref={squadContentRef}>
              {rosterCount === 0 ? (
                <div className={cn(pageStyles.emptyBox, 'mt-6')}>
                  <span className={pageStyles.emptyIcon}><Users size={20} /></span>
                  <div className={pageStyles.emptyTitle}>No players yet</div>
                  <p className={pageStyles.emptyText}>
                    When {selectedTeam.name} signs players or names a captain, their cards show up here.
                  </p>
                </div>
              ) : (
                <div className={pageStyles.cardGrid}>
                  {captainEntries.map(({ leader, matchedEntry }) => {
                    if (matchedEntry) {
                      const merged = mergeLeaderIntoEntry(matchedEntry, leader);
                      return (
                        <PlayerCard
                          key={`captain-${leader.id}`}
                          entry={merged}
                          auction={auction}
                          captain
                          photoUrl={merged.player.photo_url}
                          onSelect={() => setSelectedPlayer({
                            entry: merged,
                            captain: true,
                            photoUrl: merged.player.photo_url,
                          })}
                        />
                      );
                    }
                    return (
                      <CaptainCard
                        key={`captain-${leader.id}`}
                        leader={leader}
                        team={selectedTeam}
                        onSelect={() => setSelectedCaptain(leader)}
                      />
                    );
                  })}
                  {remainingSquad.map((entry) => (
                    <PlayerCard
                      key={entry.id}
                      entry={entry}
                      auction={auction}
                      onSelect={() => setSelectedPlayer({ entry, captain: false })}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>

          <PlayerDetailModal
            entry={selectedPlayer?.entry ?? null}
            auction={auction}
            team={selectedTeam}
            captain={selectedPlayer?.captain}
            photoUrl={selectedPlayer?.photoUrl}
            onClose={() => setSelectedPlayer(null)}
          />
          <CaptainDetailModal
            leader={selectedCaptain}
            team={selectedTeam}
            onClose={() => setSelectedCaptain(null)}
          />
        </>
      )}
    </HudPageShell>
  );
}
