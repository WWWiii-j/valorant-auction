import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, ArrowRight, CheckCircle2, Clock, Gavel, Pause, Play, Plus, Radio,
  ShieldCheck, SkipForward, Timer, Trophy, Users, Volume2, VolumeX, Wallet, XCircle,
} from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useCountdown } from '../components/Countdown';
import { PlayerAvatar, TeamLogo } from '../components/Brand';
import { EmptyState, LoadingBlock, StatusPill, TrackerButton } from '../components/common';
import { TabularNumber } from '../components/TabularNumber';
import { ROLE_LABELS, SCOUTING_SECONDS, type Auction, type Lot } from '../types';
import { isValidTrackerUrl } from '../lib/tracker';
import {
  bidConstraintError, effectiveMaxSquad, formatMoney, formatTime, nextMinBid,
  squadPlayers, tierIncrement, timeAgo,
} from '../lib/format';

function playTone(freq: number, duration = 0.08, volume = 0.06) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch { /* audio blocked */ }
}

function LiveCountdownPanel({
  auction,
  lot,
  isScouting,
  isPausedScouting,
  isBidding,
  isPaused,
  isSettled,
  soundOn,
  minBid,
  onUrgentChange,
}: {
  auction: Auction;
  lot: Lot;
  isScouting: boolean;
  isPausedScouting: boolean;
  isBidding: boolean;
  isPaused: boolean;
  isSettled: boolean;
  soundOn: boolean;
  minBid: number;
  onUrgentChange: (urgent: boolean) => void;
}) {
  const timer = useCountdown(
    isBidding ? lot.ends_at : null,
    auction.bid_timer_seconds || 15,
    !isBidding,
  );
  const scoutingTimer = useCountdown(
    isScouting ? lot.ends_at : null,
    SCOUTING_SECONDS,
    !isScouting,
  );
  const advanceDisplaySeconds = lot.status === 'sold'
    ? (auction.sold_display_seconds || 6)
    : (auction.unsold_display_seconds || 3);
  const nextTimer = useCountdown(
    isSettled ? lot.next_advance_at : null,
    advanceDisplaySeconds,
    !isSettled || !lot.next_advance_at,
  );
  const urgent = isBidding && timer.seconds <= 3;
  const lastBeepRef = useRef(-1);

  useEffect(() => {
    onUrgentChange(urgent);
  }, [onUrgentChange, urgent]);

  useEffect(() => {
    if (!soundOn || !isBidding) {
      lastBeepRef.current = -1;
      return;
    }
    if (timer.seconds > 0 && timer.seconds <= 3 && timer.seconds !== lastBeepRef.current) {
      lastBeepRef.current = timer.seconds;
      playTone(timer.seconds === 1 ? 880 : 520, 0.09);
    }
  }, [soundOn, isBidding, timer.seconds]);

  const showProgress = isScouting || isBidding || (isSettled && Boolean(lot.next_advance_at));

  return (
    <>
      <div
        className={`flex flex-col justify-between rounded-2xl border p-4 sm:p-5 ${
          urgent
            ? 'border-[#E15F03]/50 bg-[#E15F03]/15'
            : isPaused
              ? 'border-[#F28316]/40 bg-[#E15F03]/15'
              : isScouting
                ? 'border-[#D7D7D7]/30 bg-[#14110F]/65'
                : 'border-[#D7D7D7]/10 bg-[#14110F]/65'
        }`}
      >
        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/65">
          <Timer size={12} className={urgent || isScouting ? 'text-[#F28316]' : ''} />
          {isScouting ? 'Scouting Phase' : isPausedScouting ? 'Scouting Paused' : isBidding ? 'Time remaining' : isPaused ? 'Frozen at' : isSettled ? 'Next lot in' : 'Clock'}
        </div>
        {isScouting ? (
          <div className="my-1 font-pixel text-4xl tabular-nums text-[#F28316] sm:text-5xl">
            <TabularNumber value={scoutingTimer.seconds} />
            <span className="ml-1 text-lg text-[#D7D7D7]/50">.<TabularNumber value={scoutingTimer.tenths} />s</span>
          </div>
        ) : isBidding ? (
          <div className={`my-1 font-pixel text-4xl tabular-nums sm:text-5xl ${urgent ? 'text-[#F28316] pulse-soft' : 'text-[#D7D7D7]'}`}>
            <TabularNumber value={timer.seconds} />
            <span className="ml-1 text-lg text-[#D7D7D7]/50">.<TabularNumber value={timer.tenths} />s</span>
          </div>
        ) : isPaused ? (
          <div className="my-1 font-pixel text-4xl tabular-nums text-[#F28316]">
            <TabularNumber value={Math.ceil((lot.paused_remaining_ms || 0) / 1000)} />
            <span className="ml-1 text-lg text-[#F28316]">s</span>
          </div>
        ) : isSettled && lot.next_advance_at ? (
          <div className="my-1 font-pixel text-4xl tabular-nums text-[#D7D7D7]">
            <TabularNumber value={nextTimer.seconds} />
            <span className="ml-1 text-lg text-[#D7D7D7]/50">s</span>
          </div>
        ) : (
          <div className="my-1 font-pixel text-2xl uppercase text-[#D7D7D7]/80">
            {lot.status}
          </div>
        )}
        <div className="text-[11px] text-[#D7D7D7]/65">
          {isScouting
            ? `Bidding opens in ${SCOUTING_SECONDS}s. Check the player first.`
            : isPausedScouting
              ? 'Scouting is paused. Waiting on the admin.'
              : isBidding
                ? `Each bid adds +${auction.bid_extension_seconds}s`
                : isPaused
                  ? 'Waiting on the admin'
                  : isSettled && !auction.auto_advance
                    ? 'Auto-advance is off'
                    : `Next min ${formatMoney(minBid, auction)}`}
        </div>
      </div>

      {showProgress && (
        <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-[#26211F]/80 sm:col-span-2">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ${
              isSettled
                ? 'bg-[#E15F03]/15'
                : isScouting
                  ? 'bg-[#D7D7D7]/60'
                  : urgent
                    ? 'bg-[#E15F03]'
                    : 'bg-gradient-to-r from-[#E15F03] to-[#F28316]'
            }`}
            style={{
              width: `${Math.max(1, (isScouting ? scoutingTimer.progress : isSettled ? nextTimer.progress : timer.progress) * 100)}%`,
            }}
          />
        </div>
      )}
    </>
  );
}

export default function LiveAuctionPage() {
  const { state, loading, refresh, service } = useAuction();
  const { viewer } = useAuth();
  const toast = useToast();

  const [customBid, setCustomBid] = useState('');
  const [busy, setBusy] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const lastLotStatusRef = useRef<string | null>(null);

  const auction = state?.auction ?? null;
  const teams = state?.teams || [];
  const pool = state?.pool || [];
  const lot = state?.activeLot ?? null;
  const bids = state?.activeLotBids || [];
  const activity = state?.activity || [];

  const livePool = lot ? pool.find((p) => p.id === lot.auction_player_id) : null;
  const leadingTeam = lot?.leading_team_id ? teams.find((t) => t.id === lot.leading_team_id) : null;
  const soldTeam = lot?.sold_to_team_id ? teams.find((t) => t.id === lot.sold_to_team_id) : null;

  const isScouting = auction?.status === 'live' && lot?.status === 'scouting';
  const isBidding = auction?.status === 'live' && lot?.status === 'bidding';
  const isPaused = auction?.status === 'live' && lot?.status === 'paused';
  const isPausedScouting = isPaused && lot?.paused_from_status === 'scouting';
  const isSettled = lot?.status === 'sold' || lot?.status === 'unsold';

  useEffect(() => {
    const statusKey = lot ? `${lot.id}:${lot.status}` : null;
    if (soundOn && statusKey && lastLotStatusRef.current && lastLotStatusRef.current !== statusKey) {
      if (lot?.status === 'sold') playTone(660, 0.18, 0.08);
      if (lot?.status === 'unsold') playTone(260, 0.2, 0.07);
    }
    lastLotStatusRef.current = statusKey;
  }, [soundOn, lot]);

  const myTeam = useMemo(() => {
    if (!viewer || viewer.role !== 'leader' || !viewer.team_id) return undefined;
    return teams.find((t) => t.id === viewer.team_id);
  }, [viewer, teams]);

  const mySquad = useMemo(() => (myTeam ? squadPlayers(myTeam.id, pool) : []), [myTeam, pool]);
  const upcoming = useMemo(
    () => pool.filter((p) => p.pool_status === 'pending').sort((a, b) => a.lot_order - b.lot_order).slice(0, 6),
    [pool],
  );

  const minBid = auction && lot ? nextMinBid(auction, lot) : 0;
  const stepInc = auction && lot ? tierIncrement(lot.current_bid ?? lot.opening_price, auction.bid_increment_tiers) : 10;

  // Keep custom bid pre-filled sensibly when minBid updates
  useEffect(() => {
    if (minBid > 0) setCustomBid(String(minBid));
  }, [minBid, lot?.id]);

  const leaderBlockReason = useMemo(() => {
    if (!auction || !lot) return 'No active lot.';
    if (viewer?.role !== 'leader') return null;
    if (!auction.allow_leader_bids) return 'The admin has turned off leader bidding.';
    if (lot.status === 'scouting') return 'Scouting phase. Bidding opens when the countdown ends.';
    if (lot.status === 'paused' && lot.paused_from_status === 'scouting') return 'Scouting phase is paused. Bidding opens when the admin resumes.';
    if (lot.status === 'paused') return 'Bidding is paused.';
    if (lot.status !== 'bidding') return 'Bidding is closed for this lot.';
    if (!myTeam) return 'No team assigned to your account.';
    if (lot.leading_team_id === myTeam.id) return 'You\'re already on top.';
    const constraint = bidConstraintError(auction, myTeam, pool, lot.player_id, minBid);
    if (constraint) return constraint;
    if (myTeam.budget_remaining < minBid) return `Not enough budget. You need ${formatMoney(minBid, auction)}.`;
    return null;
  }, [auction, lot, viewer, myTeam, pool, minBid]);

  const placeLeaderBid = async (amount: number) => {
    if (!lot || busy) return;
    setBusy(true);
    try {
      await service.placeBid(lot.id, amount);
      await refresh();
      toast.success(`Bid placed: ${formatMoney(amount, auction)}`);
    } catch (err) {
      await refresh().catch(() => {});
      toast.error(err instanceof Error ? err.message : 'That bid didn\'t go through.');
    } finally {
      setBusy(false);
    }
  };

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const val = Number(customBid);
    if (!Number.isFinite(val) || val <= 0) {
      toast.error('Type a valid amount.');
      return;
    }
    void placeLeaderBid(val);
  };

  const runAdminAction = async (label: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      await refresh();
      toast.success(label);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !state) return <LoadingBlock label="Opening the room…" />;
  if (!auction) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState icon={<Gavel size={22} />} title="The auction room isn't open right now" />
      </div>
    );
  }

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Top status bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#D7D7D7]/15 bg-[#26211F]/55 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/90">
            {auction.status === 'live' ? <span className="live-dot" /> : <Clock size={12} className="text-[#D7D7D7]/65" />}
            {auction.name}
          </span>
          <StatusPill status={auction.status} />
          <span className="chip">
            {pool.filter((p) => p.pool_status === 'sold').length}/{pool.length} Sold
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="btn-ghost !min-h-9 !px-3 !text-[11px]"
            title={soundOn ? 'Mute timer cues' : 'Enable timer sound cues'}
          >
            {soundOn ? <Volume2 size={14} className="text-[#F28316]" /> : <VolumeX size={14} />}
            <span className="hidden sm:inline">{soundOn ? 'Sound On' : 'Muted'}</span>
          </button>
          {viewer?.role === 'admin' && (
            <Link to="/admin" className="btn-ghost !min-h-9 !px-3.5 !text-[11px]">
              <ShieldCheck size={14} /> Admin Desk
            </Link>
          )}
        </div>
      </div>

      {/* Main grid: Stage + Right rail */}
      <div className="grid gap-6 lg:grid-cols-[1.22fr_0.78fr] lg:items-start">
        <div className="space-y-5">
          {/* STAGE */}
          {livePool && lot ? (
            <div
              className={`glass relative overflow-hidden rounded-[2rem] p-5 transition-colors sm:p-7 ${
                lot.status === 'sold' ? 'sold-card-glow' : ''
              } ${urgent ? '!border-[#E15F03]/50' : ''}`}
              style={soldTeam ? ({ '--team-color': soldTeam.primary_color } as React.CSSProperties) : undefined}
            >
              {/* Ambient glow */}
              <div
                className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full blur-[100px]"
                style={{
                  backgroundColor:
                    lot.status === 'sold' && soldTeam
                      ? `${soldTeam.primary_color}45`
                      : urgent
                        ? 'rgba(225,95,3,0.28)'
                        : leadingTeam
                          ? `${leadingTeam.primary_color}28`
                          : 'rgba(225,95,3,0.12)',
                }}
              />

              {/* SOLD / UNSOLD Stamp Overlay */}
              {isSettled && (
                <div className="pointer-events-none absolute right-5 top-16 z-20 sm:right-8 sm:top-14">
                  <div
                    className={`stamp stamp-border rounded-2xl px-6 py-2 font-pixel text-2xl uppercase tracking-[0.18em] sm:text-4xl ${
                      lot.status === 'sold' ? '!border-[#F28316]/45 !text-[#F28316]' : ''
                    }`}
                  >
                    {lot.status === 'sold' ? 'SOLD' : 'UNSOLD'}
                  </div>
                </div>
              )}

              {/* Lot Header */}
              <div className="relative flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`chip ${
                      isBidding
                        ? '!border-[#F28316]/45 !bg-[#E15F03]/15 !text-[#F28316]'
                        : isScouting
                          ? '!border-[#D7D7D7]/35 !bg-[#26211F] !text-[#D7D7D7]'
                          : isPaused
                            ? '!border-[#F28316]/40 !bg-[#E15F03]/15 !text-[#F28316]'
                            : ''
                    }`}
                  >
                    {isBidding && <span className="live-dot" />}
                    {isScouting
                      ? 'Scouting Phase'
                      : isPausedScouting
                        ? 'Scouting Paused'
                        : isPaused
                          ? 'Bidding Paused'
                          : isBidding
                            ? 'On the Block'
                            : `Lot ${lot.status}`}
                  </span>
                  <span className="font-pixel text-[11px] uppercase tracking-widest text-[#D7D7D7]/50">
                    Lot #{String(lot.lot_number).padStart(2, '0')}
                  </span>
                </div>
                <span className="text-xs text-[#D7D7D7]/65">
                  Base price <span className="font-bold text-[#D7D7D7]">{formatMoney(lot.opening_price, auction)}</span>
                </span>
              </div>

              {/* Player Hero */}
              <div className="relative mt-6 flex flex-col gap-5 sm:flex-row sm:items-center">
                <PlayerAvatar
                  name={livePool.player.ign}
                  photoUrl={livePool.player.photo_url}
                  size="xl"
                  role={livePool.player.role}
                />
                <div className="min-w-0 flex-1">
                  <h1 className="font-pixel text-3xl uppercase leading-none tracking-tight text-[#D7D7D7] sm:text-4xl">
                    {livePool.player.ign}
                  </h1>
                  <div className="mt-2 text-sm font-medium text-[#D7D7D7]/80">
                    {livePool.player.full_name} · <span className="text-[#D7D7D7]/65">{livePool.player.college}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="chip !border-[#E15F03]/30 !bg-[#E15F03]/10 !text-[#E15F03]">
                      {ROLE_LABELS[livePool.player.role]}
                    </span>
                    {livePool.player.secondary_role && (
                      <span className="chip">{ROLE_LABELS[livePool.player.secondary_role]}</span>
                    )}
                    <span className="chip">{livePool.player.rank}</span>
                    {livePool.player.main_agents?.map((agent) => (
                      <span key={agent} className="chip !border-[#F28316]/30 !bg-[#26211F] !text-[#F28316]">{agent}</span>
                    ))}
                    <span className="chip">{bids.filter((b) => b.status !== 'voided').length} bids</span>
                  </div>
                  <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    <TrackerButton url={livePool.player.tracker_url} />
                    {!isValidTrackerUrl(livePool.player.tracker_url) && (
                      <span className="text-[11px] text-[#D7D7D7]/50">No Tracker.gg profile linked.</span>
                    )}
                  </div>
                  {livePool.player.bio && (
                    <p className="mt-3 max-w-xl text-xs leading-relaxed text-[#D7D7D7]/65">{livePool.player.bio}</p>
                  )}
                </div>
              </div>

              {/* Scouting banner */}
              {(isScouting || isPausedScouting) && (
                <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D7D7D7]/20 bg-[#26211F]/55 px-4 py-3">
                  <div>
                    <div className="font-pixel text-[11px] uppercase tracking-[0.14em] text-[#F28316]">Scouting Phase</div>
                    <div className="mt-1 text-xs text-[#D7D7D7]/70">
                      {isPausedScouting
                        ? 'The scouting clock is paused. Bidding stays closed until it resumes.'
                        : 'Check the player profile now. Bidding opens when the countdown reaches zero.'}
                    </div>
                  </div>
                  <TrackerButton url={livePool.player.tracker_url} />
                </div>
              )}

              {/* Bid & Timer Readouts */}
              <div className="relative mt-7 grid gap-3 sm:grid-cols-[1.2fr_0.8fr]">
                {/* Current bid box */}
                <div className="rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-4 sm:p-5">
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/50">
                    {lot.status === 'sold' ? 'Final winning bid' : 'Current highest bid'}
                  </div>
                  <div className="mt-2 font-pixel text-3xl text-[#D7D7D7] sm:text-4xl">
                    <TabularNumber
                      value={
                        lot.status === 'sold'
                          ? formatMoney(lot.sold_price, auction)
                          : lot.current_bid != null
                            ? formatMoney(lot.current_bid, auction)
                            : 'No bids yet'
                      }
                    />
                  </div>
                  <div className="mt-3 flex items-center gap-2.5">
                    {(lot.status === 'sold' ? soldTeam : leadingTeam) ? (
                      <>
                        <TeamLogo team={lot.status === 'sold' ? soldTeam : leadingTeam} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[#D7D7D7]">
                            {(lot.status === 'sold' ? soldTeam : leadingTeam)?.name}
                          </div>
                          <div className="truncate text-[11px] text-[#D7D7D7]/65">
                            {lot.leading_leader_name || 'Winning franchise'}
                          </div>
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-[#D7D7D7]/50">
                        Opening bid starts at {formatMoney(lot.opening_price, auction)}
                      </span>
                    )}
                  </div>
                </div>

                <LiveCountdownPanel
                  auction={auction}
                  lot={lot}
                  isScouting={isScouting}
                  isPausedScouting={isPausedScouting}
                  isBidding={isBidding}
                  isPaused={isPaused}
                  isSettled={isSettled}
                  soundOn={soundOn}
                  minBid={minBid}
                  onUrgentChange={setUrgent}
                />
              </div>

              {/* LEADER BIDDING DESK */}
              {viewer?.role === 'leader' && myTeam && (
                <div className="relative mt-6 rounded-2xl border border-[#D7D7D7]/15 bg-[#26211F]/55 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <TeamLogo team={myTeam} size="md" />
                      <div>
                        <div className="text-xs font-bold uppercase tracking-[0.08em] text-[#D7D7D7]">{myTeam.name} Desk</div>
                        <div className="text-[11px] text-[#D7D7D7]/65">
                          Budget <span className="font-bold text-[#D7D7D7]">{formatMoney(myTeam.budget_remaining, auction)}</span>
                          {' · '}
                          Squad {mySquad.length}/{effectiveMaxSquad(auction, myTeam)}
                        </div>
                      </div>
                    </div>
                    {lot.leading_team_id === myTeam.id && (
                      <span className="chip !border-[#F28316]/45 !bg-[#E15F03]/15 !text-[#F28316]">
                        <CheckCircle2 size={11} /> You are leading
                      </span>
                    )}
                  </div>

                  {leaderBlockReason ? (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#D7D7D7]/10 bg-[#14110F]/65 px-3.5 py-2.5 text-xs text-[#D7D7D7]/80">
                      <AlertCircle size={14} className="shrink-0 text-[#F28316]" />
                      <span>{leaderBlockReason}</span>
                    </div>
                  ) : (
                    <>
                      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <button
                          type="button"
                          disabled={busy || myTeam.budget_remaining < minBid}
                          onClick={() => { void placeLeaderBid(minBid); }}
                          className="btn-primary !min-h-12 col-span-2 sm:col-span-1"
                        >
                          <Gavel size={15} /> Bid <TabularNumber value={formatMoney(minBid, auction)} />
                        </button>
                        {(lot.current_bid == null ? [stepInc, stepInc * 2, stepInc * 5] : [stepInc, stepInc * 2, stepInc * 4]).map((bump) => {
                          const target = (lot.current_bid == null ? lot.opening_price : minBid) + bump;
                          const adjusted = Math.max(minBid, target);
                          const cannot = myTeam.budget_remaining < adjusted;
                          return (
                            <button
                              key={bump}
                              type="button"
                              disabled={busy || cannot}
                              onClick={() => { void placeLeaderBid(adjusted); }}
                              className="btn-ghost !min-h-12 !text-[11px] tabular-nums"
                            >
                              <TabularNumber value={formatMoney(adjusted, auction)} />
                            </button>
                          );
                        })}
                      </div>
                      <form onSubmit={handleCustomSubmit} className="mt-3 flex gap-2">
                        <input
                          type="number"
                          min={minBid}
                          max={myTeam.budget_remaining}
                          className="field"
                          placeholder={`Custom bid (min ${minBid})`}
                          value={customBid}
                          onChange={(e) => setCustomBid(e.target.value)}
                          disabled={busy}
                        />
                        <button type="submit" disabled={busy} className="btn-ghost shrink-0 !px-5">
                          Place bid
                        </button>
                      </form>
                    </>
                  )}
                </div>
              )}

              {/* ADMIN INLINE STAGE CONTROLS */}
              {viewer?.role === 'admin' && (
                <div className="relative mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[#E15F03]/25 bg-[#E15F03]/[0.06] p-3.5">
                  <span className="mr-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#F28316]">
                    Admin controls
                  </span>
                  {isScouting && (
                    <button
                      type="button"
                      disabled={busy}
                      className="btn-ghost !min-h-9 !px-3 !text-[11px]"
                      onClick={() => { void runAdminAction('Scouting paused', () => service.adminPauseLot(lot.id)); }}
                    >
                      <Pause size={13} /> Pause
                    </button>
                  )}
                  {(isScouting || isPausedScouting) && (
                    <button
                      type="button"
                      disabled={busy}
                      className="btn-primary !min-h-9 !px-3.5 !text-[11px]"
                      onClick={() => { void runAdminAction('Scouting skipped', () => service.adminSkipScouting(lot.id)); }}
                    >
                      <SkipForward size={13} /> Skip Scouting
                    </button>
                  )}
                  {isBidding && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        className="btn-ghost !min-h-9 !px-3 !text-[11px]"
                        onClick={() => { void runAdminAction('Lot paused', () => service.adminPauseLot(lot.id)); }}
                      >
                        <Pause size={13} /> Pause
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="btn-ghost !min-h-9 !px-3 !text-[11px]"
                        onClick={() => { void runAdminAction('Added 5s', () => service.adminExtendLot(lot.id, 5)); }}
                      >
                        <Plus size={13} /> 5s
                      </button>
                      <button
                        type="button"
                        disabled={busy || !lot.leading_team_id}
                        className="btn-primary !min-h-9 !px-3.5 !text-[11px]"
                        onClick={() => { void runAdminAction('Gavel struck — SOLD', () => service.adminGavel(lot.id)); }}
                      >
                        <Gavel size={13} /> Sold
                      </button>
                      <button
                        type="button"
                        disabled={busy || Boolean(lot.leading_bid_id)}
                        className="btn-danger !min-h-9 !px-3 !text-[11px]"
                        onClick={() => { void runAdminAction('Marked unsold', () => service.adminMarkUnsold(lot.id)); }}
                      >
                        <XCircle size={13} /> Unsold
                      </button>
                    </>
                  )}
                  {isPaused && (
                    <button
                      type="button"
                      disabled={busy}
                      className="btn-primary !min-h-9 !px-3.5 !text-[11px]"
                      onClick={() => { void runAdminAction('Lot resumed', () => service.adminResumeLot(lot.id)); }}
                    >
                      <Play size={13} /> Resume
                    </button>
                  )}
                  {isSettled && (
                    <button
                      type="button"
                      disabled={busy}
                      className="btn-primary !min-h-9 !px-3.5 !text-[11px]"
                      onClick={() => { void runAdminAction('Advanced to next lot', () => service.adminAdvance()); }}
                    >
                      <SkipForward size={13} /> Next lot
                    </button>
                  )}
                  <Link to="/admin" className="ml-auto text-[11px] font-bold text-[#D7D7D7]/80 hover:text-[#D7D7D7]">
                    Full console →
                  </Link>
                </div>
              )}

              {/* SPECTATOR CTA */}
              {!viewer && (
                <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#E15F03]/[0.025] px-4 py-3.5">
                  <div className="text-xs text-[#D7D7D7]/80">
                    You're just watching. Team leaders, sign in to bid.
                  </div>
                  <Link to="/login" state={{ from: '/live' }} className="btn-primary !min-h-9 !px-4 !text-[11px]">
                    Leader login <ArrowRight size={13} />
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="glass rounded-[2rem] px-6 py-16 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D7D7D7]/15 bg-[#26211F]/60 text-[#D7D7D7]/90">
                {auction.status === 'completed' ? <Trophy size={28} /> : <Gavel size={28} />}
              </div>
              <h1 className="mt-5 font-pixel text-2xl uppercase text-[#D7D7D7]">
                {auction.status === 'completed'
                  ? 'Auction Complete'
                  : auction.status === 'cancelled'
                    ? 'Auction Cancelled'
                    : auction.status === 'live'
                      ? 'Waiting for next lot'
                      : 'We haven\'t started yet'}
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#D7D7D7]/65">
                {auction.status === 'completed'
                  ? 'That\'s a wrap. Check the final squads and big signings, or grab the CSV.'
                  : auction.status === 'live'
                    ? 'Next player\'s coming up.'
                    : 'An admin can kick things off from the Admin Console.'}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {auction.status === 'completed' ? (
                  <Link to="/results" className="btn-primary"><Trophy size={15} /> View results</Link>
                ) : (
                  <Link to="/players" className="btn-ghost"><Users size={15} /> Browse players</Link>
                )}
                {viewer?.role === 'admin' && auction.status !== 'completed' && (
                  <Link to="/admin" className="btn-primary"><Radio size={15} /> Open Admin Console</Link>
                )}
              </div>
            </div>
          )}

          {/* TEAM WAR CHESTS */}
          <div className="glass-soft rounded-3xl p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/80">
                <Wallet size={14} className="text-[#F28316]" /> Team budgets
              </div>
              <Link to="/teams" className="text-[11px] font-bold text-[#D7D7D7]/65 hover:text-[#D7D7D7]">Full squads →</Link>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {teams.filter((t) => t.is_active).map((team) => {
                const isLeading = lot?.leading_team_id === team.id && (isBidding || isPaused);
                const isMine = myTeam?.id === team.id;
                const count = squadPlayers(team.id, pool).length;
                const max = effectiveMaxSquad(auction, team);
                const pct = Math.min(100, (team.budget_remaining / Math.max(1, team.budget_total)) * 100);
                return (
                  <div
                    key={team.id}
                    data-cursor="blade"
                    className={`rounded-2xl border p-3 transition-all ${
                      isLeading
                        ? 'border-[#F28316]/45 bg-[#E15F03]/15 shadow-[0_0_24px_rgba(242,131,22,0.12)]'
                        : isMine
                          ? 'border-[#F28316]/45 bg-[#26211F]/55'
                          : 'border-[#D7D7D7]/10 bg-[#14110F]/65'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <TeamLogo team={team} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-[#D7D7D7]">{team.short_name}</div>
                        <div className="text-[10px] text-[#D7D7D7]/65">{count}/{max} players</div>
                      </div>
                      {isLeading && <span className="h-2 w-2 rounded-full bg-[#F28316]" title="Leading" />}
                    </div>
                    <div className="mt-2.5 font-pixel text-xs text-[#D7D7D7]"><TabularNumber value={formatMoney(team.budget_remaining, auction)} /></div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#26211F]/80">
                      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: team.primary_color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT RAIL */}
        <div className="space-y-5">
          {/* Active Lot Bids */}
          <div className="glass-soft rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-pixel text-xs uppercase tracking-[0.12em] text-[#D7D7D7]">Bid ladder</h2>
              <span className="text-[11px] text-[#D7D7D7]/50">{bids.length} total</span>
            </div>
            {bids.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#D7D7D7]/15 py-6 text-center text-xs text-[#D7D7D7]/50">
                No one's bid yet.
              </div>
            ) : (
              <div className="mt-4 max-h-60 space-y-2 overflow-y-auto pr-1" data-lenis-prevent>
                {bids.map((bid) => {
                  const team = teams.find((t) => t.id === bid.team_id);
                  return (
                    <div
                      key={bid.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 ${
                        bid.status === 'voided'
                          ? 'border-[#D7D7D7]/10 bg-[#14110F]/65 opacity-45 line-through'
                          : bid.status === 'leading' || bid.status === 'winning'
                            ? 'border-[#F28316]/45 bg-[#E15F03]/15'
                            : 'border-[#D7D7D7]/10 bg-[#14110F]/65'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <TeamLogo team={team} size="xs" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#D7D7D7]">{team?.name || 'Unknown'}</div>
                          <div className="truncate text-[10px] text-[#D7D7D7]/65">
                            {bid.placed_by_name} · {formatTime(bid.created_at)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-pixel text-xs text-[#D7D7D7]"><TabularNumber value={formatMoney(bid.amount, auction)} /></div>
                        <div className="text-[9px] font-bold uppercase tracking-wider text-[#D7D7D7]/65">{bid.status}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Up Next Queue */}
          <div className="glass-soft rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-pixel text-xs uppercase tracking-[0.12em] text-[#D7D7D7]">Up next</h2>
              <Link to="/players" className="text-[11px] font-bold text-[#D7D7D7]/65 hover:text-[#D7D7D7]">Full pool →</Link>
            </div>
            {upcoming.length === 0 ? (
              <div className="mt-4 text-center text-xs text-[#D7D7D7]/50">No one's waiting.</div>
            ) : (
              <div className="mt-4 space-y-2">
                {upcoming.map((entry, idx) => (
                  <div key={entry.id} data-cursor="blade" className="flex items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 px-3 py-2.5">
                    <span className="w-5 text-center font-pixel text-[10px] text-[#D7D7D7]/50"><TabularNumber value={idx + 1} /></span>
                    <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="xs" role={entry.player.role} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-[#D7D7D7]">{entry.player.ign}</div>
                      <div className="truncate text-[10px] text-[#D7D7D7]/50">{ROLE_LABELS[entry.player.role]} · {entry.player.college}</div>
                    </div>
                    <span className="font-pixel text-[10px] text-[#D7D7D7]/80"><TabularNumber value={formatMoney(entry.base_price, auction)} /></span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Activity Feed */}
          <div className="glass-soft rounded-3xl p-5">
            <h2 className="font-pixel text-xs uppercase tracking-[0.12em] text-[#D7D7D7]">Live feed</h2>
            <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1" data-lenis-prevent>
              {activity.slice(0, 20).map((evt) => (
                <div key={evt.id} className="flex items-start justify-between gap-3 border-b border-[#D7D7D7]/10 pb-2.5 text-xs last:border-0 last:pb-0">
                  <span className="leading-snug text-[#D7D7D7]/80">{evt.message}</span>
                  <span className="shrink-0 text-[10px] text-[#D7D7D7]/50">{timeAgo(evt.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
