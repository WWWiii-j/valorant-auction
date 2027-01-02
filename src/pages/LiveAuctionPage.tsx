import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, ArrowRight, CheckCircle2, ChevronDown, Clock, Gavel, Pause, Play, Plus, Radio,
  ShieldCheck, SkipForward, Trophy, Users, Wallet, XCircle,
} from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useCountdown } from '../components/Countdown';
import { serverNow } from '../lib/serverClock';
import { PlayerAvatar, TeamLogo } from '../components/Brand';
import { EmptyState, LoadingBlock, TrackerButton } from '../components/common';
import { TabularNumber } from '../components/TabularNumber';
import styles from '../components/live-auction/LiveAuctionHud.module.css';
import { ROLE_LABELS, SCOUTING_SECONDS, type Auction, type AuctionPlayerView, type Lot, type Player, type Team } from '../types';
import { isValidTrackerUrl } from '../lib/tracker';
import {
  bidConstraintError, cn, displayIgn, effectiveMaxSquad, formatMoney, formatTime, initials, nextMinBid,
  resolveImageUrl, squadPlayers, tierIncrement, timeAgo,
} from '../lib/format';

const ARC_R = 150;
const ARC_CIRC = 2 * Math.PI * ARC_R;

const RETICLE_TICKS = Array.from({ length: 72 }, (_, i) => {
  const rad = (i * 5 * Math.PI) / 180;
  const isMajor = i % 9 === 0;
  const r1 = isMajor ? 140 : 142;
  const r2 = isMajor ? 148 : 146;
  return {
    x1: (230 + Math.cos(rad) * r1).toFixed(2),
    y1: (230 + Math.sin(rad) * r1).toFixed(2),
    x2: (230 + Math.cos(rad) * r2).toFixed(2),
    y2: (230 + Math.sin(rad) * r2).toFixed(2),
    isMajor,
  };
});

function fmtClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function HudCard({
  heading,
  sub,
  urgent = false,
  className,
  children,
}: {
  heading: string;
  sub?: React.ReactNode;
  urgent?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <aside className={cn(styles.cardWrap, className)} aria-label={heading}>
      <div className={styles.cardTab} aria-hidden="true" />
      <svg className={styles.cardCornerAccent} viewBox="0 0 44 22" fill="none" aria-hidden="true">
        <path d="M2 20H26L42 4" stroke="#F28316" strokeWidth="2.5" />
        <path d="M24 22H28L44 6V2L24 22Z" fill="#F28316" opacity="0.28" />
      </svg>
      <div className={cn(styles.cardFrame, urgent && styles.cardFrameUrgent)}>
        <div className={styles.cardInner}>
          <h2 className={styles.cardHeading}>
            <span>{heading}</span>
            {sub}
          </h2>
          {children}
        </div>
      </div>
    </aside>
  );
}

const LA_TRACE_FWD = [
  'M90 790 L230 650 L360 650 L440 570',
  'M110 210 L260 210 L315 265',
  'M20 680 L120 780',
  'M-40 460 C240 330, 520 510, 820 390 C1080 290, 1260 400, 1480 330',
];

const LA_TRACE_REV = [
  'M1350 790 L1210 650 L1080 650 L1000 570',
  'M1330 210 L1180 210 L1125 265',
  'M1420 680 L1320 780',
  'M-40 560 C280 430, 560 610, 880 480 C1140 375, 1300 475, 1480 410',
];

