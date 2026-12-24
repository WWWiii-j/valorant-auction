import { forwardRef, memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown, ArrowRight, Clock, Gavel, Lock, Mail, MapPin, ShieldCheck, Timer, Trophy, Users, Radio, ChevronRight } from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { PlayerAvatar, TeamLogo } from '../components/Brand';
import { CountUp, HeroItem, HeroStagger } from '../components/MotionPrimitives';
import { TabularNumber } from '../components/TabularNumber';
import { useCountdown } from '../components/Countdown';
import { scrollToElement } from '../lib/smoothScroll';
import { ROLE_LABELS, SCOUTING_SECONDS, type Lot, type Team } from '../types';
import { cn, formatMoney, formatNumber } from '../lib/format';
import { canViewPublicAuction } from '../lib/access';

const CONTOUR_PATHS = [
  'M 620 -60 C 820 110, 1060 50, 1280 210',
  'M 520 -40 C 760 170, 1030 110, 1280 310',
  'M -60 430 C 200 280, 470 500, 770 365 C 990 265, 1130 390, 1290 320',
  'M -60 500 C 220 350, 490 570, 800 435 C 1020 335, 1150 460, 1290 390',
  'M -60 570 C 240 420, 510 640, 830 505 C 1050 405, 1170 530, 1290 460',
  'M -60 640 C 260 490, 530 710, 860 575 C 1080 475, 1190 600, 1290 530',
  'M -60 190 C 170 295, 360 155, 590 235',
  'M -60 120 C 190 225, 390 85, 640 165',
];

function makeContourMaskUrl(indices: number[]): string {
  const paths = indices
    .map((i) => `<path d='${CONTOUR_PATHS[i]}' fill='none' stroke='white' stroke-width='2.1' stroke-linecap='round'/>`)
    .join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 700' preserveAspectRatio='xMidYMid slice'>${paths}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const CONTOUR_MASK_FWD = makeContourMaskUrl([0, 2, 4, 6]);
const CONTOUR_MASK_REV = makeContourMaskUrl([1, 3, 5, 7]);

function AmbientBackdrop({ variant = 'hero' }: { variant?: 'hero' | 'scene' | 'cta' }) {
  const uid = `amb-${variant}`;
  const isHero = variant === 'hero';
  const isScene = variant === 'scene';
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {/* Static soft stage glow (composited once, zero repaint) */}
      <div
        className="absolute inset-0"
        style={{
          background: isHero
            ? 'radial-gradient(ellipse 52% 48% at 78% 36%, rgba(225, 95, 3, 0.16) 0%, rgba(225, 95, 3, 0.05) 45%, transparent 78%), radial-gradient(ellipse 46% 42% at 18% 72%, rgba(242, 131, 22, 0.08) 0%, transparent 70%)'
            : isScene
              ? 'radial-gradient(ellipse 65% 60% at 82% 24%, rgba(225, 95, 3, 0.14) 0%, transparent 72%), radial-gradient(ellipse 55% 55% at 16% 84%, rgba(242, 131, 22, 0.08) 0%, transparent 70%)'
              : 'radial-gradient(ellipse 58% 90% at 86% 20%, rgba(225, 95, 3, 0.2) 0%, rgba(225, 95, 3, 0.06) 46%, transparent 76%), radial-gradient(ellipse 48% 70% at 14% 90%, rgba(242, 131, 22, 0.09) 0%, transparent 72%)',
        }}
      />

      {/* Razor-sharp static base contour lines (cached once on GPU) */}
      <svg
        viewBox="0 0 1200 700"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        className={cn(
          'absolute inset-0 h-full w-full',
          isHero ? 'opacity-90' : isScene ? 'opacity-55' : 'opacity-65',
        )}
      >
        <defs>
          <linearGradient id={`${uid}-base`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#D7D7D7" stopOpacity="0" />
            <stop offset="22%" stopColor="#D7D7D7" stopOpacity="0.09" />
            <stop offset="55%" stopColor="#F28316" stopOpacity="0.16" />
            <stop offset="84%" stopColor="#E15F03" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#E15F03" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g stroke={`url(#${uid}-base)`} strokeWidth="1.2">
          {CONTOUR_PATHS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      </svg>

      {/* Pure-GPU pulse waves masked tightly to the contour curves (zero stroke-dashoffset repaint) */}
      <div
        className={cn(
          'contour-mask-layer absolute inset-0',
          isHero ? 'opacity-100' : isScene ? 'opacity-60' : 'opacity-70',
        )}
        style={{ WebkitMaskImage: CONTOUR_MASK_FWD, maskImage: CONTOUR_MASK_FWD }}
      >
        <span className="contour-wave-bar-fwd" />
      </div>
      <div
        className={cn(
          'contour-mask-layer absolute inset-0',
          isHero ? 'opacity-95' : isScene ? 'opacity-55' : 'opacity-65',
        )}
        style={{ WebkitMaskImage: CONTOUR_MASK_REV, maskImage: CONTOUR_MASK_REV }}
      >
        <span className="contour-wave-bar-rev" />
      </div>

      {isHero && (
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#14110F] to-transparent" />
      )}
    </div>
  );
}

function ScrollProgressBar() {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });
  if (reduced || typeof document === 'undefined') return null;
  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-[62px] z-[60] h-[3px] bg-[#26211F]/90 lg:top-[70px]"
    >
      <motion.div
        style={{ scaleX }}
        className="h-full origin-left bg-gradient-to-r from-[#E15F03] via-[#F28316] to-[#FFD29D] shadow-[0_0_12px_rgba(242,131,22,0.95)]"
      />
    </div>,
    document.body,
  );
}

