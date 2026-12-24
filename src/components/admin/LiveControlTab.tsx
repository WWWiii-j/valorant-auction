import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ban, Gavel, Pause, Play, Plus, Radio, RotateCcw, SkipForward, Square, Timer, XCircle,
} from 'lucide-react';
import { SCOUTING_SECONDS, type AdminState } from '../../types';
import type { AppService } from '../../lib/service';
import { useCountdown } from '../Countdown';
import { PlayerAvatar, TeamLogo } from '../Brand';
import { ConfirmDialog, StatusPill } from '../common';
import { TabularNumber } from '../TabularNumber';
import { useToast } from '../../contexts/ToastContext';
import { formatMoney, formatTime, nextMinBid } from '../../lib/format';
import { ROLE_LABELS } from '../../types';

function useAuctionDayCountdown(targetIso: string | null | undefined) {
  const compute = () => {
    if (!targetIso) return null;
    const ms = new Date(targetIso).getTime();
    if (!Number.isFinite(ms)) return null;
    const diff = Math.max(0, ms - Date.now());
    const total = Math.floor(diff / 1000);
    return {
      diff,
      days: Math.floor(total / 86400),
      hours: Math.floor((total % 86400) / 3600),
      minutes: Math.floor((total % 3600) / 60),
      seconds: total % 60,
    };
  };
  const [value, setValue] = useState(compute);
  useEffect(() => {
    setValue(compute());
    if (!targetIso) return;
    const id = window.setInterval(() => setValue(compute()), 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetIso]);
  return value;
}

export default function LiveControlTab({ state, service, refresh }: {
  state: AdminState;
  service: AppService;
  refresh: () => Promise<void>;
}) {
  const toast = useToast();
  const auction = state.auction!;
  const teams = state.teams;
  const pool = state.pool;
  const activeLot = state.lots.find((l) => l.status === 'scouting' || l.status === 'bidding' || l.status === 'paused') || null;
  const latestLot = state.lots[0] || null;
  const displayLot = activeLot || (auction.status === 'live' ? latestLot : null);
  const displayPool = displayLot ? pool.find((p) => p.id === displayLot.auction_player_id) : null;
  const activeBids = displayLot ? state.bids.filter((b) => b.lot_id === displayLot.id) : [];
  const leadingTeam = displayLot?.leading_team_id ? teams.find((t) => t.id === displayLot.leading_team_id) : null;

  const isScouting = activeLot?.status === 'scouting';
  const isBidding = activeLot?.status === 'bidding';
  const isPaused = activeLot?.status === 'paused';
  const isPausedScouting = isPaused && activeLot?.paused_from_status === 'scouting';
  const timer = useCountdown(isBidding ? activeLot?.ends_at : null, auction.bid_timer_seconds, !isBidding);
  const scoutingTimer = useCountdown(isScouting ? activeLot?.ends_at : null, SCOUTING_SECONDS, !isScouting);
  const dayCountdown = useAuctionDayCountdown(auction.scheduled_start_at);
  const pad2 = (n: number) => String(n).padStart(2, '0');

  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const demoRunning = Boolean(service.isDemoRunning?.());
  const demoPaused = demoRunning && Boolean(service.isDemoPaused?.());
  const [proxyTeamId, setProxyTeamId] = useState(teams[0]?.id || '');
  const activeProxyTeamId = teams.some((t) => t.id === proxyTeamId) ? proxyTeamId : (teams[0]?.id || '');
  const [proxyAmount, setProxyAmount] = useState('');
  const [proxyReason, setProxyReason] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [openSearch, setOpenSearch] = useState('');
  const [scheduleInput, setScheduleInput] = useState(() => {
    if (!auction.scheduled_start_at) return '';
    const d = new Date(auction.scheduled_start_at);
    if (!Number.isFinite(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });

  const minBid = activeLot ? nextMinBid(auction, activeLot) : 0;

  const pendingPlayers = useMemo(() => {
    const q = openSearch.trim().toLowerCase();
    return pool
      .filter((p) => p.pool_status === 'pending')
      .filter((p) => !q || p.player.ign.toLowerCase().includes(q) || p.player.full_name.toLowerCase().includes(q) || p.player.college.toLowerCase().includes(q))
      .sort((a, b) => a.lot_order - b.lot_order)
      .slice(0, 12);
  }, [pool, openSearch]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      toast.success(label);
      void refresh().catch(() => {});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const submitProxyBid = (e: FormEvent) => {
    e.preventDefault();
    if (!activeLot) return;
    const amount = Number(proxyAmount || minBid);
    if (!activeProxyTeamId) { toast.error('Select a team.'); return; }
    void run(`Bid placed (${formatMoney(amount, auction)})`, async () => {
      await service.adminPlaceBid(activeLot.id, activeProxyTeamId, amount, proxyReason || 'Desk proxy bid');
      setProxyAmount('');
      setProxyReason('');
    });
  };

  return (
    <div className="space-y-6">
      {/* Auction lifecycle bar */}
      <div className="glass-soft flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5">
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill status={auction.status} />
          <div>
            <div className="font-pixel text-sm uppercase text-[#D7D7D7]">{auction.name}</div>
            <div className="text-xs text-[#D7D7D7]/65">
              {pool.filter((p) => p.pool_status === 'sold').length} sold ·{' '}
              {pool.filter((p) => p.pool_status === 'pending').length} pending ·{' '}
              {pool.filter((p) => p.pool_status === 'unsold').length} unsold
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {auction.status === 'completed' && (
            <button
              type="button"
              disabled={busy}
              className="btn-primary !min-h-10 !px-4 !text-[11px]"
              onClick={() => {
                void run('Auction reset and restarted live!', async () => {
                  await service.adminResetAuction();
                  await service.adminSetStatus('live');
                });
              }}
            >
              <Radio size={14} /> Restart Live
            </button>
          )}
          {auction.status !== 'live' && auction.status !== 'completed' && (
            <button
              type="button"
              disabled={busy}
              className="btn-primary !min-h-10 !px-4 !text-[11px]"
              onClick={() => { void run('Auction started live!', () => service.adminSetStatus('live')); }}
            >
              <Radio size={14} /> Start Live
            </button>
          )}
          {auction.status === 'live' && (
            <>
              <button
                type="button"
                disabled={busy || Boolean(activeLot)}
                className="btn-primary !min-h-10 !px-4 !text-[11px]"
                onClick={() => { void run('Advanced to next lot', () => service.adminAdvance()); }}
              >
                <SkipForward size={14} /> Next Lot
              </button>
              <button
                type="button"
                disabled={busy}
                className="btn-ghost !min-h-10 !px-4 !text-[11px]"
                onClick={() => setConfirmEnd(true)}
              >
                <Square size={14} /> End Auction
              </button>
              <button
                type="button"
                disabled={busy}
                className="btn-danger !min-h-10 !px-4 !text-[11px]"
                onClick={() => setConfirmCancel(true)}
              >
                <Ban size={14} /> Cancel
              </button>
            </>
          )}
          {service.startDemoAuction && demoRunning && (
            <button
              type="button"
              disabled={busy}
              className="btn-ghost !min-h-10 !px-4 !text-[11px]"
              onClick={() => {
                void (async () => {
                  try {
                    if (demoPaused) {
                      await service.resumeDemoAuction?.();
                      toast.info('Demo auction resumed.');
                    } else {
                      await service.pauseDemoAuction?.();
                      toast.info('Demo auction paused.');
                    }
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Could not pause demo auction.');
                  }
                })();
              }}
            >
              {demoPaused ? <Play size={14} /> : <Pause size={14} />}
              {demoPaused ? 'Resume Demo' : 'Pause Demo'}
            </button>
          )}
          {service.startDemoAuction && (
            <button
              type="button"
              disabled={busy}
              className="btn-ghost !min-h-10 !px-4 !text-[11px]"
              onClick={() => {
                void (async () => {
                  try {
                    if (demoRunning) {
                      await service.stopDemoAuction?.();
                      toast.info('Demo sandbox stopped.');
                    } else {
                      await service.startDemoAuction?.();
                      toast.success('Demo sandbox started with separate demo teams & players.');
                      navigate('/live');
                    }
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Could not toggle demo auction.');
                  }
                })();
              }}
            >
              {demoRunning ? <XCircle size={14} /> : <Play size={14} />}
              {demoRunning ? 'Exit Demo' : 'Run Demo Auction'}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            className="btn-danger !min-h-10 !px-4 !text-[11px]"
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw size={14} /> Reset Auction
          </button>
        </div>
      </div>

      {/* Countdown Scheduler */}
      <div className="glass-soft flex flex-wrap items-end justify-between gap-3 rounded-3xl p-4 sm:px-5">
        <div className="min-w-[240px] flex-1">
          <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#F28316]">
            Hero Countdown Target (Auction Day)
          </label>
          <input
            type="datetime-local"
            className="field !min-h-10 max-w-xs"
            value={scheduleInput}
            onChange={(e) => setScheduleInput(e.target.value)}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {dayCountdown && dayCountdown.diff > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F28316]/35 bg-[#E15F03]/10 px-2.5 py-1.5 font-pixel text-sm tabular-nums text-[#D7D7D7]">
                {pad2(dayCountdown.days)}d {pad2(dayCountdown.hours)}h {pad2(dayCountdown.minutes)}m {pad2(dayCountdown.seconds)}s
              </span>
            ) : (
              <span className="text-[11px] font-semibold text-[#D7D7D7]/55">
                {auction.scheduled_start_at
                  ? dayCountdown
                    ? 'Auction day has passed'
                    : 'Pick a valid date and time'
                  : 'No countdown date set'}
              </span>
            )}
            <span className="text-[11px] font-semibold text-[#D7D7D7]/45">shown on the homepage hero</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !scheduleInput}
            className="btn-primary !min-h-10 !px-4 !text-[11px]"
            onClick={() => {
              const d = new Date(scheduleInput);
              if (!Number.isFinite(d.getTime())) {
                toast.error('Enter a valid date and time.');
                return;
              }
              void run('Auction countdown updated', () =>
                service.saveAuction({ ...auction, scheduled_start_at: d.toISOString() }),
              );
            }}
          >
            Set Countdown
          </button>
          {auction.scheduled_start_at && (
            <button
              type="button"
              disabled={busy}
              className="btn-ghost !min-h-10 !px-3.5 !text-[11px]"
              onClick={() => {
                setScheduleInput('');
                void run('Countdown cleared', () => service.saveAuction({ ...auction, scheduled_start_at: null }));
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        {/* Active Lot Panel */}
        <div className="space-y-6">
          <div className="glass-soft rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-pixel text-xs uppercase tracking-[0.14em] text-[#D7D7D7]">Active Lot Control</h2>
              {displayLot && <StatusPill status={displayLot.status} />}
            </div>

            {displayLot && displayPool ? (
              <div className="mt-5 space-y-5">
                <div className="flex flex-wrap items-center gap-4">
                  <PlayerAvatar name={displayPool.player.ign} photoUrl={displayPool.player.photo_url} size="lg" role={displayPool.player.role} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-pixel text-xl uppercase text-[#D7D7D7]">{displayPool.player.ign}</span>
                      <span className="chip">Lot #{displayLot.lot_number}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#D7D7D7]/65">
                      {displayPool.player.full_name} · {displayPool.player.college} · {ROLE_LABELS[displayPool.player.role]}
                    </div>
                    <div className="mt-1 text-xs text-[#D7D7D7]/50">
                      Base price: <span className="text-[#D7D7D7]/80">{formatMoney(displayLot.opening_price, auction)}</span>
                    </div>
                    {activeLot && (isScouting || isPausedScouting) && (
                      <div className="mt-1 text-[11px] font-semibold text-[#F28316]">
                        {isPausedScouting ? 'Scouting phase paused. Bidding is still closed.' : `Scouting phase running. Bidding opens in ${scoutingTimer.seconds}s.`}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50">Clock</div>
                    <div className={`mt-1 flex items-center justify-end gap-1 font-pixel text-2xl tabular-nums ${(isBidding && timer.seconds <= 3) || isScouting ? 'text-[#F28316]' : 'text-[#D7D7D7]'}`}>
                      <Timer size={16} />
                      <span>
                        {isScouting ? (
                          <><TabularNumber value={scoutingTimer.seconds} />s</>
                        ) : isBidding ? (
                          <><TabularNumber value={timer.seconds} />s</>
                        ) : isPaused ? (
                          <><TabularNumber value={Math.ceil((displayLot.paused_remaining_ms || 0) / 1000)} />s</>
                        ) : (
                          '—'
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Leading bid readout */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-4">
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50">Current bid</div>
                    <div className="mt-1 font-pixel text-2xl text-[#D7D7D7]">
                      <TabularNumber value={displayLot.current_bid != null ? formatMoney(displayLot.current_bid, auction) : 'No bids'} />
                    </div>
                  </div>
                  {leadingTeam ? (
                    <div className="flex items-center gap-2.5">
                      <TeamLogo team={leadingTeam} size="md" />
                      <div>
                        <div className="text-sm font-bold text-[#D7D7D7]">{leadingTeam.name}</div>
                        <div className="text-[11px] text-[#D7D7D7]/65">{displayLot.leading_leader_name}</div>
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-[#D7D7D7]/50">Waiting for opening bid</span>
                  )}
                </div>

                {/* Primary Controls */}
                {activeLot && (
                  <div className="flex flex-wrap gap-2">
                    {isScouting && (
                      <button type="button" disabled={busy} className="btn-ghost !min-h-10" onClick={() => { void run('Scouting paused', () => service.adminPauseLot(activeLot.id)); }}>
                        <Pause size={14} /> Pause Scouting
                      </button>
                    )}
                    {(isScouting || isPausedScouting) && (
                      <button type="button" disabled={busy} className="btn-primary !min-h-10" onClick={() => { void run('Scouting skipped', () => service.adminSkipScouting(activeLot.id)); }}>
                        <SkipForward size={14} /> Skip Scouting
                      </button>
                    )}
                    {isBidding && (
                      <>
                        <button type="button" disabled={busy} className="btn-ghost !min-h-10" onClick={() => { void run('Lot paused', () => service.adminPauseLot(activeLot.id)); }}>
                          <Pause size={14} /> Pause
                        </button>
                        <button type="button" disabled={busy} className="btn-ghost !min-h-10" onClick={() => { void run('Added 5s', () => service.adminExtendLot(activeLot.id, 5)); }}>
                          <Plus size={14} /> +5s
                        </button>
                        <button type="button" disabled={busy} className="btn-ghost !min-h-10" onClick={() => { void run('Added 15s', () => service.adminExtendLot(activeLot.id, 15)); }}>
                          <Plus size={14} /> +15s
                        </button>
                        <button
                          type="button"
                          disabled={busy || !activeLot.leading_team_id}
                          className="btn-primary !min-h-10"
                          onClick={() => { void run('Sold with the gavel!', () => service.adminGavel(activeLot.id)); }}
                        >
                          <Gavel size={14} /> Sell (Gavel)
                        </button>
                        <button
                          type="button"
                          disabled={busy || Boolean(activeLot.leading_bid_id)}
                          className="btn-danger !min-h-10"
                          onClick={() => { void run('Marked unsold', () => service.adminMarkUnsold(activeLot.id)); }}
                        >
                          <XCircle size={14} /> Mark Unsold
                        </button>
                      </>
                    )}
                    {isPaused && (
                      <button type="button" disabled={busy} className="btn-primary !min-h-10" onClick={() => { void run('Lot resumed', () => service.adminResumeLot(activeLot.id)); }}>
                        <Play size={14} /> Resume Clock
                      </button>
                    )}
                  </div>
                )}

                {/* Proxy bid form */}
                {activeLot && (
                  <form onSubmit={submitProxyBid} className="space-y-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#E15F03]/[0.025] p-4">
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/65">
                      Place bid on behalf of a team (min {formatMoney(minBid, auction)})
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <select className="field" value={activeProxyTeamId} onChange={(e) => setProxyTeamId(e.target.value)}>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.short_name} — {formatMoney(t.budget_remaining, auction)} left
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        className="field"
                        placeholder={`Amount (${minBid})`}
                        value={proxyAmount}
                        onChange={(e) => setProxyAmount(e.target.value)}
                      />
                      <input
                        type="text"
                        className="field"
                        placeholder="Reason (optional)"
                        value={proxyReason}
                        onChange={(e) => setProxyReason(e.target.value)}
                      />
                    </div>
                    <button type="submit" disabled={busy || activeLot.status !== 'bidding'} className="btn-primary !min-h-10 !text-[11px]">
                      <Gavel size={14} /> {activeLot.status === 'scouting' || isPausedScouting ? 'Bidding opens after scouting' : 'Place Desk Bid'}
                    </button>
                  </form>
                )}

                {/* Active lot bid list with void */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/65">
                      Lot bids ({activeBids.length})
                    </span>
                    {activeLot?.leading_bid_id && (
                      <input
                        type="text"
                        className="field !min-h-8 !w-48 !py-1 !text-xs"
                        placeholder="Void reason…"
                        value={voidReason}
                        onChange={(e) => setVoidReason(e.target.value)}
                      />
                    )}
                  </div>
                  {activeBids.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#D7D7D7]/15 py-4 text-center text-xs text-[#D7D7D7]/50">
                      No bids yet on this lot.
                    </div>
                  ) : (
                    <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                      {activeBids.map((bid) => {
                        const team = teams.find((t) => t.id === bid.team_id);
                        return (
                          <div key={bid.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#D7D7D7]/10 bg-[#14110F]/65 px-3 py-2 text-xs">
                            <div className="flex min-w-0 items-center gap-2">
                              <TeamLogo team={team} size="xs" />
                              <div className="min-w-0">
                                <span className={`font-bold ${bid.status === 'voided' ? 'text-[#D7D7D7]/50 line-through' : 'text-[#D7D7D7]'}`}>
                                  {team?.name || 'Team'}
                                </span>
                                <span className="ml-2 text-[#D7D7D7]/50">{formatTime(bid.created_at)}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-pixel text-[11px] text-[#D7D7D7]"><TabularNumber value={formatMoney(bid.amount, auction)} /></span>
                              <StatusPill status={bid.status} />
                              {activeLot && bid.status === 'leading' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  className="rounded-lg border border-[#E15F03]/45 bg-[#E15F03]/15 px-2 py-1 text-[10px] font-bold text-[#E15F03] hover:bg-[#E15F03]/15"
                                  onClick={() => {
                                    void run('Leading bid voided', async () => {
                                      await service.adminVoidBid(bid.id, voidReason || 'Voided by admin');
                                      setVoidReason('');
                                    });
                                  }}
                                >
                                  Void
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-dashed border-[#D7D7D7]/15 py-10 text-center">
                <div className="text-sm font-semibold text-[#D7D7D7]/80">No lot currently open</div>
                <p className="mt-1 text-xs text-[#D7D7D7]/50">Start the auction, or pick a player on the right to put them up now.</p>
              </div>
            )}
          </div>
        </div>

        {/* Open Pending Player Queue */}
        <div className="glass-soft rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-pixel text-xs uppercase tracking-[0.14em] text-[#D7D7D7]">Open Specific Player</h2>
            <span className="text-[11px] text-[#D7D7D7]/50">
              {pool.filter((p) => p.pool_status === 'pending').length} queued
            </span>
          </div>
          <input
            type="text"
            className="field mt-3"
            placeholder="Filter pending players…"
            value={openSearch}
            onChange={(e) => setOpenSearch(e.target.value)}
          />
          <div className="mt-3 max-h-[28rem] space-y-2 overflow-y-auto pr-1">
            {pendingPlayers.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-2 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="xs" role={entry.player.role} />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#D7D7D7]">{entry.player.ign}</div>
                    <div className="truncate text-[10px] text-[#D7D7D7]/50">
                      #{entry.lot_order} · {ROLE_LABELS[entry.player.role]} · {formatMoney(entry.base_price, auction)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || auction.status !== 'live' || Boolean(activeLot)}
                  onClick={() => { void run(`Opened ${entry.player.ign}`, () => service.adminOpenPlayer(entry.id)); }}
                  className="btn-ghost !min-h-8 !px-3 !text-[10px]"
                >
                  Open
                </button>
              </div>
            ))}
            {pendingPlayers.length === 0 && (
              <div className="py-6 text-center text-xs text-[#D7D7D7]/50">No pending players match.</div>
            )}
          </div>
        </div>
      </div>

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        title="End auction?"
        confirmLabel="End auction"
        danger
        busy={busy}
        onConfirm={async () => {
          await run('Auction ended', () => service.adminEndAuction());
          setConfirmEnd(false);
        }}
      >
        <p>Any open player gets marked unsold, and the auction is marked <strong>completed</strong>.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel auction?"
        confirmLabel="Cancel auction"
        danger
        busy={busy}
        onConfirm={async () => {
          await run('Auction cancelled', () => service.adminSetStatus('cancelled'));
          setConfirmCancel(false);
        }}
      >
        <p>The open player goes back to pending and bidding stops.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset all auction results?"
        confirmLabel="Reset auction"
        danger
        busy={busy}
        onConfirm={async () => {
          await run('Auction reset to starting state', () => service.adminResetAuction());
          setConfirmReset(false);
        }}
      >
        <p>This wipes every lot, bid and transaction. All players go back to pending and every team gets its full budget back.</p>
      </ConfirmDialog>
    </div>
  );
}