function makeLiveMaskUrl(paths: string[]): string {
  const strokes = paths
    .map((d) => `<path d='${d}' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'/>`)
    .join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 810' preserveAspectRatio='xMidYMid slice'>${strokes}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const LA_MASK_FWD = makeLiveMaskUrl(LA_TRACE_FWD);
const LA_MASK_REV = makeLiveMaskUrl(LA_TRACE_REV);

function TacticalBackdrop() {
  return (
    <div className={styles.backdropSticky} aria-hidden="true">
      <div className={styles.backdrop}>
        <div className={styles.backdropGrid} />
        <svg className={styles.backdropDeco} viewBox="0 0 1440 810" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="la-diag-red" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E15F03" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#E15F03" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="la-diag-cyan" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#F28316" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#F28316" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M90 790 L230 650 L360 650 L440 570" fill="none" stroke="rgba(215, 215, 215,0.12)" strokeWidth="1" />
          <path d="M1350 790 L1210 650 L1080 650 L1000 570" fill="none" stroke="rgba(215, 215, 215,0.12)" strokeWidth="1" />
          <path d="M110 210 L260 210 L315 265" fill="none" stroke="rgba(215, 215, 215,0.09)" strokeWidth="1" />
          <path d="M1330 210 L1180 210 L1125 265" fill="none" stroke="rgba(215, 215, 215,0.09)" strokeWidth="1" />
          <path d="M-40 460 C240 330, 520 510, 820 390 C1080 290, 1260 400, 1480 330" fill="none" stroke="rgba(242, 131, 22, 0.1)" strokeWidth="1.1" />
          <path d="M-40 560 C280 430, 560 610, 880 480 C1140 375, 1300 475, 1480 410" fill="none" stroke="rgba(225, 95, 3, 0.09)" strokeWidth="1.1" />
          <circle cx="440" cy="570" r="2.5" fill="rgba(215, 215, 215,0.22)" />
          <circle cx="1000" cy="570" r="2.5" fill="rgba(215, 215, 215,0.22)" />
          <circle cx="315" cy="265" r="2" fill="rgba(242, 131, 22,0.28)" />
          <circle cx="1125" cy="265" r="2" fill="rgba(242, 131, 22,0.28)" />
          <line x1="20" y1="680" x2="120" y2="780" stroke="url(#la-diag-red)" strokeWidth="1.2" />
          <line x1="1420" y1="680" x2="1320" y2="780" stroke="url(#la-diag-cyan)" strokeWidth="1.2" />
        </svg>
        <div
          className="contour-mask-layer absolute inset-0 opacity-95"
          style={{ WebkitMaskImage: LA_MASK_FWD, maskImage: LA_MASK_FWD }}
        >
          <span className="contour-wave-bar-fwd" />
        </div>
        <div
          className="contour-mask-layer absolute inset-0 opacity-90"
          style={{ WebkitMaskImage: LA_MASK_REV, maskImage: LA_MASK_REV }}
        >
          <span className="contour-wave-bar-rev" />
        </div>
        <div className={styles.backdropFadeBottom} />
      </div>
      <div className={styles.brackets}>
        <span className={cn(styles.bracket, styles.tl)} />
        <span className={cn(styles.bracket, styles.tr)} />
        <span className={cn(styles.bracket, styles.bl)} />
        <span className={cn(styles.bracket, styles.br)} />
        <span className={cn(styles.tick, styles.tickTl)} />
        <span className={cn(styles.tick, styles.tickTr)} />
        <span className={cn(styles.tick, styles.tickBl)} />
        <span className={cn(styles.tick, styles.tickBr)} />
      </div>
    </div>
  );
}

const ReticleTicksLayer = memo(function ReticleTicksLayer() {
  return (
    <g>
      {RETICLE_TICKS.map((t, i) => (
        <line
          key={i}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={t.isMajor ? 'rgba(255, 255, 255, 0.52)' : 'rgba(215, 215, 215, 0.34)'}
          strokeWidth={t.isMajor ? '1.3' : '1'}
        />
      ))}
    </g>
  );
});

function OrbReticleStage({
  auction,
  lot,
  player,
  soldCount,
  totalCount,
  bidCount,
  isScouting,
  isPausedScouting,
  isBidding,
  isPaused,
  isSettled,
  minBid,
  soldTeamName,
  pulseKey,
  onUrgentChange,
}: {
  auction: Auction;
  lot: Lot | null;
  player: Player | null;
  soldCount: number;
  totalCount: number;
  bidCount: number;
  isScouting: boolean;
  isPausedScouting: boolean;
  isBidding: boolean;
  isPaused: boolean;
  isSettled: boolean;
  minBid: number;
  soldTeamName?: string | null;
  pulseKey: string;
  onUrgentChange: (urgent: boolean) => void;
}) {
  const timer = useCountdown(
    isBidding && lot ? lot.ends_at : null,
    auction.bid_timer_seconds || 15,
    !isBidding || !lot,
  );
  const scoutingTimer = useCountdown(
    isScouting && lot ? lot.ends_at : null,
    SCOUTING_SECONDS,
    !isScouting || !lot,
  );
  const advanceDisplaySeconds = lot?.status === 'sold'
    ? (auction.sold_display_seconds || 6)
    : (auction.unsold_display_seconds || 3);
  const nextTimer = useCountdown(
    isSettled && lot ? lot.next_advance_at : null,
    advanceDisplaySeconds,
    !isSettled || !lot?.next_advance_at,
  );

  const urgent = Boolean(lot && isBidding && timer.seconds <= 5);
  const [pulsing, setPulsing] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const lastPulseRef = useRef(pulseKey);

  const resolvedPhotoUrl = resolveImageUrl(player?.photo_url);

  useEffect(() => {
    setImgFailed(false);
  }, [player?.id, resolvedPhotoUrl]);

  useEffect(() => {
    onUrgentChange(urgent);
  }, [onUrgentChange, urgent]);

  useEffect(() => {
    if (lastPulseRef.current === pulseKey) return;
    lastPulseRef.current = pulseKey;
    setPulsing(true);
    const id = window.setTimeout(() => setPulsing(false), 360);
    return () => window.clearTimeout(id);
  }, [pulseKey]);

  const progress = !lot
    ? 0
    : isScouting
      ? scoutingTimer.progress
      : isBidding
        ? timer.progress
        : isSettled && lot.next_advance_at
          ? nextTimer.progress
          : isPaused
            ? Math.max(0, Math.min(1, ((lot.paused_remaining_ms || 0) / 1000) / Math.max(1, isPausedScouting ? SCOUTING_SECONDS : (auction.bid_timer_seconds || 15))))
            : 0;

  const arcStroke = isSettled
    ? 'rgba(242, 131, 22, 0.78)'
    : urgent
      ? 'rgba(225, 95, 3, 0.92)'
      : isScouting
        ? 'rgba(242, 131, 22, 0.72)'
        : 'rgba(255, 226, 178, 0.56)';

  const teleTl = lot ? `LOT ${String(lot.lot_number).padStart(2, '0')}` : 'STANDBY';
  const teleSync = isBidding ? 'BID LIVE' : isScouting ? 'SCOUTING' : isPaused ? 'PAUSED' : auction.status.toUpperCase();
  const teleTr = `${soldCount}/${totalCount}`;
  const teleBl = lot && lot.current_bid != null ? formatMoney(lot.current_bid, auction) : lot ? formatMoney(lot.opening_price, auction) : 'NO LOT';
  const teleBlSub = lot && lot.current_bid != null ? 'ACTIVE BID' : 'OPENING';
  const teleBr = lot ? `${bidCount} ${bidCount === 1 ? 'BID' : 'BIDS'}` : `${totalCount} POOL`;
  const teleBrSub = lot ? 'LOT BIDS' : 'PLAYERS';

  const hasClock = Boolean(lot && (isScouting || isBidding || isPaused || (isSettled && lot.next_advance_at)));
  const clockLabel = isScouting
    ? 'BIDDING OPENS IN'
    : isPausedScouting
      ? 'SCOUTING PAUSED'
      : isBidding
        ? 'TIME REMAINING'
        : isPaused
          ? 'CLOCK PAUSED'
          : 'NEXT LOT IN';
  const clockValue = isScouting
    ? `${scoutingTimer.seconds}.${scoutingTimer.tenths}s`
    : isBidding
      ? `${timer.seconds}.${timer.tenths}s`
      : isPaused && lot
        ? fmtClock(Math.ceil((lot.paused_remaining_ms || 0) / 1000))
        : isSettled && lot?.next_advance_at
          ? `${nextTimer.seconds}s`
          : '';
  const isAntiSnipeCapped = Boolean(
    lot
    && (
      (lot.extension_count ?? 0) >= 25
      || (lot.max_ends_at && new Date(lot.max_ends_at).getTime() <= serverNow())
    ),
  );
  const inLateWindow = Boolean(
    isBidding
    && timer.msLeft < (auction.late_bid_window_seconds || 0) * 1000,
  );
  const activeExtSeconds = inLateWindow
    ? (auction.late_extension_seconds ?? auction.bid_extension_seconds)
    : auction.bid_extension_seconds;

  const clockNote = !lot
    ? auction.status === 'completed'
      ? 'All lots closed'
      : auction.status === 'cancelled'
        ? 'Auction cancelled'
        : auction.status === 'live'
          ? 'Waiting for next lot'
          : 'Waiting to start'
    : isScouting
      ? 'Review player stats and Tracker.gg before bidding unlocks'
      : isPausedScouting
        ? 'Scouting clock frozen by admin'
        : isBidding
          ? isAntiSnipeCapped
            ? `Max extension cap reached · Min ${formatMoney(minBid, auction)}`
            : `+${activeExtSeconds}s extension on new bid · Min ${formatMoney(minBid, auction)}`
          : isPaused
            ? 'Waiting for admin to resume bidding'
            : isSettled && lot.next_advance_at
              ? 'Advancing automatically'
              : isSettled && !auction.auto_advance
                ? 'Auto-advance is off'
                : `Next min ${formatMoney(minBid, auction)}`;

  const eyebrow = !lot
    ? 'THE AUCTION CORE'
    : isScouting
      ? 'SCOUTING PHASE'
      : isPausedScouting
        ? 'SCOUTING PAUSED'
        : isPaused
          ? 'BIDDING PAUSED'
          : isBidding
            ? 'THE AUCTION CORE'
            : `LOT ${lot.status.toUpperCase()}`;

  return (
    <>
      <div className={cn(styles.orbArena, pulsing && styles.orbArenaPulsing)}>
        <div className={styles.orbFlare} aria-hidden="true" />
        <div className={cn(styles.portraitFrame, urgent && styles.portraitFrameUrgent)}>
          {lot && player ? (
            resolvedPhotoUrl && !imgFailed ? (
              <img
                src={resolvedPhotoUrl}
                alt={player.ign}
                className={styles.portraitImg}
                onError={() => setImgFailed(true)}
              />
            ) : (
              <>
                <span className={styles.portraitInitials}>{initials(displayIgn(player.ign))}</span>
                <span className={styles.portraitFallbackIgn}>{displayIgn(player.ign)}</span>
                <span className={styles.portraitFallbackRole}>{ROLE_LABELS[player.role]}</span>
              </>
            )
          ) : (
            <>
              <div className={styles.portraitStandbyWrap}>
                <span className={styles.portraitStandbyGlow} aria-hidden="true" />
                <img
                  src="/esports-club-logo.png"
                  alt="Esports Club VSP"
                  className={styles.portraitStandbyLogo}
                  draggable={false}
                />
              </div>
              <span className={styles.portraitStandbyText}>Waiting for lot</span>
            </>
          )}
        </div>

        <svg className={styles.reticleSvg} viewBox="0 0 460 460" fill="none" aria-hidden="true">
          <g stroke="#E15F03" strokeWidth="2.2" strokeLinecap="square">
            <path d="M88 106V88H106" />
            <path d="M354 88H372V106" />
            <path d="M88 354V372H106" />
            <path d="M354 372H372V354" />
          </g>

          <circle cx="230" cy="230" r="158" stroke="rgba(215,215,215,0.16)" strokeWidth="1" />

          {/* Subtle muted timer track + single live countdown progress arc */}
          <circle
            cx="230"
            cy="230"
            r={ARC_R}
            stroke="rgba(215,215,215,0.14)"
            strokeWidth="2.2"
          />
          {lot && progress > 0 && (
            <circle
              className={styles.timerArc}
              cx="230"
              cy="230"
              r={ARC_R}
              stroke={arcStroke}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={ARC_CIRC}
              strokeDashoffset={ARC_CIRC * (1 - progress)}
              transform="rotate(-90 230 230)"
            />
          )}

          <g stroke="#E15F03" strokeWidth="1.6">
            <line x1="230" y1="62" x2="230" y2="108" />
            <line x1="224" y1="90" x2="236" y2="90" strokeWidth="1.3" />
            <line x1="230" y1="352" x2="230" y2="398" />
            <line x1="224" y1="370" x2="236" y2="370" strokeWidth="1.3" />
            <line x1="44" y1="230" x2="108" y2="230" />
            <line x1="78" y1="216" x2="78" y2="244" strokeWidth="1.3" />
            <line x1="352" y1="230" x2="416" y2="230" />
            <line x1="382" y1="216" x2="382" y2="244" strokeWidth="1.3" />
          </g>

          <g stroke="rgba(215,215,215,0.55)" strokeWidth="1.4">
            <line x1="116" y1="116" x2="128" y2="128" />
            <line x1="344" y1="116" x2="332" y2="128" />
            <line x1="116" y1="344" x2="128" y2="332" />
            <line x1="344" y1="344" x2="332" y2="332" />
          </g>

          <g className={styles.reticleOrbitCcw}>
            <circle cx="230" cy="230" r="144" stroke="rgba(215,215,215,0.12)" strokeWidth="1" strokeDasharray="2 8" />
            <ReticleTicksLayer />
          </g>

          <g fontSize="9.5" fontWeight="700" letterSpacing="1.1">
            {/* Top-left */}
            <rect x="28" y="54" width="96" height="26" rx="2" fill="rgba(20,17,15,0.86)" stroke="rgba(215, 215, 215,0.26)" strokeWidth="0.75" />
            <text x="35" y="65.5" fill="#D7D7D7">{teleTl}</text>
            <text x="35" y="75.5" fontSize="7.2" fill="#F28316">{teleSync}</text>

            {/* Top-right */}
            <rect x="336" y="54" width="96" height="26" rx="2" fill="rgba(20,17,15,0.86)" stroke="rgba(215, 215, 215,0.26)" strokeWidth="0.75" />
            <text x="425" y="65.5" textAnchor="end" fill="#D7D7D7">{teleTr}</text>
            <text x="425" y="75.5" textAnchor="end" fontSize="7.2" fill="#B0A8A2">SOLD</text>

            {/* Bottom-left */}
            <rect x="28" y="382" width="96" height="26" rx="2" fill="rgba(20,17,15,0.86)" stroke="rgba(215, 215, 215,0.26)" strokeWidth="0.75" />
            <text x="35" y="393.5" fill="#D7D7D7">{teleBl}</text>
            <text x="35" y="403.5" fontSize="7.2" fill="#F28316">{teleBlSub}</text>

            {/* Bottom-right */}
            <rect x="336" y="382" width="96" height="26" rx="2" fill="rgba(20,17,15,0.86)" stroke="rgba(215, 215, 215,0.26)" strokeWidth="0.75" />
            <text x="425" y="393.5" textAnchor="end" fill="#D7D7D7">{teleBr}</text>
            <text x="425" y="403.5" textAnchor="end" fontSize="7.2" fill="#B0A8A2">{teleBrSub}</text>
          </g>
        </svg>

        {isSettled && lot && (
          <div className={styles.soldOverlay} aria-live="polite">
            <div className={styles.soldStamp}>{lot.status === 'sold' ? 'SOLD' : 'UNSOLD'}</div>
            <div className={styles.soldSub}>
              {lot.status === 'sold' && soldTeamName
                ? `${soldTeamName} · ${formatMoney(lot.sold_price, auction)}`
                : 'RETURNED TO UNSOLD POOL'}
            </div>
          </div>
        )}
      </div>

      <div className={styles.centerFooter}>
        <div className={styles.eyebrow}>{eyebrow}</div>
        <h1 className={styles.heroTitle}>
          {lot
            ? `LIVE AUCTION · LOT #${String(lot.lot_number).padStart(2, '0')}`
            : auction.status === 'completed'
              ? 'AUCTION COMPLETE'
              : auction.status === 'cancelled'
                ? 'AUCTION CANCELLED'
                : 'LIVE AUCTION PORTAL'}
        </h1>
        {hasClock ? (
          <div
            className={cn(
              styles.clockPanel,
              urgent && styles.clockPanelUrgent,
              (isScouting || isSettled) && styles.clockPanelCyan,
            )}
            aria-live="off"
          >
            <div className={styles.clockRow}>
              <span className={styles.clockLabel}>{clockLabel}</span>
              <span
                className={cn(
                  styles.clockValue,
                  urgent && styles.heroTimerUrgent,
                  (isScouting || isSettled) && styles.heroTimerCyan,
                )}
              >
                <TabularNumber value={clockValue} />
              </span>
            </div>
            <div className={styles.clockTrack}>
              <div
                className={styles.clockFill}
                style={{
                  width: `${Math.round(progress * 1000) / 10}%`,
                  backgroundColor: urgent ? '#E15F03' : (isScouting || isSettled) ? '#F28316' : '#D7D7D7',
                }}
              />
            </div>
            <div className={styles.clockNote}>{clockNote}</div>
          </div>
        ) : (
          <div className={styles.heroTimer}>{clockNote}</div>
        )}
      </div>
    </>
  );
}

function CompletedAuctionSummary({
  auction,
  teams,
  pool,
}: {
  auction: Auction;
  teams: Team[];
  pool: AuctionPlayerView[];
}) {
  const [tab, setTab] = useState<'squads' | 'top'>('squads');
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);

  const soldPool = useMemo(
    () =>
      pool
        .filter((entry) => entry.pool_status === 'sold')
        .sort((a, b) => (b.sale_price ?? 0) - (a.sale_price ?? 0)),
    [pool],
  );

  const topBuy = soldPool[0] ?? null;
  const topSignings = useMemo(() => soldPool.slice(0, 8), [soldPool]);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  return (
    <section className={styles.completeShell} aria-label="Auction complete summary">
      <div className={styles.completeHeader}>
        <div className={styles.completeTitleWrap}>
          <div className={styles.completeEyebrow}>Final Summary</div>
          <h1 className={styles.completeTitle}>AUCTION COMPLETE</h1>
        </div>

        <div className={styles.completeMeta}>
          <div className={styles.completeInlineStats}>
            <div className={styles.completeStat}>
              <span className={styles.completeStatLabel}>Signed</span>
              <span className={styles.completeStatVal}>{soldPool.length}</span>
            </div>
            <span className={styles.completeStatDivider} aria-hidden="true" />
            <div className={styles.completeStat}>
              <span className={styles.completeStatLabel}>Teams</span>
              <span className={styles.completeStatVal}>{teams.length}</span>
            </div>
            <span className={styles.completeStatDivider} aria-hidden="true" />
            <div className={styles.completeStat}>
              <span className={styles.completeStatLabel}>Top Buy</span>
              <span className={styles.completeStatVal}>
                {topBuy ? formatMoney(topBuy.sale_price ?? 0, auction) : '—'}
              </span>
            </div>
          </div>
          <Link to="/results" className={styles.completeLink}>
            <span>View Full Results</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className={styles.completePanel}>
        <div className={styles.completeTabs} role="tablist" aria-label="Completed auction views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'squads'}
            onClick={() => setTab('squads')}
            className={cn(styles.completeTabBtn, tab === 'squads' && styles.completeTabActive)}
          >
            Team Squads ({teams.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'top'}
            onClick={() => setTab('top')}
            className={cn(styles.completeTabBtn, tab === 'top' && styles.completeTabActive)}
          >
            Most Expensive ({topSignings.length})
          </button>
        </div>

        {tab === 'squads' ? (
          teams.length === 0 ? (
            <div className={styles.completeEmpty}>No active teams in this auction.</div>
          ) : (
            <div className={styles.completeList}>
              {teams.map((team) => {
                const signed = squadPlayers(team.id, pool);
                const maxSquad = effectiveMaxSquad(auction, team);
                const totalSpent = signed.reduce((sum, p) => sum + (p.sale_price ?? 0), 0);
                const isOpen = expandedTeamId === team.id;

                return (
                  <div key={team.id} className={styles.completeRowWrap}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedTeamId((cur) => (cur === team.id ? null : team.id))}
                      className={styles.completeTeamBtn}
                    >
                      <div className={styles.completeTeamLeft}>
                        <TeamLogo team={team} size="xs" />
                        <span className={styles.completeTeamName}>{team.name}</span>
                      </div>
                      <div className={styles.completeTeamRight}>
                        <span className={styles.completeRosterCount}>
                          {signed.length} / {maxSquad}
                        </span>
                        <span className={styles.completeSpend}>{formatMoney(totalSpent, auction)}</span>
                        <ChevronDown
                          size={15}
                          className={cn('text-[#B0A8A2] transition-transform duration-150', isOpen && 'rotate-180')}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    {isOpen && (
                      <div className={styles.completePlayersList}>
                        {signed.length === 0 ? (
                          <div className="py-2 text-xs text-[#B0A8A2]">No players signed.</div>
                        ) : (
                          signed.map((entry) => (
                            <div key={entry.id} className={styles.completePlayerItem}>
                              <div className={styles.completePlayerMain}>
                                <PlayerAvatar
                                  name={displayIgn(entry.player.ign)}
                                  photoUrl={entry.player.photo_url}
                                  size="xs"
                                  role={entry.player.role}
                                />
                                <div className="min-w-0">
                                  <div className={styles.completePlayerIgn}>{displayIgn(entry.player.ign)}</div>
                                  <div className={styles.completePlayerMeta}>
                                    {ROLE_LABELS[entry.player.role]} · {entry.player.rank}
                                  </div>
                                </div>
                              </div>
                              <span className={styles.completeSpend}>
                                {formatMoney(entry.sale_price ?? 0, auction)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : topSignings.length === 0 ? (
          <div className={styles.completeEmpty}>No sold players recorded yet.</div>
        ) : (
          <div className={styles.completeList}>
            {topSignings.map((entry, idx) => {
              const buyer = entry.team_id ? teamById.get(entry.team_id) : null;
              return (
                <div key={entry.id} className={styles.completeTopRow}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={styles.completeRank}>#{idx + 1}</span>
                    <PlayerAvatar
                      name={displayIgn(entry.player.ign)}
                      photoUrl={entry.player.photo_url}
                      size="xs"
                      role={entry.player.role}
                    />
                    <div className="min-w-0">
                      <div className={styles.completePlayerIgn}>{displayIgn(entry.player.ign)}</div>
                      <div className={styles.completePlayerMeta}>
                        {ROLE_LABELS[entry.player.role]} · {entry.player.rank}
                      </div>
                    </div>
                  </div>
                  <div className={styles.completeTopTeam}>
                    <TeamLogo team={buyer} size="xs" />
                    <span className="truncate">{buyer?.name ?? 'Unknown Team'}</span>
                  </div>
                  <span className={styles.completeSpend}>{formatMoney(entry.sale_price ?? 0, auction)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export default function LiveAuctionPage() {
  const { state, loading, refresh, service } = useAuction();
  const { viewer } = useAuth();
  const toast = useToast();

  const [customBid, setCustomBid] = useState('');
  const [busy, setBusy] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const isAdminDemo = viewer?.role === 'admin' && Boolean(service.startDemoAuction);
  const isDemoMode = Boolean(state?.is_demo);
  const demoRunning = isAdminDemo && Boolean(service.isDemoRunning?.());
  const demoPaused = demoRunning && Boolean(service.isDemoPaused?.());

  const handleToggleDemo = async () => {
    if (!isAdminDemo) return;
    try {
      if (demoRunning) {
        await service.stopDemoAuction?.();
        toast.info('Exited demo sandbox — back to your real auction.');
      } else {
        await service.startDemoAuction?.();
        toast.success('Demo sandbox started with separate demo teams & players.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not toggle demo auction.');
    }
  };

  const handlePauseResumeDemo = async () => {
    if (!isAdminDemo || !demoRunning) return;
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
  };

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
      <div className={styles.root}>
        <TacticalBackdrop />
        <div className={styles.stage}>
          <EmptyState icon={<Gavel size={22} />} title="The auction room isn't open right now" />
        </div>
      </div>
    );
  }

  const pulseKey = lot ? `${lot.id}:${lot.status}:${lot.bid_count}:${lot.leading_bid_id ?? ''}` : `idle:${auction.status}`;
  const pulseStrength = lot?.status === 'sold' ? 1.3 : 1.0;
  const activeBidderTeam = lot?.status === 'sold' ? soldTeam : leadingTeam;
  const activeTeams = teams.filter((t) => t.is_active);
  const trackerTeams = useMemo(
    () => [...teams].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.sort_order - b.sort_order),
    [teams],
  );
  const soldCount = pool.filter((p) => p.pool_status === 'sold').length;

  return (
    <div className={styles.root}>
      <TacticalBackdrop />

      <div className={styles.stage}>
        {/* Top status bar */}
        <div className={styles.statusBar}>
          <div className={styles.statusTicker}>
            <span
              className={cn(
                styles.statusPill,
                auction.status === 'live'
                  ? styles.statusPillLive
                  : auction.status === 'completed'
                    ? styles.statusPillCompleted
                    : styles.statusPillIdle,
              )}
            >
              {auction.status === 'live' && <span className={styles.statusPulseDot} aria-hidden="true" />}
              <span>
                {auction.status === 'scheduled'
                  ? 'UPCOMING'
                  : auction.status.toUpperCase()}
              </span>
            </span>

            <span className={styles.statusTitle}>{auction.name}</span>

            <span className={styles.statusCount}>
              <span className={styles.statusCountNum}>{soldCount}</span>
              <span className={styles.statusCountRest}> / {pool.length} SOLD</span>
            </span>
          </div>

          {viewer?.role === 'admin' && (
            <div className="flex items-center gap-2">
              {isAdminDemo && demoRunning && (
                <>
                  <button
                    type="button"
                    onClick={() => { void handlePauseResumeDemo(); }}
                    className={styles.topActionBtn}
                  >
                    {demoPaused ? <Play size={13} /> : <Pause size={13} />}
                    <span>{demoPaused ? 'Resume Demo' : 'Pause Demo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { void handleToggleDemo(); }}
                    className={styles.ctaBtn}
                    style={{ minHeight: 36, padding: '0 14px', fontSize: 11 }}
                  >
                    <XCircle size={13} />
                    <span>Exit Demo</span>
                  </button>
                </>
              )}
              <Link to="/admin" className={styles.topActionBtn}>
                <ShieldCheck size={14} /> Admin Desk
              </Link>
            </div>
          )}
        </div>

        {isDemoMode && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded border border-[#F28316]/45 bg-[#F28316]/[0.08] px-4 py-2.5 text-xs text-[#D7D7D7]">
            <span>
              <strong className="uppercase tracking-[0.1em] text-[#F28316]">
                {isAdminDemo ? 'Demo Sandbox Active' : 'Demo Auction · Viewer Only'}
              </strong>
              {' — '}
              {isAdminDemo
                ? 'Using separate demo teams & players with your Admin Console prices & increment tiers. Leaders can watch live as viewers only; your real data is untouched.'
                : 'You are watching the admin\'s demo auction live in read-only mode. Bidding is disabled.'}
            </span>
            {isAdminDemo && demoRunning && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => { void handlePauseResumeDemo(); }}
                  className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#F28316] underline hover:text-white"
                >
                  {demoPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={() => { void handleToggleDemo(); }}
                  className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#F28316] underline hover:text-white"
                >
                  Exit Demo
                </button>
              </div>
            )}
          </div>
        )}

        {auction.status === 'completed' ? (
          <CompletedAuctionSummary auction={auction} teams={activeTeams} pool={pool} />
        ) : (
          <>
            {/* Main 3-column tactical HUD (>= 1024px) / single stacked column (< 1024px) */}
            <section className={styles.hudGrid} aria-label="Live auction stage">
          {/* LEFT: CURRENT LOT */}
          <HudCard
            heading="CURRENT LOT"
            urgent={urgent}
            className={styles.leftCol}
            sub={
              lot ? (
                <span className={styles.cardSub}>
                  LOT {String(lot.lot_number).padStart(2, '0')}
                </span>
              ) : (
                <span className={styles.cardSub}>STANDBY</span>
              )
            }
          >
            {livePool && lot ? (
              <>
                <div className={styles.lotProfile}>
                  <div className={styles.avatarBox}>
                    <PlayerAvatar
                      name={displayIgn(livePool.player.ign)}
                      photoUrl={livePool.player.photo_url}
                      size="md"
                      role={livePool.player.role}
                    />
                  </div>
                  <div className={styles.metaList}>
                    <div className={styles.metaLine}>
                      <span className={styles.metaLabel}>IGN:</span>
                      <span className={styles.metaValue}>{displayIgn(livePool.player.ign)}</span>
                    </div>
                    <div className={styles.metaLine}>
                      <span className={styles.metaLabel}>Rank:</span>
                      <span className={cn(styles.metaValue, styles.metaRank)}>{livePool.player.rank}</span>
                    </div>
                    <div className={styles.metaLine}>
                      <span className={styles.metaLabel}>Role:</span>
                      <span className={styles.metaValue}>
                        {ROLE_LABELS[livePool.player.role]}
                        {livePool.player.secondary_role ? ` / ${ROLE_LABELS[livePool.player.secondary_role]}` : ''}
                      </span>
                    </div>
                    <div className={styles.metaLine}>
                      <span className={styles.metaLabel}>Name:</span>
                      <span className={styles.metaValue}>{livePool.player.full_name}</span>
                    </div>
                  </div>
                </div>

                <div className={styles.chipRow}>
                  <span className={cn(styles.hudChip, isBidding ? styles.hudChipCoral : isScouting ? styles.hudChipCyan : '')}>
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
                  {livePool.player.main_agents?.map((agent) => (
                    <span key={agent} className={cn(styles.hudChip, styles.hudChipCyan)}>{agent}</span>
                  ))}
                  <span className={styles.hudChip}>{bids.filter((b) => b.status !== 'voided').length} bids</span>
                </div>

                <div className={styles.figures}>
                  <div className={styles.figRow}>
                    <span className={styles.figLabel}>Base:</span>
                    <span className={styles.figVal}>{formatMoney(lot.opening_price, auction)}</span>
                  </div>
                  <div className={styles.figRow}>
                    <span className={styles.figLabel}>{lot.status === 'sold' ? 'Sold for:' : 'Current bid:'}</span>
                    <span className={styles.figBid}>
                      <TabularNumber
                        value={
                          lot.status === 'sold'
                            ? formatMoney(lot.sold_price, auction)
                            : lot.current_bid != null
                              ? formatMoney(lot.current_bid, auction)
                              : 'No bids yet'
                        }
                      />
                    </span>
                  </div>
                </div>

                <div className={styles.bidderRow}>
                  <span className={styles.figLabel}>Bidder:</span>
                  <span
                    className={styles.bidderBadge}
                    style={activeBidderTeam ? { borderColor: `${activeBidderTeam.primary_color}88` } : undefined}
                  >
                    <span
                      className={styles.bidderDot}
                      style={activeBidderTeam ? { backgroundColor: activeBidderTeam.primary_color, boxShadow: `0 0 8px ${activeBidderTeam.primary_color}` } : undefined}
                    />
                    <span className="truncate">{activeBidderTeam?.name || 'OPEN LOT'}</span>
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <TrackerButton url={livePool.player.tracker_url} />
                  {!isValidTrackerUrl(livePool.player.tracker_url) && (
                    <span className="text-[11px] text-[#B0A8A2]">No Tracker.gg profile linked.</span>
                  )}
                </div>
                {livePool.player.bio && (
                  <p className="mt-3 text-xs leading-relaxed text-[#B0A8A2]">{livePool.player.bio}</p>
                )}

                {(isScouting || isPausedScouting) && (
                  <div className="mt-4 rounded border border-[#F28316]/35 bg-[#F28316]/[0.07] px-3 py-2.5 text-xs text-[#D7D7D7]">
                    {isPausedScouting
                      ? 'The scouting clock is paused. Bidding stays closed until it resumes.'
                      : 'Check the player profile now. Bidding opens when the countdown reaches zero.'}
                  </div>
                )}
              </>
            ) : (
              <div className="py-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded border border-[#F28316]/35 bg-[#26211F] text-[#F28316]">
                  <Gavel size={22} />
                </div>
                <div className="mt-4 text-sm font-bold uppercase tracking-wider text-[#D7D7D7]">
                  {auction.status === 'cancelled'
                    ? 'Auction Cancelled'
                    : auction.status === 'live'
                      ? 'Waiting for next lot'
                      : 'We haven\'t started yet'}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#B0A8A2]">
                  {auction.status === 'live'
                    ? 'Next player\'s coming up.'
                    : 'An admin can kick things off from the Admin Console.'}
                </p>
              </div>
            )}
          </HudCard>

          {/* CENTER: ORB + RETICLE + LIVE CONTROLS */}
          <div className={styles.centerCol}>
            <OrbReticleStage
              auction={auction}
              lot={lot}
              player={livePool?.player ?? null}
              soldCount={soldCount}
              totalCount={pool.length}
              bidCount={bids.filter((b) => b.status !== 'voided').length}
              isScouting={isScouting}
              isPausedScouting={isPausedScouting}
              isBidding={isBidding}
              isPaused={isPaused}
              isSettled={isSettled}
              minBid={minBid}
              soldTeamName={soldTeam?.name}
              pulseKey={pulseKey}
              onUrgentChange={setUrgent}
            />

            {(!livePool || !lot) && (
              <div className={styles.emptyStage}>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  {isAdminDemo && !demoRunning && (
                    <button
                      type="button"
                      className={styles.ctaBtn}
                      onClick={() => { void handleToggleDemo(); }}
                    >
                      <Play size={15} /> Run Demo Auction
                    </button>
                  )}
                  <Link to="/players" className={styles.hudBtn}>
                    <Users size={15} /> Browse players
                  </Link>
                  {viewer?.role === 'admin' && (
                    <Link to="/admin" className={styles.ctaBtn}>
                      <Radio size={15} /> Open Admin Console
                    </Link>
                  )}
                </div>
              </div>
            )}

            {/* LEADER READ-ONLY NOTICE DURING DEMO */}
            {isDemoMode && viewer?.role === 'leader' && (
              <div className={styles.deskPanel}>
                <div className="flex items-center gap-2 text-xs text-[#D7D7D7]">
                  <AlertCircle size={15} className="shrink-0 text-[#F28316]" />
                  <span>
                    <strong className="uppercase tracking-[0.08em] text-[#F28316]">Viewer Only</strong>
                    {' — '}Bidding is disabled while the admin runs the demo auction.
                  </span>
                </div>
              </div>
            )}

            {/* LEADER BIDDING DESK */}
            {!isDemoMode && livePool && lot && viewer?.role === 'leader' && myTeam && (
              <div className={styles.deskPanel}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <TeamLogo team={myTeam} size="md" />
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#D7D7D7]">{myTeam.name} Desk</div>
                      <div className="text-[11px] text-[#B0A8A2]">
                        Budget <span className="font-bold text-[#D7D7D7]">{formatMoney(myTeam.budget_remaining, auction)}</span>
                        {' · '}
                        Squad {mySquad.length}/{effectiveMaxSquad(auction, myTeam)}
                      </div>
                    </div>
                  </div>
                  {lot.leading_team_id === myTeam.id && (
                    <span className={cn(styles.hudChip, styles.hudChipCyan)}>
                      <CheckCircle2 size={11} /> You are leading
                    </span>
                  )}
                </div>

                {leaderBlockReason ? (
                  <div className="mt-3 flex items-center gap-2 rounded border border-[#F28316]/25 bg-[#14110F]/80 px-3 py-2.5 text-xs text-[#D7D7D7]">
                    <AlertCircle size={14} className="shrink-0 text-[#E15F03]" />
                    <span>{leaderBlockReason}</span>
                  </div>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <button
                        type="button"
                        disabled={busy || myTeam.budget_remaining < minBid}
                        onClick={() => { void placeLeaderBid(minBid); }}
                        className={cn(styles.ctaBtn, 'col-span-2 sm:col-span-1 !px-3')}
                      >
                        <Gavel size={14} /> <TabularNumber value={formatMoney(minBid, auction)} />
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
                            className={cn(styles.hudBtn, '!min-h-11 tabular-nums')}
                          >
                            <TabularNumber value={formatMoney(adjusted, auction)} />
                          </button>
                        );
                      })}
                    </div>
                    <form onSubmit={handleCustomSubmit} className="mt-2.5 flex gap-2">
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
                      <button type="submit" disabled={busy} className={cn(styles.hudBtn, 'shrink-0 !px-4')}>
                        Place bid
                      </button>
                    </form>
                  </>
                )}
              </div>
            )}

            {/* ADMIN INLINE STAGE CONTROLS */}
            {livePool && lot && viewer?.role === 'admin' && !demoRunning && (
              <div className={styles.adminPanel}>
                <span className="mr-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#E15F03]">
                  Admin controls
                </span>
                {isScouting && (
                  <button
                    type="button"
                    disabled={busy}
                    className={styles.hudBtn}
                    onClick={() => { void runAdminAction('Scouting paused', () => service.adminPauseLot(lot.id)); }}
                  >
                    <Pause size={13} /> Pause
                  </button>
                )}
                {(isScouting || isPausedScouting) && (
                  <button
                    type="button"
                    disabled={busy}
                    className={styles.ctaBtn}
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
                      className={styles.hudBtn}
                      onClick={() => { void runAdminAction('Lot paused', () => service.adminPauseLot(lot.id)); }}
                    >
                      <Pause size={13} /> Pause
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className={styles.hudBtn}
                      onClick={() => { void runAdminAction('Added 5s', () => service.adminExtendLot(lot.id, 5)); }}
                    >
                      <Plus size={13} /> 5s
                    </button>
                    <button
                      type="button"
                      disabled={busy || !lot.leading_team_id}
                      className={styles.ctaBtn}
                      onClick={() => { void runAdminAction('Gavel struck — SOLD', () => service.adminGavel(lot.id)); }}
                    >
                      <Gavel size={13} /> Sold
                    </button>
                    <button
                      type="button"
                      disabled={busy || Boolean(lot.leading_bid_id)}
                      className={cn(styles.hudBtn, '!border-[#E15F03]/50 !text-[#F28316]')}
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
                    className={styles.ctaBtn}
                    onClick={() => { void runAdminAction('Lot resumed', () => service.adminResumeLot(lot.id)); }}
                  >
                    <Play size={13} /> Resume
                  </button>
                )}
                {isSettled && (
                  <button
                    type="button"
                    disabled={busy}
                    className={styles.ctaBtn}
                    onClick={() => { void runAdminAction('Advanced to next lot', () => service.adminAdvance()); }}
                  >
                    <SkipForward size={13} /> Next lot
                  </button>
                )}
                <Link to="/admin" className="ml-auto text-[11px] font-bold text-[#F28316] hover:underline">
                  Full console →
                </Link>
              </div>
            )}

            {/* SPECTATOR CTA */}
            {!viewer && (
              <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-3 rounded border border-[#F28316]/25 bg-[#26211F]/85 px-4 py-3">
                <div className="text-xs text-[#B0A8A2]">
                  You're watching live. Team leaders, sign in to bid.
                </div>
                <Link to="/login" state={{ from: '/live' }} className={cn(styles.ctaBtn, '!min-h-9 !px-4 !text-[11px]')}>
                  Leader login <ArrowRight size={13} />
                </Link>
              </div>
            )}
          </div>

          {/* RIGHT: TEAM PURSE TRACKER */}
          <HudCard
            heading="TEAM PURSE TRACKER"
            className={styles.rightCol}
            sub={
              <Link to="/teams" className={styles.cardSub}>
                Full squads →
              </Link>
            }
          >
            <div className={styles.purseList}>
              {trackerTeams.length === 0 ? (
                <div className="flex items-center gap-2 py-4 text-xs text-[#B0A8A2]">
                  <Wallet size={14} className="text-[#F28316]" /> No teams yet.
                </div>
              ) : (
                trackerTeams.map((team) => {
                  const isLeading = Boolean(lot?.leading_team_id === team.id && (isBidding || isPaused));
                  const isMine = myTeam?.id === team.id;
                  const count = squadPlayers(team.id, pool).length;
                  const max = effectiveMaxSquad(auction, team);
                  const pct = Math.max(0, Math.min(100, (team.budget_remaining / Math.max(1, team.budget_total)) * 100));
                  return (
                    <div
                      key={team.id}
                      data-cursor="blade"
                      className={cn(
                        styles.purseItem,
                        isLeading && styles.purseLeading,
                        isMine && !isLeading && styles.purseMine,
                        !team.is_active && 'opacity-55',
                      )}
                    >
                      <div className={styles.purseTop}>
                        <span className={styles.purseName}>
                          <TeamLogo team={team} size="xs" />
                          <span className="truncate">{team.short_name}</span>
                          {!team.is_active && (
                            <span className="rounded border border-[#D7D7D7]/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#B0A8A2]">
                              Inactive
                            </span>
                          )}
                          {isLeading && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: team.primary_color, boxShadow: `0 0 8px ${team.primary_color}` }}
                              title="Leading"
                            />
                          )}
                        </span>
                        <span className={styles.purseCredits}>
                          <TabularNumber value={formatMoney(team.budget_remaining, auction)} />
                        </span>
                      </div>
                      <div className={styles.purseTrack}>
                        <div
                          className={styles.purseFill}
                          style={{
                            width: `${pct.toFixed(1)}%`,
                            backgroundColor: team.primary_color,
                            boxShadow: `0 0 10px ${team.primary_color}66`,
                          }}
                        />
                      </div>
                      <div className={styles.purseMeta}>
                        <span className="truncate">{team.name}</span>
                        <span>{count}/{max} slots</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </HudCard>
        </section>

        {/* Lower tactical intel strip: Bid Ladder / Up Next / Live Feed */}
        <section className={styles.intelGrid} aria-label="Auction feed and queue">
          <div className={styles.intelCard}>
            <div className={styles.cardHeading}>
              <span>Bid Ladder</span>
              <span className={styles.cardSub}>{bids.length} total</span>
            </div>
            {bids.length === 0 ? (
              <div className={styles.intelEmpty}>
                <Gavel size={16} className="text-[#F28316]/70" />
                <span>No bids on this lot yet.</span>
              </div>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1" data-lenis-prevent>
                {bids.map((bid) => {
                  const team = teams.find((t) => t.id === bid.team_id);
                  const leading = bid.status === 'leading' || bid.status === 'winning';
                  return (
                    <div
                      key={bid.id}
                      className={cn(
                        styles.intelRow,
                        leading && styles.intelRowLeading,
                        bid.status === 'voided' && 'opacity-45 line-through',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <TeamLogo team={team} size="xs" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#D7D7D7]">{team?.name || 'Unknown'}</div>
                          <div className="truncate text-[10px] text-[#B0A8A2]">
                            {bid.placed_by_name} · {formatTime(bid.created_at)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-extrabold tabular-nums text-[#D7D7D7]">
                          <TabularNumber value={formatMoney(bid.amount, auction)} />
                        </div>
                        <div className="text-[9px] font-bold uppercase tracking-wider text-[#F28316]">{bid.status}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className={styles.intelCard}>
            <div className={styles.cardHeading}>
              <span>Up Next</span>
              <Link to="/players" className={styles.cardSub}>Full pool →</Link>
            </div>
            {upcoming.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#B0A8A2]">No one's waiting.</div>
            ) : (
              <div className="space-y-2">
                {upcoming.map((entry, idx) => (
                  <div key={entry.id} data-cursor="blade" className={styles.intelRow}>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 text-center text-[10px] font-bold tabular-nums text-[#F28316]">
                        <TabularNumber value={idx + 1} />
                      </span>
                      <PlayerAvatar name={displayIgn(entry.player.ign)} photoUrl={entry.player.photo_url} size="xs" role={entry.player.role} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-[#D7D7D7]">{entry.player.full_name || displayIgn(entry.player.ign)}</div>
                        <div className="truncate text-[10px] text-[#B0A8A2]">{displayIgn(entry.player.ign)} · {ROLE_LABELS[entry.player.role]}</div>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-bold tabular-nums text-[#D7D7D7]">
                      <TabularNumber value={formatMoney(entry.base_price, auction)} />
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.intelCard}>
            <div className={styles.cardHeading}>
              <span>Live Feed</span>
              <span className={styles.cardSub}>{activity.length} events</span>
            </div>
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1" data-lenis-prevent>
              {activity.slice(0, 20).map((evt) => (
                <div key={evt.id} className="flex items-start justify-between gap-3 border-b border-[#B0A8A2]/15 pb-2 text-xs last:border-0 last:pb-0">
                  <span className="leading-snug text-[#d4dfec]">{evt.message}</span>
                  <span className="shrink-0 text-[10px] text-[#B0A8A2]">{timeAgo(evt.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
          </>
        )}
      </div>
    </div>
  );
}