function ClubLogoShowcase() {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const logoRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (isCoarse) return;
    const frame = frameRef.current;
    const logo = logoRef.current;
    if (!frame) return;

    let rect: DOMRect | null = null;
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

    const onEnter = () => {
      rect = frame.getBoundingClientRect();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!rect) rect = frame.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = clamp((e.clientX - rect.left) / rect.width - 0.5, -0.5, 0.5);
      const ny = clamp((e.clientY - rect.top) / rect.height - 0.5, -0.5, 0.5);
      const rx = (-ny * 14).toFixed(2);
      const ry = (nx * 14).toFixed(2);
      const tx = (nx * 24).toFixed(2);
      const ty = (ny * 24).toFixed(2);
      frame.style.transform = `perspective(900px) translate3d(${tx}px, ${ty}px, 0) rotateX(${rx}deg) rotateY(${ry}deg)`;
      if (logo) {
        const lx = (nx * 14).toFixed(2);
        const ly = (ny * 14).toFixed(2);
        logo.style.transform = `translate3d(${lx}px, ${ly}px, 0) scale(1.04)`;
      }
    };

    const onLeave = () => {
      rect = null;
      frame.style.transform = 'perspective(900px) translate3d(0px, 0px, 0) rotateX(0deg) rotateY(0deg)';
      if (logo) logo.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
    };

    frame.addEventListener('pointerenter', onEnter, { passive: true });
    frame.addEventListener('pointermove', onMove, { passive: true });
    frame.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      frame.removeEventListener('pointerenter', onEnter);
      frame.removeEventListener('pointermove', onMove);
      frame.removeEventListener('pointerleave', onLeave);
    };
  }, [reduced]);

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="order-1 flex flex-col items-center lg:order-2 lg:mt-10 lg:self-start"
    >
      <div
        ref={frameRef}
        data-cursor="blade"
        className="relative flex aspect-square w-full max-w-[280px] items-center justify-center transition-transform duration-200 ease-out will-change-transform sm:max-w-[340px] lg:max-w-[440px] xl:max-w-[470px]"
      >
        <div className="club-logo-glow pointer-events-none absolute inset-12 z-0 rounded-full opacity-45" />

        {/* Minimal Valorant tactical reticle */}
        <svg
          aria-hidden="true"
          viewBox="0 0 440 440"
          fill="none"
          className="pointer-events-none absolute inset-0 z-0 h-full w-full select-none"
        >
          {/* Rotating outer concentric ring */}
          <g className="tactical-reticle-ring">
            <circle
              cx="220"
              cy="220"
              r="184"
              stroke="#D7D7D7"
              strokeOpacity="0.14"
              strokeWidth="1"
              strokeDasharray="10 14"
            />
            <path
              d="M 220 36 A 184 184 0 0 1 350 90"
              stroke="#FF4655"
              strokeOpacity="0.45"
              strokeWidth="1.25"
              className="reticle-arc-pulse"
            />
            <path
              d="M 220 404 A 184 184 0 0 1 90 350"
              stroke="#FF4655"
              strokeOpacity="0.35"
              strokeWidth="1.25"
              className="reticle-arc-pulse"
              style={{ animationDelay: '1.6s' }}
            />
          </g>

          {/* Inner concentric ring */}
          <circle cx="220" cy="220" r="142" stroke="#D7D7D7" strokeOpacity="0.1" strokeWidth="1" />

          {/* 4 crosshair tick lines */}
          <path
            d="M220 18 V48 M220 392 V422 M18 220 H48 M392 220 H422"
            stroke="#D7D7D7"
            strokeOpacity="0.22"
            strokeWidth="1.2"
          />

          {/* Faint corner brackets */}
          <path
            d="M36 56 V36 H56 M384 36 H404 V56 M404 384 V404 H384 M56 404 H36 V384"
            stroke="#D7D7D7"
            strokeOpacity="0.18"
            strokeWidth="1.15"
          />

          {/* Small HUD labels */}
          <text x="42" y="28" fill="#D7D7D7" fillOpacity="0.38" fontSize="8.5" fontFamily="monospace" letterSpacing="1.6">
            VAL // TRGT // VSP-01
          </text>
          <text x="330" y="28" fill="#FF4655" fillOpacity="0.65" fontSize="8.5" fontFamily="monospace" letterSpacing="1.6">
            SECTOR KRC
          </text>
          <text x="42" y="420" fill="#D7D7D7" fillOpacity="0.35" fontSize="8.5" fontFamily="monospace" letterSpacing="1.6">
            SYS // ACTIVE
          </text>
        </svg>

        <div className="club-logo-art relative z-10 flex w-[66%] items-center justify-center">
          <div
            ref={logoRef}
            className="relative flex w-full origin-center items-center justify-center transition-transform duration-200 ease-out will-change-transform"
          >
            <img
              src="/esports-club-logo.png"
              alt="Esports Club, GITAM VSP"
              width={1000}
              height={619}
              className="block h-auto w-full select-none object-contain"
              draggable={false}
            />
            {!reduced && (
              <span aria-hidden="true" className="logo-sheen-mask pointer-events-none absolute inset-0 overflow-hidden">
                <span className="logo-scan-sheen block h-full w-1/2" />
              </span>
            )}
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-[11px] font-bold uppercase tracking-[0.18em] text-[#D7D7D7]/60">
        PRESENTED BY ESPORTS CLUB, GITAM VSP
      </p>
    </motion.div>
  );
}

function computeAuctionCountdown(targetIso: string | null | undefined) {
  if (!targetIso) return null;
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) return null;
  const diff = Math.max(0, targetMs - Date.now());
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { diff, days, hours, minutes, seconds };
}

function HeroAuctionCountdown({
  status,
  scheduledStartAt,
  activeLot,
  bidTimerSeconds,
  canSeeTeams,
}: {
  status?: string;
  scheduledStartAt?: string | null;
  activeLot?: Lot | null;
  bidTimerSeconds?: number;
  canSeeTeams: boolean;
}) {
  const isLive = status === 'live';
  const isEnded = status === 'completed' || status === 'cancelled';
  const isScouting = isLive && activeLot?.status === 'scouting';
  const isBidding = isLive && activeLot?.status === 'bidding';
  const isPaused = isLive && activeLot?.status === 'paused';
  const isPausedScouting = isPaused && activeLot?.paused_from_status === 'scouting';
  const isSettled = isLive && (activeLot?.status === 'sold' || activeLot?.status === 'unsold');
  const lotTimer = useCountdown(isBidding ? activeLot?.ends_at : null, bidTimerSeconds || 15, !isBidding);
  const scoutingTimer = useCountdown(isScouting ? activeLot?.ends_at : null, SCOUTING_SECONDS, !isScouting);
  const nextTimer = useCountdown(
    isSettled ? activeLot?.next_advance_at : null,
    6,
    !isSettled || !activeLot?.next_advance_at,
  );
  const [remaining, setRemaining] = useState(() => computeAuctionCountdown(scheduledStartAt));

  useEffect(() => {
    setRemaining(computeAuctionCountdown(scheduledStartAt));
    if (!scheduledStartAt) return;
    const id = window.setInterval(() => {
      setRemaining(computeAuctionCountdown(scheduledStartAt));
    }, 1000);
    return () => window.clearInterval(id);
  }, [scheduledStartAt]);

  const pad = (n: number) => String(n).padStart(2, '0');
  const cardClass = 'inline-block w-full max-w-lg rounded-2xl border border-[#F28316]/30 bg-[#26211F]/70 p-4 sm:p-5';
  // The auction-day countdown wins over every other state while the start time is in the future.
  const hasFutureStart = Boolean(remaining && remaining.diff > 0);
  const hasScheduledDate = Boolean(scheduledStartAt) && remaining !== null;
  const showDateCard = hasFutureStart || (!isLive && (hasScheduledDate || !isEnded));

  const dateCard = showDateCard ? (
    <div className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#F28316]">
          <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F28316] opacity-65" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#F28316]" />
          </span>
          <Clock size={12} /> Countdown to auction day
        </span>
        {scheduledStartAt && (
          <span className="text-[11px] font-semibold text-[#D7D7D7]/55">
            {new Date(scheduledStartAt).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </span>
        )}
      </div>

      {hasFutureStart && remaining ? (
        <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
          {[
            { label: 'Days', value: pad(remaining.days), isSecs: false },
            { label: 'Hours', value: pad(remaining.hours), isSecs: false },
            { label: 'Mins', value: pad(remaining.minutes), isSecs: false },
            { label: 'Secs', value: pad(remaining.seconds), isSecs: true },
          ].map((unit) => (
            <div
              key={unit.isSecs ? `Secs-${unit.value}` : unit.label}
              className={cn(
                'rounded-xl border bg-[#14110F]/80 px-2 py-2.5 text-center sm:py-3',
                unit.isSecs ? 'countdown-tick-in border-[#F28316]/30' : 'border-[#D7D7D7]/10',
              )}
            >
              <div
                className={cn(
                  'font-pixel text-2xl leading-none tabular-nums sm:text-4xl',
                  unit.isSecs ? 'text-[#F28316]' : 'text-[#D7D7D7]',
                )}
              >
                <TabularNumber value={unit.value} />
              </div>
              <div className="mt-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/50">
                {unit.label}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 font-pixel text-lg uppercase tracking-wider text-[#F28316] sm:text-xl">
          {remaining ? 'Starting any moment…' : 'Auction day to be announced'}
        </div>
      )}
    </div>
  ) : null;

  if (isLive) {
    return (
      <div className="mt-8 space-y-5">
        {dateCard}
        {!hasFutureStart && (
        <div className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#F28316]">
              <span className="live-dot !bg-[#F28316] after:!border-[#F28316]/60" /> Auction is live now
            </span>
            {activeLot && (
              <span className="text-[11px] font-semibold text-[#D7D7D7]/55">Lot {activeLot.lot_number}</span>
            )}
          </div>
          {isScouting && activeLot ? (
            <>
              <div className="mt-2 font-pixel text-4xl leading-none tabular-nums text-[#F28316] sm:text-5xl">
                <TabularNumber value={scoutingTimer.seconds} />
                <span className="ml-1 text-lg text-[#D7D7D7]/50">.<TabularNumber value={scoutingTimer.tenths} />s</span>
              </div>
              <div className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/50">
                Scouting Phase · bidding opens at zero
              </div>
            </>
          ) : isBidding && activeLot ? (
            <>
              <div className={`mt-2 font-pixel text-4xl leading-none tabular-nums sm:text-5xl ${lotTimer.seconds <= 3 ? 'text-[#F28316] pulse-soft' : 'text-[#D7D7D7]'}`}>
                <TabularNumber value={lotTimer.seconds} />
                <span className="ml-1 text-lg text-[#D7D7D7]/50">.<TabularNumber value={lotTimer.tenths} />s</span>
              </div>
              <div className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/50">
                Time left on this player
              </div>
            </>
          ) : isPaused && activeLot ? (
            <>
              <div className="mt-2 font-pixel text-4xl leading-none tabular-nums text-[#F28316] sm:text-5xl">
                <TabularNumber value={Math.ceil((activeLot.paused_remaining_ms || 0) / 1000)} />
                <span className="ml-1 text-lg text-[#F28316]">s</span>
              </div>
              <div className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/50">
                {isPausedScouting ? 'Scouting paused' : 'Clock paused'}
              </div>
            </>
          ) : isSettled && activeLot?.next_advance_at ? (
            <>
              <div className="mt-2 font-pixel text-4xl leading-none tabular-nums text-[#D7D7D7] sm:text-5xl">
                <TabularNumber value={nextTimer.seconds} />
                <span className="ml-1 text-lg text-[#D7D7D7]/50">s</span>
              </div>
              <div className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/50">
                Next player in
              </div>
            </>
          ) : (
            <div className="mt-3 font-pixel text-lg uppercase tracking-wider text-[#F28316] sm:text-xl">
              Waiting for the next player…
            </div>
          )}
        </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link
            to="/live"
            className="btn-primary !min-h-14 !px-7 !text-sm shadow-[0_0_36px_rgba(242,131,22,0.58)] hover:shadow-[0_0_48px_rgba(242,131,22,0.82)]"
          >
            <span className="live-dot !bg-[#14110F] after:!border-[#14110F]/60" />
            <span className="font-pixel tracking-wider">LIVE NOW, Watch</span>
            <ArrowRight size={17} />
          </Link>
          <Link to="/teams" className="btn-ghost !min-h-14 !px-6 !text-xs">
            See the teams <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-5">
      {dateCard}

      <div className="flex flex-col gap-3 sm:flex-row">
        {canSeeTeams ? (
          <>
            <Link to="/live" className="btn-primary !min-h-12 !px-6 !text-xs">
              <Radio size={16} /> Watch the auction
            </Link>
            <Link to="/teams" className="btn-ghost !min-h-12 !px-6 !text-xs">
              See the teams <ArrowRight size={15} />
            </Link>
          </>
        ) : (
          <Link to="/login" className="btn-primary !min-h-12 !px-6 !text-xs">
            <Radio size={16} /> Leader / Admin Login
          </Link>
        )}
      </div>
    </div>
  );
}

const STORY_STEPS = [
  { icon: Timer, step: '01', title: '45s Scouting Phase', text: 'Every player opens with a 45-second scouting window to review their rank, K/D, and Tracker.gg profile before bidding unlocks.' },
  { icon: Gavel, step: '02', title: 'Captains fight it out', text: "Team leaders bid live from their own screens by at least the next increment. Every bid extends the clock, so a last-second click won't steal anyone." },
  { icon: Trophy, step: '03', title: 'Sold', text: "Clock hits zero, top bid wins. Credits are deducted from the team's budget and the player joins the roster." },
];

const SAMPLE_PLAYER = { name: 'Akshith', ign: 'AKSHITH', college: 'GITAM Vizag', rank: 'Silver', role: 'Duelist', basePrice: 50 };
interface StoryBid {
  team: string;
  short: string;
  color: string;
  textColor: string;
  amount: number;
}
const STORY_BID_AMOUNTS = [60, 70, 80, 90];

// Story demo bids use the teams the admin added in the admin console.
function buildStoryBids(teams: Team[]): StoryBid[] {
  const active = teams.filter((team) => team.is_active);
  const source = active.length > 0 ? active : teams;
  if (source.length === 0) {
    return STORY_BID_AMOUNTS.map((amount, index) => {
      const letter = String.fromCharCode(65 + index);
      return {
        team: `Team ${letter}`,
        short: `T${letter}`,
        color: index % 2 === 0 ? '#D7D7D7' : '#F28316',
        textColor: '#14110F',
        amount,
      };
    });
  }
  return STORY_BID_AMOUNTS.map((amount, index) => {
    const team = source[index % source.length];
    return {
      team: team.name,
      short: team.short_name,
      color: team.primary_color,
      textColor: team.secondary_color,
      amount,
    };
  });
}
const STORY_BID_THRESHOLDS = [0.14, 0.34, 0.54, 0.74];
const STORY_START_TIMER = 8;
const STORY_BID_EXTENSION = 3;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function formatStoryClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildStoryFrame(t: number, bids: StoryBid[]) {
  const u1 = clamp01(t);
  const u2 = clamp01(t - 1);
  const u3 = clamp01(t - 2);

  const rise = easeOutCubic(clamp01(u1 / 0.72));
  const spotlight = clamp01(u1 / 0.55);
  const basePrice = clamp01((u1 - 0.34) / 0.26);

  let amount = SAMPLE_PLAYER.basePrice;
  let leaderIndex = -1;
  let timerCount = 0;
  let timerPop = 0;

  const bidChips = bids.map((bid, index) => {
    const threshold = STORY_BID_THRESHOLDS[index];
    const c = clamp01((u2 - threshold) / 0.14);
    const eased = easeOutCubic(c);
    amount += (bid.amount - amount) * eased;
    if (u2 >= threshold + 0.02) leaderIndex = index;
    if (u2 >= threshold + 0.04) timerCount = index + 1;
    const popWindow = clamp01((u2 - (threshold + 0.04)) / 0.1);
    if (popWindow > 0 && popWindow < 1) timerPop = Math.max(timerPop, Math.sin(Math.PI * popWindow) * 0.09);
    return {
      opacity: clamp01(c * 2.5),
      scale: 0.72 + 0.28 * easeOutBack(c),
      y: (1 - eased) * 12,
      active: false,
    };
  });
  bidChips.forEach((bid, index) => { bid.active = index === leaderIndex; });

  const timerBefore = STORY_START_TIMER + timerCount * STORY_BID_EXTENSION;
  const timerDown = clamp01(u3 / 0.28);
  const timer = u3 > 0 ? timerBefore * (1 - timerDown) : timerBefore;

  const stampT = clamp01((u3 - 0.3) / 0.16);
  const stampOpacity = clamp01(stampT / 0.25);
  const stampScale = 2.2 - 1.2 * easeOutBack(stampT);
  const stampRotate = -34 + 22 * easeOutCubic(stampT);

  const shakeWindow = clamp01((u3 - 0.36) / 0.26);
  const shaking = shakeWindow > 0 && shakeWindow < 1;
  const decay = 1 - shakeWindow;
  const shakeX = shaking ? Math.sin(shakeWindow * Math.PI * 6) * 7 * decay : 0;
  const shakeY = shaking ? Math.cos(shakeWindow * Math.PI * 7) * 3 * decay : 0;

  const flash = Math.sin(Math.PI * clamp01((u3 - 0.32) / 0.34)) * 0.8;
  const slide = easeInOutCubic(clamp01((u3 - 0.62) / 0.38));
  const slotGlow = clamp01((u3 - 0.72) / 0.28);

  return {
    rise,
    spotlight,
    basePrice,
    bids: bidChips,
    amount,
    leaderIndex,
    timer,
    timerPop,
    stampOpacity,
    stampScale,
    stampRotate,
    shakeX,
    shakeY,
    flash,
    slide,
    slotGlow,
    cardOpacity: clamp01(u1 / 0.25),
    cardRiseY: (1 - rise) * 54,
    cardScale: 0.9 + 0.1 * rise,
  };
}

function getStoryBeat(progress: number) {
  const scaled = clamp01(progress) * 3;
  const activeStep = Math.min(2, Math.floor(scaled));
  const local = scaled - activeStep;
  return { activeStep, timeline: activeStep + clamp01(local / 0.55) };
}

interface AuctionSceneHandle {
  update: (t: number, focus: number) => void;
}

const AuctionScene = memo(forwardRef<AuctionSceneHandle, { bids: StoryBid[] }>(function AuctionScene({ bids }, ref) {
  const spotlightRef = useRef<HTMLDivElement>(null);
  const timerBadgeRef = useRef<HTMLDivElement>(null);
  const timerTextRef = useRef<HTMLSpanElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const slotGlowRef = useRef<HTMLDivElement>(null);
  const slotBorderRef = useRef<HTMLDivElement>(null);
  const slotContentRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const cardRiseRef = useRef<HTMLDivElement>(null);
  const basePriceRef = useRef<HTMLDivElement>(null);
  const stampRef = useRef<HTMLDivElement>(null);
  const sidePanelRef = useRef<HTMLDivElement>(null);
  const amountLabelRef = useRef<HTMLDivElement>(null);
  const amountValueRef = useRef<HTMLSpanElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const bidRefs = useRef<Array<HTMLDivElement | null>>([]);
  const bidActiveRef = useRef<boolean[]>(bids.map(() => false));

  const apply = (t: number, focus: number) => {
    const frame = buildStoryFrame(t, bids);
    const focusStep = Math.max(0, Math.min(2, focus));
    const cardSlideScale = frame.cardScale * (1 - 0.5 * frame.slide);
    const timerSeconds = Math.max(0, Math.ceil(frame.timer - 0.0001));
    const amountLabel = t >= 2.28 ? 'Winning bid' : frame.leaderIndex >= 0 ? 'Current bid' : 'Base price';

    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = String(frame.spotlight * 0.9);
      spotlightRef.current.style.transform = `translateX(-50%) scale(${0.84 + 0.16 * frame.rise})`;
    }
    if (timerBadgeRef.current) {
      timerBadgeRef.current.style.transform = `scale(${1 + frame.timerPop})`;
    }
    if (timerTextRef.current) {
      timerTextRef.current.textContent = formatStoryClock(timerSeconds);
      timerTextRef.current.dataset.urgent = String(timerSeconds <= 5);
    }
    if (slotRef.current) slotRef.current.style.opacity = focusStep === 2 ? '1' : '0.32';
    if (slotGlowRef.current) slotGlowRef.current.style.opacity = String(frame.slotGlow);
    if (slotBorderRef.current) slotBorderRef.current.style.opacity = String(frame.slotGlow * 0.9);
    if (slotContentRef.current) slotContentRef.current.style.opacity = focusStep === 2 ? '1' : '0';
    if (cardRef.current) {
      cardRef.current.style.opacity = String(frame.cardOpacity * (focusStep === 1 ? 0.72 : 1));
      cardRef.current.style.transform = `translate3d(${frame.shakeX}px, ${frame.cardRiseY + frame.shakeY}px, 0)`;
    }
    if (cardRiseRef.current) {
      cardRiseRef.current.style.transform = `translateY(${frame.slide * 68}%) scale(${cardSlideScale})`;
    }
    if (basePriceRef.current) {
      basePriceRef.current.style.opacity = String(frame.basePrice);
      basePriceRef.current.style.transform = `translateY(${(1 - frame.basePrice) * 8}px)`;
    }
    if (stampRef.current) {
      stampRef.current.style.opacity = String(frame.stampOpacity);
      stampRef.current.style.transform = `scale(${frame.stampScale}) rotate(${frame.stampRotate}deg)`;
    }
    if (sidePanelRef.current) sidePanelRef.current.style.opacity = focusStep === 2 ? '0.68' : '1';
    if (amountLabelRef.current) amountLabelRef.current.textContent = amountLabel;
    if (amountValueRef.current) amountValueRef.current.textContent = formatNumber(Math.round(frame.amount));
    if (flashRef.current) flashRef.current.style.opacity = String(frame.flash);

    frame.bids.forEach((chip, index) => {
      const el = bidRefs.current[index];
      if (!el) return;
      el.style.opacity = String(chip.opacity);
      el.style.transform = `translate3d(0, ${chip.y}px, 0) scale(${chip.scale})`;
      if (bidActiveRef.current[index] !== chip.active) {
        bidActiveRef.current[index] = chip.active;
        el.classList.toggle('story-bid-active', chip.active);
      }
    });
  };

  useImperativeHandle(ref, () => ({ update: apply }), [bids]);
  useLayoutEffect(() => {
    bidActiveRef.current = bids.map(() => false);
    apply(0, 0);
  }, [bids]);

  const initialTimer = Math.max(0, Math.ceil(buildStoryFrame(0, bids).timer - 0.0001));
  const winningBid = bids[bids.length - 1];

  return (
    <div className="relative aspect-[4/3] w-full select-none overflow-hidden rounded-3xl border border-[#D7D7D7]/10 bg-[#14110F] shadow-[0_30px_70px_-40px_rgba(20,17,15,0.85)]">
      <AmbientBackdrop variant="scene" />

      <div
        ref={spotlightRef}
        className="pointer-events-none absolute left-[24%] top-[-8%] h-[100%] w-[64%]"
        style={{
          opacity: 0,
          transform: 'translateX(-50%) scale(0.84)',
          backgroundImage: 'radial-gradient(ellipse at 50% 34%, rgba(242,131,22,0.34), rgba(242,131,22,0.08) 42%, transparent 70%)',
        }}
      />

      <div className="absolute inset-x-[4%] top-[4%] z-30 flex items-start justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D7D7D7]/12 bg-[#14110F]/85 px-2.5 py-1 text-[8px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/70 sm:text-[9px]">
          <span className="live-dot !h-1.5 !w-1.5" />
          Lot 08
        </div>
        <div
          ref={timerBadgeRef}
          className="rounded-xl border border-[#D7D7D7]/12 bg-[#26211F]/85 px-2.5 py-1.5"
          style={{ transformOrigin: 'right top' }}
        >
          <div className="flex items-center justify-end gap-1.5">
            <Timer size={11} className="text-[#D7D7D7]/50" />
            <span
              ref={timerTextRef}
              data-urgent="false"
              className="story-timer font-pixel text-base leading-none tabular-nums sm:text-2xl lg:text-3xl"
            >
              {formatStoryClock(initialTimer)}
            </span>
          </div>
        </div>
      </div>

      <div
        ref={slotRef}
        className="absolute left-[4%] top-[65%] z-10 h-[30%] w-[40%] rounded-xl border border-dashed border-[#D7D7D7]/15 bg-[#26211F]/35 transition-opacity duration-500"
        style={{ opacity: 0.32 }}
        aria-hidden="true"
      >
        <div ref={slotGlowRef} className="absolute inset-0 rounded-xl bg-[#E15F03]/10" style={{ opacity: 0 }} />
        <div ref={slotBorderRef} className="absolute inset-0 rounded-xl border-2 border-[#F28316]" style={{ opacity: 0 }} />
        <div
          ref={slotContentRef}
          className="absolute inset-0 flex items-center justify-between px-[8%] transition-opacity duration-500"
          style={{ opacity: 0 }}
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#D7D7D7]/20 font-pixel text-[7px] sm:h-9 sm:w-9 sm:text-[9px]"
            style={{ backgroundColor: winningBid.color, color: winningBid.textColor }}
          >
            {winningBid.short}
          </span>
          <span className="font-pixel text-[8px] text-[#F28316] sm:text-[10px]">PTS <TabularNumber value={winningBid.amount} /></span>
        </div>
      </div>

      <div
        ref={cardRef}
        className="absolute left-[8%] top-[12%] z-20 w-[32%] transition-opacity duration-500"
        style={{ opacity: 0, transform: 'translate3d(0, 54px, 0)' }}
      >
        <div ref={cardRiseRef} className="relative aspect-[3/4] w-full origin-center">
          <div className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#D7D7D7]/15 bg-[linear-gradient(160deg,#26211F,#14110F)] p-[9%] shadow-[0_20px_36px_-18px_rgba(0,0,0,0.9)]">
            <div className="absolute inset-x-0 top-0 h-[3px] bg-[#E15F03]" />
            <div className="absolute inset-0 opacity-[0.18]" style={{ backgroundImage: 'radial-gradient(rgba(215,215,215,0.6) 0.5px, transparent 0.5px)', backgroundSize: '8px 8px' }} />
            <div className="relative flex items-center justify-end text-[7px] font-pixel uppercase tracking-wider sm:text-[8px] lg:text-[9px]">
              <span className="text-[#F28316]">{SAMPLE_PLAYER.role}</span>
            </div>
            <div className="relative mt-[5%] flex flex-1 flex-col items-center justify-center">
              <PlayerAvatar name={SAMPLE_PLAYER.name} size="md" role="duelist" />
              <div className="mt-[6%] font-pixel text-[11px] uppercase tracking-wide text-[#D7D7D7] sm:text-base lg:text-xl">{SAMPLE_PLAYER.ign}</div>
              <div className="mt-0.5 text-center text-[7px] text-[#D7D7D7]/55 sm:text-[9px] lg:text-[10px]">
                {SAMPLE_PLAYER.college} · {SAMPLE_PLAYER.rank}
              </div>
            </div>
            <div
              ref={basePriceRef}
              className="relative rounded-lg border border-[#F28316]/35 bg-[#E15F03]/10 px-[6%] py-[5%] text-center"
              style={{ opacity: 0, transform: 'translateY(8px)' }}
            >
              <div className="text-[5px] font-extrabold uppercase tracking-[0.18em] text-[#D7D7D7]/55 sm:text-[7px] lg:text-[8px]">Base price</div>
              <div className="mt-0.5 font-pixel text-[10px] text-[#F28316] sm:text-sm lg:text-base">PTS <TabularNumber value={SAMPLE_PLAYER.basePrice} /></div>
            </div>
          </div>
          <div
            ref={stampRef}
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
            style={{ opacity: 0, transform: 'scale(2.2) rotate(-34deg)' }}
          >
            <span className="stamp-border rounded-md px-2.5 py-1 font-pixel text-lg uppercase tracking-wider sm:px-3 sm:text-2xl lg:text-3xl">SOLD</span>
          </div>
        </div>
      </div>

      <div
        ref={sidePanelRef}
        className="absolute right-[4%] top-[18%] z-20 flex w-[45%] flex-col gap-[3%] transition-opacity duration-500"
        style={{ opacity: 1 }}
      >
        <div className="rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/80 px-[6%] py-[4.5%]">
          <div ref={amountLabelRef} className="text-[8px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/55 sm:text-[9px] lg:text-[10px]">Base price</div>
          <div className="mt-1 font-pixel text-lg leading-none tabular-nums text-[#D7D7D7] sm:text-2xl lg:text-3xl">
            PTS <span ref={amountValueRef}>{formatNumber(SAMPLE_PLAYER.basePrice)}</span>
          </div>
          <div className="mt-1.5 text-[7px] font-semibold text-[#D7D7D7]/45 sm:text-[8px]">
            Every bid adds +{STORY_BID_EXTENSION}s
          </div>
        </div>
        <div className="flex flex-col gap-[5%]">
          {bids.map((bid, index) => (
            <div
              key={`${bid.short}-${index}`}
              ref={(el) => { bidRefs.current[index] = el; }}
              className="story-bid flex items-center gap-2 rounded-xl border px-[5%] py-[4%]"
              style={{ opacity: 0, transformOrigin: 'left center' }}
            >
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#D7D7D7]/15 font-pixel text-[6px] sm:h-6 sm:w-6 sm:text-[7px] lg:h-8 lg:w-8 lg:text-[9px]"
                style={{ backgroundColor: bid.color, color: bid.textColor }}
              >
                {bid.short}
              </span>
              <div className="min-w-0 flex-1 truncate text-[9px] font-bold text-[#D7D7D7] sm:text-[11px] lg:text-xs">{bid.team}</div>
              <span className="story-bid-amount shrink-0 font-pixel text-[8px] sm:text-[10px] lg:text-xs">
                PTS <TabularNumber value={bid.amount} />
              </span>
            </div>
          ))}
        </div>
      </div>

      <div
        ref={flashRef}
        className="pointer-events-none absolute inset-0 z-40"
        style={{
          opacity: 0,
          backgroundImage: 'radial-gradient(circle at 24% 55%, rgba(242,131,22,0.95), rgba(225,95,3,0.3) 58%, transparent 82%)',
        }}
      />
    </div>
  );
}));

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

function StoryHeading() {
  const { state } = useAuction();
  const count = (state?.teams ?? []).filter((team) => team.is_active).length;
  return (
    <div className="max-w-2xl">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">How it works</div>
      <h2 className="mt-3 font-pixel text-2xl uppercase leading-snug text-[#D7D7D7] sm:text-3xl">
        {count > 1 ? `${count} teams, one table, every number in the open.` : 'One table, every number in the open.'}
      </h2>
    </div>
  );
}

function useStoryBids(): StoryBid[] {
  const { state } = useAuction();
  const teams = state?.teams;
  const viewer = state?.viewer;
  const auction = state?.auction;
  const canSeeTeams = canViewPublicAuction(viewer, auction);
  return useMemo(() => buildStoryBids(canSeeTeams ? (teams ?? []) : []), [canSeeTeams, teams]);
}

function DesktopStory() {
  const trackRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<AuctionSceneHandle>(null);
  const [activeStep, setActiveStep] = useState(0);
  const bids = useStoryBids();

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let lastStep = 0;
    const apply = (progress: number) => {
      const beat = getStoryBeat(clamp01(progress));
      sceneRef.current?.update(beat.timeline, beat.activeStep);
      if (beat.activeStep !== lastStep) {
        lastStep = beat.activeStep;
        setActiveStep(beat.activeStep);
      }
    };
    const trigger = ScrollTrigger.create({
      trigger: track,
      start: 'top top+=64',
      end: 'bottom bottom',
      invalidateOnRefresh: true,
      onUpdate: (self) => apply(self.progress),
      onRefresh: (self) => apply(self.progress),
    });
    apply(trigger.progress);
    return () => trigger.kill();
  }, []);

  return (
    <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
      <div ref={trackRef} className="relative h-[200vh]">
        <div className="sticky top-16 flex h-[calc(100svh-4rem)] items-center">
          <div className="w-full">
            <StoryHeading />
            <div className="mt-7 grid grid-cols-[0.84fr_1.16fr] items-center gap-10">
              <div>
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="font-pixel text-[10px] uppercase tracking-[0.16em] text-[#D7D7D7]/50">
                    Step <span className="text-[#F28316]">{String(activeStep + 1).padStart(2, '0')}</span> / 03
                  </div>
                  <div className="flex items-center gap-1.5">
                    {STORY_STEPS.map((item, index) => (
                      <span
                        key={item.step}
                        className={cn(
                          'h-1 rounded-full transition-all duration-500',
                          index === activeStep ? 'w-7 bg-[#E15F03]' : index < activeStep ? 'w-3 bg-[#E15F03]/50' : 'w-3 bg-[#D7D7D7]/15',
                        )}
                      />
                    ))}
                  </div>
                </div>
                <ol className="space-y-3">
                  {STORY_STEPS.map((item, index) => {
                    const active = index === activeStep;
                    return (
                      <li
                        key={item.step}
                        aria-current={active ? 'step' : undefined}
                        className={cn(
                          'relative overflow-hidden rounded-2xl border p-4 transition-all duration-500 lg:p-5',
                          active
                            ? 'translate-x-1 border-[#E15F03]/60 bg-[#26211F]/85 opacity-100 shadow-[0_16px_40px_rgba(0,0,0,0.3)]'
                            : 'border-[#D7D7D7]/10 bg-transparent opacity-45',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute bottom-4 left-0 top-4 w-[3px] rounded-full bg-[#E15F03] transition-opacity duration-500',
                            active ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                        <div className="flex items-start gap-3.5">
                          <span
                            className={cn(
                              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors duration-500',
                              active ? 'border-[#E15F03]/50 bg-[#E15F03]/15 text-[#F28316]' : 'border-[#D7D7D7]/12 bg-[#26211F]/50 text-[#D7D7D7]/45',
                            )}
                          >
                            <item.icon size={18} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className={cn('font-pixel text-[13px] uppercase tracking-wide transition-colors duration-500', active ? 'text-[#D7D7D7]' : 'text-[#D7D7D7]/60')}>{item.title}</h3>
                              <span className={cn('font-pixel text-[10px] transition-colors duration-500', active ? 'text-[#F28316]' : 'text-[#D7D7D7]/25')}>{item.step}</span>
                            </div>
                            <p className={cn('mt-2 text-sm leading-relaxed transition-colors duration-500', active ? 'text-[#D7D7D7]/75' : 'text-[#D7D7D7]/45')}>{item.text}</p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
              <div className="mx-auto w-full max-w-[640px]">
                <AuctionScene ref={sceneRef} bids={bids} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function MobileStory() {
  const trackRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<AuctionSceneHandle>(null);
  const [activeStep, setActiveStep] = useState(0);
  const bids = useStoryBids();

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let lastStep = 0;
    const apply = (progress: number) => {
      const beat = getStoryBeat(clamp01(progress));
      sceneRef.current?.update(beat.timeline, beat.activeStep);
      if (beat.activeStep !== lastStep) {
        lastStep = beat.activeStep;
        setActiveStep(beat.activeStep);
      }
    };
    const trigger = ScrollTrigger.create({
      trigger: track,
      start: 'top top+=64',
      end: 'bottom bottom',
      invalidateOnRefresh: true,
      onUpdate: (self) => apply(self.progress),
      onRefresh: (self) => apply(self.progress),
    });
    apply(trigger.progress);
    return () => trigger.kill();
  }, []);

  const current = STORY_STEPS[activeStep];

  return (
    <section className="mx-auto max-w-7xl px-4 pt-20 lg:hidden">
      <div ref={trackRef} className="relative h-[260svh]">
        <div className="sticky top-16 flex h-[calc(100svh-4rem)] flex-col justify-center overflow-hidden pb-2">
          <StoryHeading />

          <div className="mt-4 flex items-center justify-between">
            <div className="font-pixel text-[11px] uppercase tracking-[0.16em] text-[#D7D7D7]/50">
              Step <span className="text-[#F28316]">{String(activeStep + 1).padStart(2, '0')}</span> / 03
            </div>
            <div className="flex items-center gap-1.5">
              {STORY_STEPS.map((item, index) => (
                <span
                  key={item.step}
                  className={cn(
                    'h-1 rounded-full transition-all duration-500',
                    index === activeStep ? 'w-7 bg-[#E15F03]' : index < activeStep ? 'w-3 bg-[#E15F03]/50' : 'w-3 bg-[#D7D7D7]/15',
                  )}
                />
              ))}
            </div>
          </div>

          <div className="mx-auto mt-4 w-full max-w-[520px]">
            <AuctionScene ref={sceneRef} bids={bids} />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-1.5" role="list" aria-label="Auction steps">
            {STORY_STEPS.map((item, index) => {
              const active = index === activeStep;
              return (
                <div
                  key={item.step}
                  role="listitem"
                  aria-current={active ? 'step' : undefined}
                  className={cn(
                    'rounded-xl border px-2 py-1.5 text-center font-pixel text-[10px] uppercase leading-tight tracking-wide transition-all duration-500',
                    active
                      ? 'border-[#E15F03]/60 bg-[#26211F]/85 text-[#D7D7D7]'
                      : 'border-[#D7D7D7]/10 bg-transparent text-[#D7D7D7]/45',
                  )}
                >
                  {item.title}
                </div>
              );
            })}
          </div>

          <div className="mt-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/70 p-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E15F03]/50 bg-[#E15F03]/15 text-[#F28316]">
                <current.icon size={14} />
              </span>
              <h3 className="font-pixel text-[12px] uppercase tracking-wide text-[#D7D7D7]">{current.title}</h3>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#D7D7D7]/70">{current.text}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function StackedStoryStep({ item, index, staticFinal, bids }: { item: (typeof STORY_STEPS)[number]; index: number; staticFinal: boolean; bids: StoryBid[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<AuctionSceneHandle>(null);

  useLayoutEffect(() => {
    if (staticFinal) {
      sceneRef.current?.update(index + 1, index);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const apply = (progress: number) => sceneRef.current?.update(index + clamp01(progress), index);
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: () => {
        const rect = el.getBoundingClientRect();
        return window.scrollY + rect.top - (window.innerHeight || document.documentElement.clientHeight);
      },
      end: () => {
        const rect = el.getBoundingClientRect();
        const vh = window.innerHeight || document.documentElement.clientHeight;
        const usable = Math.max(1, vh - 64);
        const target = Math.min(rect.height, usable);
        return window.scrollY + rect.top - (vh - target);
      },
      invalidateOnRefresh: true,
      onUpdate: (self) => apply(self.progress),
      onRefresh: (self) => apply(self.progress),
    });
    apply(trigger.progress);
    return () => trigger.kill();
  }, [index, staticFinal, bids]);

  return (
    <div ref={ref} className="glass-soft overflow-hidden rounded-3xl p-5 sm:p-6">
      <div className="flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D7D7D7]/15 bg-[#26211F]/60 text-[#F28316]">
          <item.icon size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-pixel text-[13px] uppercase tracking-wide text-[#D7D7D7]">{item.title}</h3>
            <span className="font-pixel text-[10px] text-[#D7D7D7]/35">{item.step}</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#D7D7D7]/65">{item.text}</p>
        </div>
      </div>
      <div className="mx-auto mt-5 w-full max-w-[560px]">
        <AuctionScene ref={sceneRef} bids={bids} />
      </div>
    </div>
  );
}

function StackedStory({ staticFinal }: { staticFinal: boolean }) {
  const bids = useStoryBids();
  return (
    <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
      <StoryHeading />
      <div className="mt-8 space-y-5">
        {STORY_STEPS.map((item, index) => (
          <StackedStoryStep key={item.step} item={item} index={index} staticFinal={staticFinal} bids={bids} />
        ))}
      </div>
    </section>
  );
}

function HeroCopySkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="h-8 w-72 max-w-full rounded-full bg-[#26211F]/80" />
      <div className="mt-5 h-5 w-52 max-w-[60%] rounded bg-[#26211F]/70" />
      <div className="mt-3 space-y-3">
        <div className="h-10 w-[92%] rounded-lg bg-[#26211F]/80 sm:h-14" />
        <div className="h-10 w-[80%] rounded-lg bg-[#26211F]/80 sm:h-14" />
        <div className="h-10 w-[68%] rounded-lg bg-[#26211F]/80 sm:h-14" />
      </div>
      <div className="mt-6 space-y-2.5">
        <div className="h-4 w-full max-w-xl rounded bg-[#26211F]/65" />
        <div className="h-4 w-[84%] max-w-lg rounded bg-[#26211F]/65" />
      </div>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <div className="h-12 w-full max-w-[232px] rounded-2xl bg-[#26211F]/80" />
        <div className="h-12 w-full max-w-[142px] rounded-2xl bg-[#26211F]/60" />
      </div>
      <div className="mt-9 grid max-w-lg grid-cols-3 gap-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-[74px] rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/55" />
        ))}
      </div>
    </div>
  );
}

function normalizeRegistrationUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  try {
    const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) ? value : `https://${value}`;
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.toString();
  } catch {
    return '';
  }
}

function FloatingRegisterPrompt({ hidden, onJump }: { hidden: boolean; onJump: () => void }) {
  const reduced = useReducedMotion();
  const visible = !hidden;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      aria-hidden={!visible}
      className={cn(
        'pointer-events-none fixed bottom-6 left-1/2 z-[9999] -translate-x-1/2 transition-all duration-300',
        visible ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0',
      )}
    >
      <div className={cn('relative inline-flex items-center justify-center rounded-full', !reduced && 'register-pill-float')}>
        {!reduced && visible && (
          <span
            aria-hidden="true"
            className="register-pill-halo pointer-events-none absolute inset-0 rounded-full"
          />
        )}
        <button
          type="button"
          data-cursor-on-brand="true"
          onClick={onJump}
          tabIndex={visible ? 0 : -1}
          className={cn(
            'register-cta-shimmer relative inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#F28316] bg-[#E15F03] px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#14110F] shadow-[0_18px_50px_rgba(225,95,3,0.45)] transition-colors duration-300 hover:bg-[#F28316] sm:text-xs',
            visible ? 'pointer-events-auto' : 'pointer-events-none',
          )}
        >
          <span>Register Now</span>
          <ArrowDown size={14} className="arrow-bounce-soft" aria-hidden="true" />
        </button>
      </div>
    </div>,
    document.body,
  );
}

export default function LandingPage() {
  const { state, loading } = useAuction();
  const heroReady = Boolean(state) || !loading;
  const auction = state?.auction;
  const teams = state?.teams || [];
  const pool = state?.pool || [];
  const reducedMotion = useReducedMotion();
  const isDesktop = useMediaQuery('(min-width: 1024px) and (min-height: 700px)');
  const registerButtonRef = useRef<HTMLAnchorElement | null>(null);
  const pulseTimers = useRef<number[]>([]);
  const [registerButtonVisible, setRegisterButtonVisible] = useState(false);
  const [registerPulse, setRegisterPulse] = useState(false);
  const registrationHref = normalizeRegistrationUrl(auction?.registration_url || '');

  useEffect(() => {
    const el = registerButtonRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setRegisterButtonVisible(entry.isIntersecting), { threshold: 0.1 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => {
    pulseTimers.current.forEach((id) => window.clearTimeout(id));
  }, []);

  const jumpToRegister = () => {
    const btn = registerButtonRef.current;
    if (!btn) return;
    scrollToElement(btn, { block: 'center' });
    pulseTimers.current.forEach((id) => window.clearTimeout(id));
    setRegisterPulse(false);
    const startDelay = reducedMotion ? 0 : 300;
    pulseTimers.current = [
      window.setTimeout(() => setRegisterPulse(true), startDelay),
      window.setTimeout(() => setRegisterPulse(false), startDelay + 900),
    ];
  };

  const sold = pool.filter((p) => p.pool_status === 'sold');
  const activeTeams = teams.filter((t) => t.is_active);
  const viewer = state?.viewer;
  const canSeeTeams = canViewPublicAuction(viewer, auction);
  const venueShort = auction?.venue?.trim().split(',')[0]?.trim() || 'KRC';
  const minSquad = auction?.min_squad_size ?? 5;
  const maxSquad = auction?.max_squad_size ?? 8;
  const topSignings = [...sold].sort((a, b) => (b.sale_price || 0) - (a.sale_price || 0)).slice(0, 5);

  return (
    <div className="page-enter">
      <ScrollProgressBar />
      {/* HERO */}
      <section className="relative isolate overflow-hidden">
        <AmbientBackdrop variant="hero" />
        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:px-8 lg:pt-20">
          <HeroStagger className="order-2 max-w-3xl lg:order-1">
            {!heroReady ? (
              <HeroCopySkeleton />
            ) : (
              <>
            <HeroItem>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D7D7D7]/15 bg-[#26211F]/55 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#D7D7D7]/80">
                <Trophy size={12} className="text-[#F28316]" />
                <span>{auction?.season || '2026'} {auction?.subtitle || 'GITAM Vizag · Hosted by Esports Club VSP'}</span>
                <span className="text-[#D7D7D7]/35">/</span>
                <span>{auction?.venue?.trim() || 'KRC, GITAM Vizag'}</span>
              </div>
            </HeroItem>
            {auction?.name && (
              <HeroItem>
                <div className="mt-5 font-pixel text-sm uppercase tracking-[0.14em] text-[#F28316] sm:text-base">
                  {auction.name}
                </div>
              </HeroItem>
            )}
            <HeroItem>
              <h1 className="mt-3 font-pixel text-[2.35rem] uppercase leading-[1.08] tracking-tight text-[#D7D7D7] sm:text-6xl lg:text-[4.2rem]">
                <motion.span
                  className="block"
                  initial={reducedMotion ? false : { opacity: 0, x: -16, clipPath: 'inset(0 100% 0 0)' }}
                  animate={{ opacity: 1, x: 0, clipPath: 'inset(0 0% 0 0)' }}
                  transition={{ duration: 0.42, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                >
                  {auction?.hero_line_one || 'Sixty GITAM players.'}
                </motion.span>
                <motion.span
                  className="block text-[#D7D7D7]/50"
                  initial={reducedMotion ? false : { opacity: 0, x: -16, clipPath: 'inset(0 100% 0 0)' }}
                  animate={{ opacity: 1, x: 0, clipPath: 'inset(0 0% 0 0)' }}
                  transition={{ duration: 0.42, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
                >
                  {auction?.hero_line_two || 'Eight campus teams.'}
                </motion.span>
                <motion.span
                  className="relative inline-block text-[#E15F03]"
                  initial={reducedMotion ? false : { opacity: 0, x: -16, clipPath: 'inset(0 100% 0 0)' }}
                  animate={{ opacity: 1, x: 0, clipPath: 'inset(0 0% 0 0)' }}
                  transition={{ duration: 0.46, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
                >
                  {auction?.hero_line_three || 'Who gets who?'}
                  <motion.span
                    className="absolute -bottom-1 left-0 h-[3px] w-full origin-left bg-gradient-to-r from-[#E15F03] via-[#F28316] to-transparent"
                    initial={reducedMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.55, delay: 0.52, ease: [0.16, 1, 0.3, 1] }}
                  />
                </motion.span>
              </h1>
            </HeroItem>
            <HeroItem>
              <p className="mt-6 max-w-xl whitespace-pre-line text-sm leading-relaxed text-[#D7D7D7]/65 sm:text-base">
                {auction?.description || 'Sixty GITAM Vizag VALORANT players are up for grabs. Eight campus teams want them. Hosted by Esports Club VSP at KRC.'}
              </p>
            </HeroItem>
            <HeroItem>
              <HeroAuctionCountdown
                status={auction?.status}
                scheduledStartAt={auction?.scheduled_start_at}
                activeLot={state?.activeLot}
                bidTimerSeconds={auction?.bid_timer_seconds}
                canSeeTeams={canSeeTeams}
              />
              {(registrationHref || import.meta.env.DEV) && auction?.status !== 'live' && auction?.status !== 'completed' && (
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={jumpToRegister}
                    className="btn-primary register-cta-shimmer !min-h-12 !px-6 text-xs uppercase tracking-[0.1em]"
                  >
                    <span>Register Now</span>
                    <ArrowDown size={15} className="arrow-bounce-soft" aria-hidden="true" />
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D7D7D7]/55">
                    <Mail size={13} className="text-[#F28316]" /> Use your GITAM mail
                  </span>
                </div>
              )}
            </HeroItem>
              </>
            )}
          </HeroStagger>
          <ClubLogoShowcase />
        </div>
      </section>

      {/* STAT STRIP */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/55 lg:grid-cols-4">
          {[
            { icon: Mail, label: 'Eligibility', text: 'GITAM', sub: 'Student mail only' },
            { icon: Users, label: 'Squad format', text: `${minSquad}–${maxSquad}`, sub: 'Players per team' },
            { icon: MapPin, label: 'Venue', text: venueShort, sub: 'Live auction desk' },
            { icon: ShieldCheck, label: 'Transparency', num: 100, suffix: '%', sub: 'Every bid logged' },
          ].map((item, idx) => (
            <motion.div
              key={item.label}
              initial={reducedMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#14110F] px-4 py-5 sm:px-6"
            >
              <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50"><item.icon size={13} className="text-[#F28316]" /> {item.label}</div>
              <div className="mt-2.5 font-pixel text-xl uppercase text-[#D7D7D7] sm:text-2xl">
                {'num' in item && item.num != null ? (
                  <CountUp value={item.num} suffix={item.suffix} startOnView />
                ) : (
                  item.text
                )}
              </div>
              <div className="mt-1 text-[11px] text-[#D7D7D7]/50">{item.sub}</div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      {reducedMotion ? (
        <StackedStory staticFinal />
      ) : isDesktop ? (
        <DesktopStory />
      ) : (
        <MobileStory />
      )}

      {/* TEAMS + SIGNINGS */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 pt-20 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-8">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="glass-soft relative overflow-hidden rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">Franchises</div>
              <h2 className="mt-2 font-pixel text-lg uppercase text-[#D7D7D7] sm:text-xl">Who can still spend?</h2>
            </div>
            {canSeeTeams && (
              <Link to="/teams" className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#D7D7D7]/80 hover:text-[#D7D7D7]">All teams <ChevronRight size={14} /></Link>
            )}
          </div>
          {!canSeeTeams ? (
            <div className="relative mt-5">
              <div aria-hidden="true" className="pointer-events-none select-none space-y-2.5 blur-[6px] opacity-45">
                {[1, 2, 3, 4].map((slot) => (
                  <div key={slot} className="flex items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-3">
                    <div className="h-11 w-11 shrink-0 rounded-xl border border-[#D7D7D7]/15 bg-[#26211F]" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-3.5 w-32 rounded bg-[#D7D7D7]/20" />
                        <div className="h-3 w-16 rounded bg-[#D7D7D7]/15" />
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#26211F]/80" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl border border-[#D7D7D7]/15 bg-[#14110F]/75 px-4 text-center backdrop-blur-[2px]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F28316]/40 bg-[#E15F03]/15 text-[#F28316]">
                  <Lock size={17} />
                </div>
                <div className="mt-3 font-pixel text-xs uppercase tracking-[0.16em] text-[#D7D7D7]">
                  REVEALED AT AUCTION START
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-2.5">
              {[...activeTeams].sort((a, b) => b.budget_remaining - a.budget_remaining).slice(0, 5).map((team) => {
                const spent = team.budget_total - team.budget_remaining;
                const squadCount = sold.filter((p) => p.team_id === team.id).length;
                return (
                  <Link to="/teams" key={team.id} data-cursor="blade" data-cursor-magnet className="flex items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-3 transition-colors hover:border-[#D7D7D7]/20 hover:bg-[#E15F03]/[0.035]">
                    <TeamLogo team={team} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-[#D7D7D7]">{team.name}</span>
                        <span className="shrink-0 font-pixel text-[11px] text-[#D7D7D7]">{formatMoney(team.budget_remaining, auction)} <span className="font-sans text-[10px] font-medium text-[#D7D7D7]/50">left</span></span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#26211F]/80">
                        <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (spent / Math.max(1, team.budget_total)) * 100)}%`, backgroundColor: team.primary_color }} />
                      </div>
                      <div className="mt-1.5 flex justify-between text-[10px] text-[#D7D7D7]/50"><span>{squadCount} signed</span><span>{formatMoney(spent, auction)} spent</span></div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </motion.div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="glass-soft relative overflow-hidden rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">Big money</div>
              <h2 className="mt-2 font-pixel text-lg uppercase text-[#D7D7D7] sm:text-xl">Priciest signings</h2>
            </div>
            {canSeeTeams && (
              <Link to="/results" className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#D7D7D7]/80 hover:text-[#D7D7D7]">Results <ChevronRight size={14} /></Link>
            )}
          </div>
          {!canSeeTeams ? (
            <div className="relative mt-5">
              <div aria-hidden="true" className="pointer-events-none select-none space-y-2.5 blur-[6px] opacity-45">
                {[1, 2, 3, 4].map((slot) => (
                  <div key={slot} className="flex items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-3">
                    <div className="h-10 w-10 shrink-0 rounded-2xl border border-[#D7D7D7]/15 bg-[#26211F]" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-3.5 w-28 rounded bg-[#D7D7D7]/20" />
                      <div className="h-2.5 w-20 rounded bg-[#D7D7D7]/12" />
                    </div>
                    <div className="h-3.5 w-14 rounded bg-[#D7D7D7]/15" />
                  </div>
                ))}
              </div>
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl border border-[#D7D7D7]/15 bg-[#14110F]/75 px-4 text-center backdrop-blur-[2px]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F28316]/40 bg-[#E15F03]/15 text-[#F28316]">
                  <Lock size={17} />
                </div>
                <div className="mt-3 font-pixel text-xs uppercase tracking-[0.16em] text-[#D7D7D7]">
                  REVEALED AT AUCTION START
                </div>
              </div>
            </div>
          ) : topSignings.length ? (
            <div className="mt-5 space-y-2.5">
              {topSignings.map((entry, idx) => {
                const team = teams.find((t) => t.id === entry.team_id);
                return (
                  <Link
                    to={`/players?player=${encodeURIComponent(entry.player_id)}`}
                    key={entry.id}
                    data-cursor="blade"
                    className="flex items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-3 transition-colors hover:border-[#F28316]/35 hover:bg-[#26211F]/65"
                  >
                    <span className="w-5 text-center font-pixel text-[11px] text-[#D7D7D7]/50">{String(idx + 1).padStart(2, '0')}</span>
                    <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="sm" role={entry.player.role} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-[#D7D7D7]">{entry.player.ign}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#D7D7D7]/50">
                        <TeamLogo team={team} size="xs" /> <span className="truncate">{team?.name || 'Free agent'}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-pixel text-xs text-[#D7D7D7]">{formatMoney(entry.sale_price, auction)}</div>
                      <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#D7D7D7]/50">{ROLE_LABELS[entry.player.role]}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-[#D7D7D7]/15 px-5 py-10 text-center text-sm text-[#D7D7D7]/50">Nobody's signed yet.</div>
          )}
        </motion.div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-20 sm:px-6 lg:px-8">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 22, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-[2rem] border border-[#D7D7D7]/15 bg-[#26211F] px-6 py-10 sm:px-10 sm:py-12"
        >
          <AmbientBackdrop variant="cta" />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <div className="font-pixel text-[10px] uppercase tracking-[0.2em] text-[#F28316]">Don't blink</div>
              <h2 className="mt-3 font-pixel text-2xl uppercase leading-snug text-[#D7D7D7] sm:text-3xl">Watch it happen, bid by bid.</h2>
              <p className="mt-3 text-sm leading-relaxed text-[#D7D7D7]/65">Players register through the official form. Everyone can watch live, and team leaders sign in to bid.</p>
            </div>
            <div className="w-full md:max-w-[380px]">
              <div className="rounded-2xl border border-[#F28316]/50 bg-[#E15F03]/[0.08] p-4 shadow-[0_0_32px_rgba(225,95,3,0.12)]">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F28316]/35 bg-[#E15F03]/15 text-[#F28316]">
                    <Mail size={18} />
                  </span>
                  <div>
                    <div className="font-pixel text-[11px] tracking-wide text-[#F28316]">Use your GITAM mail</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#D7D7D7]/70">
                      Fill the registration form with your GITAM student email ID. Personal emails like Gmail won't be accepted.
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#F28316] sm:col-span-2">
                  <ArrowDown size={12} className="arrow-bounce-soft" aria-hidden="true" />
                  <span>Tap below to register</span>
                  <ArrowDown size={12} className="arrow-bounce-soft" aria-hidden="true" />
                </div>
                <a
                  ref={registerButtonRef}
                  href={registrationHref || '#'}
                  target={registrationHref ? '_blank' : undefined}
                  rel={registrationHref ? 'noopener noreferrer' : undefined}
                  title={registrationHref ? undefined : 'Set the registration link in Admin Settings'}
                  onClick={(e) => {
                    if (!registrationHref) e.preventDefault();
                  }}
                  className={cn(
                    'btn-primary register-cta-shimmer !min-h-12 w-full !px-6 uppercase tracking-[0.08em] sm:col-span-2',
                    registerPulse && 'register-pulse',
                  )}
                >
                  REGISTER NOW <ArrowRight size={16} />
                </a>
                {canSeeTeams && (
                  <Link to="/live" className="btn-ghost !min-h-12 w-full !px-6 active:scale-[0.97]">Watch live</Link>
                )}
                <Link to="/login" className={cn('btn-ghost !min-h-12 w-full !px-6 active:scale-[0.97]', !canSeeTeams && 'sm:col-span-2')}>Leader login</Link>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {(registrationHref || import.meta.env.DEV) && (
        <FloatingRegisterPrompt hidden={registerButtonVisible} onJump={jumpToRegister} />
      )}
    </div>
  );
}
