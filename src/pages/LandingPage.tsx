import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Clock, Gavel, Mail, ShieldCheck, Timer, Trophy, Users, Wallet, Radio, ChevronRight } from 'lucide-react';
import { useAuction } from '../contexts/AuctionContext';
import { PlayerAvatar, TeamLogo } from '../components/Brand';
import { CountUp, HeroItem, HeroStagger } from '../components/MotionPrimitives';
import { ROLE_LABELS } from '../types';
import { cn, formatMoney, formatNumber } from '../lib/format';

function ClubLogoShowcase() {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (isCoarse) return;
    const el = cardRef.current;
    if (!el) return;

    let rect: DOMRect | null = null;
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

    const onEnter = () => {
      rect = el.getBoundingClientRect();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!rect) rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = clamp((e.clientX - rect.left) / rect.width - 0.5, -0.5, 0.5);
      const ny = clamp((e.clientY - rect.top) / rect.height - 0.5, -0.5, 0.5);
      const rx = (-ny * 16).toFixed(2); // max ±8 deg
      const ry = (nx * 16).toFixed(2);  // max ±8 deg
      const tx = (nx * 20).toFixed(2);  // max ±10 px
      const ty = (ny * 20).toFixed(2);  // max ±10 px
      el.style.transform = `perspective(900px) translate3d(${tx}px, ${ty}px, 0) rotateX(${rx}deg) rotateY(${ry}deg)`;
    };

    const onLeave = () => {
      rect = null;
      el.style.transform = 'perspective(900px) translate3d(0px, 0px, 0) rotateX(0deg) rotateY(0deg)';
    };

    el.addEventListener('pointerenter', onEnter, { passive: true });
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [reduced]);

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="order-1 flex flex-col items-center lg:order-2"
    >
      <div
        ref={cardRef}
        className="relative flex w-full max-w-[230px] items-center justify-center transition-transform duration-200 ease-out will-change-transform sm:max-w-[280px] lg:max-w-[440px] xl:max-w-[480px]"
      >
        <div className="pointer-events-none absolute inset-4 -z-10 rounded-full bg-[#E15F03]/20 blur-3xl" />
        <img
          src="/esports-club-logo.png"
          alt="Esports Club, GITAM VSP"
          width={1000}
          height={619}
          className="h-auto w-full select-none object-contain"
          draggable={false}
        />
      </div>
      <p className="mt-3 text-center text-[11px] font-bold uppercase tracking-[0.18em] text-[#D7D7D7]/60">
        Presented by Esports Club, GITAM VSP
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
}: {
  status?: string;
  scheduledStartAt?: string | null;
}) {
  const [remaining, setRemaining] = useState(() => computeAuctionCountdown(scheduledStartAt));

  useEffect(() => {
    setRemaining(computeAuctionCountdown(scheduledStartAt));
    if (!scheduledStartAt || status === 'live' || status === 'completed' || status === 'cancelled') return;
    const id = window.setInterval(() => {
      setRemaining(computeAuctionCountdown(scheduledStartAt));
    }, 1000);
    return () => window.clearInterval(id);
  }, [scheduledStartAt, status]);

  if (status === 'live') {
    return (
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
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
    );
  }

  const showTimer = Boolean(remaining && status !== 'completed' && status !== 'cancelled');
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="mt-8 space-y-5">
      {showTimer && remaining && (
        <div className="inline-block w-full max-w-lg rounded-2xl border border-[#F28316]/30 bg-[#26211F]/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#F28316]">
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

          {remaining.diff > 0 ? (
            <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
              {[
                { label: 'Days', value: pad(remaining.days) },
                { label: 'Hours', value: pad(remaining.hours) },
                { label: 'Mins', value: pad(remaining.minutes) },
                { label: 'Secs', value: pad(remaining.seconds) },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className="rounded-xl border border-[#D7D7D7]/10 bg-[#14110F]/80 px-2 py-2.5 text-center sm:py-3"
                >
                  <div className="font-pixel text-2xl leading-none tabular-nums text-[#D7D7D7] sm:text-4xl">
                    {unit.value}
                  </div>
                  <div className="mt-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/50">
                    {unit.label}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-3 font-pixel text-lg uppercase tracking-wider text-[#F28316] sm:text-xl">
              Starting any moment…
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link to="/live" className="btn-primary !min-h-12 !px-6 !text-xs">
          <Radio size={16} /> Watch the auction
        </Link>
        <Link to="/teams" className="btn-ghost !min-h-12 !px-6 !text-xs">
          See the teams <ArrowRight size={15} />
        </Link>
      </div>
    </div>
  );
}

const STORY_STEPS = [
  { icon: Timer, step: '01', title: 'A player steps up', text: "Each player starts at a base price. Someone bids, and it's on. Want them? Go higher by at least the next increment." },
  { icon: Gavel, step: '02', title: 'Captains fight it out', text: 'Team leaders bid from their own screens. Every bid adds time, so a last-second click won\'t steal anyone.' },
  { icon: Trophy, step: '03', title: 'Sold', text: 'Clock hits zero, top bid wins. The money comes out of the budget and the player is on the team.' },
];

const SAMPLE_PLAYER = { name: 'Akshith', ign: 'AKSHITH', college: 'GITAM', rank: 'Silver', role: 'Duelist', basePrice: 50 };
const SAMPLE_BIDS = [
  { team: 'Ascent Five', short: 'ASC', color: '#D7D7D7', textColor: '#14110F', amount: 60 },
  { team: 'Nova Core', short: 'NVA', color: '#F28316', textColor: '#14110F', amount: 70 },
  { team: 'Ascent Five', short: 'ASC', color: '#D7D7D7', textColor: '#14110F', amount: 80 },
  { team: 'Team Inferno', short: 'INF', color: '#E15F03', textColor: '#14110F', amount: 90 },
];
const WINNING_BID = SAMPLE_BIDS[SAMPLE_BIDS.length - 1];
const STORY_BID_THRESHOLDS = [0.14, 0.34, 0.54, 0.74];
const STORY_START_TIMER = 8;
const STORY_BID_EXTENSION = 3;
const STORY_STEP_DURATIONS = [1000, 1900, 2300];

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

function buildStoryFrame(t: number) {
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

  const bids = SAMPLE_BIDS.map((bid, index) => {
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
  bids.forEach((bid, index) => { bid.active = index === leaderIndex; });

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
    bids,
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

function AuctionScene({ t, focus }: { t: number; focus: number }) {
  const frame = buildStoryFrame(t);
  const focusStep = Math.max(0, Math.min(2, focus));
  const cardSlideScale = frame.cardScale * (1 - 0.5 * frame.slide);
  const timerSeconds = Math.max(0, Math.ceil(frame.timer - 0.0001));
  const amountLabel = t >= 2.28 ? 'Winning bid' : frame.leaderIndex >= 0 ? 'Current bid' : 'Base price';

  return (
    <div className="relative aspect-[4/3] w-full select-none overflow-hidden rounded-3xl border border-[#D7D7D7]/10 bg-[#14110F] shadow-[0_30px_80px_-36px_rgba(20,17,15,0.95)]">
      <div className="hero-grid pointer-events-none absolute inset-0 opacity-70" />
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#E15F03]/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[-30%] right-[10%] h-64 w-64 rounded-full bg-[#F28316]/8 blur-3xl" />

      <div
        className="pointer-events-none absolute left-[24%] top-[-8%] h-[100%] w-[64%]"
        style={{
          opacity: frame.spotlight * 0.9,
          transform: `translateX(-50%) scale(${0.84 + 0.16 * frame.rise})`,
          backgroundImage: 'radial-gradient(ellipse at 50% 34%, rgba(242,131,22,0.34), rgba(242,131,22,0.08) 42%, transparent 70%)',
        }}
      />

      <div className="absolute inset-x-[4%] top-[4%] z-30 flex items-start justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D7D7D7]/12 bg-[#14110F]/85 px-2.5 py-1 text-[8px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/70 sm:text-[9px]">
          <span className="live-dot !h-1.5 !w-1.5" />
          Lot 08
        </div>
        <div
          className="rounded-xl border border-[#D7D7D7]/12 bg-[#26211F]/85 px-2.5 py-1.5"
          style={{ transform: `scale(${1 + frame.timerPop})`, transformOrigin: 'right top' }}
        >
          <div className="flex items-center justify-end gap-1.5">
            <Timer size={11} className="text-[#D7D7D7]/50" />
            <div className={cn('font-pixel text-base leading-none tabular-nums sm:text-2xl lg:text-3xl', timerSeconds <= 5 ? 'text-[#F28316]' : 'text-[#D7D7D7]')}>
              {formatStoryClock(timerSeconds)}
            </div>
          </div>
        </div>
      </div>

      <div
        className="absolute left-[4%] top-[65%] z-10 h-[30%] w-[40%] rounded-xl border border-dashed border-[#D7D7D7]/15 bg-[#26211F]/35 transition-opacity duration-500"
        style={{ opacity: focusStep === 2 ? 1 : 0.32 }}
        aria-hidden="true"
      >
        <div className="absolute inset-0 rounded-xl bg-[#E15F03]/10" style={{ opacity: frame.slotGlow }} />
        <div className="absolute inset-0 rounded-xl border-2 border-[#F28316]" style={{ opacity: frame.slotGlow * 0.9 }} />
        <div
          className="absolute inset-0 flex items-center justify-between px-[8%] transition-opacity duration-500"
          style={{ opacity: focusStep === 2 ? 1 : 0 }}
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#D7D7D7]/20 font-pixel text-[7px] sm:h-9 sm:w-9 sm:text-[9px]"
            style={{ backgroundColor: WINNING_BID.color, color: WINNING_BID.textColor }}
          >
            {WINNING_BID.short}
          </span>
          <span className="font-pixel text-[8px] text-[#F28316] sm:text-[10px]">PTS {WINNING_BID.amount}</span>
        </div>
      </div>

      <div
        className="absolute left-[8%] top-[12%] z-20 w-[32%] transition-opacity duration-500"
        style={{
          opacity: frame.cardOpacity * (focusStep === 1 ? 0.72 : 1),
          transform: `translate3d(${frame.shakeX}px, ${frame.cardRiseY + frame.shakeY}px, 0)`,
        }}
      >
        <div
          className="relative aspect-[3/4] w-full origin-center"
          style={{ transform: `translateY(${frame.slide * 68}%) scale(${cardSlideScale})` }}
        >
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
              className="relative rounded-lg border border-[#F28316]/35 bg-[#E15F03]/10 px-[6%] py-[5%] text-center"
              style={{ opacity: frame.basePrice, transform: `translateY(${(1 - frame.basePrice) * 8}px)` }}
            >
              <div className="text-[5px] font-extrabold uppercase tracking-[0.18em] text-[#D7D7D7]/55 sm:text-[7px] lg:text-[8px]">Base price</div>
              <div className="mt-0.5 font-pixel text-[10px] text-[#F28316] sm:text-sm lg:text-base">PTS {SAMPLE_PLAYER.basePrice}</div>
            </div>
          </div>
          <div
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
            style={{ opacity: frame.stampOpacity, transform: `scale(${frame.stampScale}) rotate(${frame.stampRotate}deg)` }}
          >
            <span className="stamp-border rounded-md px-2.5 py-1 font-pixel text-lg uppercase tracking-wider sm:px-3 sm:text-2xl lg:text-3xl">SOLD</span>
          </div>
        </div>
      </div>

      <div
        className="absolute right-[4%] top-[18%] z-20 flex w-[45%] flex-col gap-[3%] transition-opacity duration-500"
        style={{ opacity: focusStep === 2 ? 0.68 : 1 }}
      >
        <div className="rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/80 px-[6%] py-[4.5%]">
          <div className="text-[8px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/55 sm:text-[9px] lg:text-[10px]">{amountLabel}</div>
          <div className="mt-1 font-pixel text-lg leading-none tabular-nums text-[#D7D7D7] sm:text-2xl lg:text-3xl">
            PTS {formatNumber(Math.round(frame.amount))}
          </div>
          <div className="mt-1.5 text-[7px] font-semibold text-[#D7D7D7]/45 sm:text-[8px]">
            Every bid adds +{STORY_BID_EXTENSION}s
          </div>
        </div>
        <div className="flex flex-col gap-[5%]">
          {SAMPLE_BIDS.map((bid, index) => {
            const chip = frame.bids[index];
            return (
              <div
                key={`${bid.short}-${index}`}
                className={cn(
                  'flex items-center gap-2 rounded-xl border bg-[#14110F]/85 px-[5%] py-[4%]',
                  chip.active ? 'border-[#E15F03]/65 bg-[#E15F03]/10' : 'border-[#D7D7D7]/10',
                )}
                style={{
                  opacity: chip.opacity,
                  transform: `translate3d(0, ${chip.y}px, 0) scale(${chip.scale})`,
                  transformOrigin: 'left center',
                }}
              >
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#D7D7D7]/15 font-pixel text-[6px] sm:h-6 sm:w-6 sm:text-[7px] lg:h-8 lg:w-8 lg:text-[9px]"
                  style={{ backgroundColor: bid.color, color: bid.textColor }}
                >
                  {bid.short}
                </span>
                <div className="min-w-0 flex-1 truncate text-[9px] font-bold text-[#D7D7D7] sm:text-[11px] lg:text-xs">{bid.team}</div>
                <span className={cn('shrink-0 font-pixel text-[8px] sm:text-[10px] lg:text-xs', chip.active ? 'text-[#F28316]' : 'text-[#D7D7D7]')}>
                  PTS {bid.amount}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-0 z-40"
        style={{
          opacity: frame.flash,
          backgroundImage: 'radial-gradient(circle at 24% 55%, rgba(242,131,22,0.95), rgba(225,95,3,0.3) 58%, transparent 82%)',
        }}
      />
    </div>
  );
}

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

function useStoryProgress(trackRef: RefObject<HTMLDivElement | null>, enabled: boolean): number {
  const [progress, setProgress] = useState(0);
  const maxProgress = useRef(0);
  useEffect(() => {
    if (!enabled) {
      maxProgress.current = 0;
      setProgress(0);
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = trackRef.current;
      if (!el) return;
      const navHeight = 64;
      const stickyHeight = Math.max(1, window.innerHeight - navHeight);
      const distance = el.offsetHeight - stickyHeight;
      const rect = el.getBoundingClientRect();
      if (rect.top >= window.innerHeight && maxProgress.current > 0) {
        maxProgress.current = 0;
        setProgress(0);
        return;
      }
      const raw = distance > 0 ? clamp01((navHeight - rect.top) / distance) : 0;
      const next = Math.max(maxProgress.current, raw);
      maxProgress.current = next;
      setProgress((prev) => (Math.abs(prev - next) > 0.0004 ? next : prev));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled, trackRef]);
  return progress;
}

function useInViewPlayback(duration: number, staticFinal: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(staticFinal ? 1 : 0);

  useEffect(() => {
    if (staticFinal) {
      setProgress(1);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let value = 0;
    let raf = 0;
    const tweenTo = (target: number) => {
      cancelAnimationFrame(raf);
      const from = value;
      const start = performance.now();
      const tick = (now: number) => {
        const k = clamp01((now - start) / duration);
        value = from + (target - from) * easeOutCubic(k);
        setProgress(value);
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && value < 0.999) {
          tweenTo(1);
        }
      }
    }, { threshold: 0.3 });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [duration, staticFinal]);

  return { ref, progress };
}

function StoryHeading() {
  return (
    <div className="max-w-2xl">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">How it works</div>
      <h2 className="mt-3 font-pixel text-2xl uppercase leading-snug text-[#D7D7D7] sm:text-3xl">Ten teams, one table, every number in the open.</h2>
    </div>
  );
}

function DesktopStory() {
  const trackRef = useRef<HTMLDivElement>(null);
  const progress = useStoryProgress(trackRef, true);
  const { activeStep, timeline } = getStoryBeat(progress);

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
                <AuctionScene t={timeline} focus={activeStep} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function StackedStoryStep({ item, index, staticFinal }: { item: (typeof STORY_STEPS)[number]; index: number; staticFinal: boolean }) {
  const { ref, progress } = useInViewPlayback(STORY_STEP_DURATIONS[index], staticFinal);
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
        <AuctionScene t={index + progress} focus={index} />
      </div>
    </div>
  );
}

function StackedStory({ staticFinal }: { staticFinal: boolean }) {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
      <StoryHeading />
      <div className="mt-8 space-y-5">
        {STORY_STEPS.map((item, index) => (
          <StackedStoryStep key={item.step} item={item} index={index} staticFinal={staticFinal} />
        ))}
      </div>
    </section>
  );
}

function normalizeRegistrationUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (/^(https?:\/\/|mailto:|\/)/i.test(value)) return value;
  return `https://${value}`;
}

function FloatingRegisterPrompt({ hidden, onJump }: { hidden: boolean; onJump: () => void }) {
  const reduced = useReducedMotion();
  const visible = !hidden;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      aria-hidden={!visible}
      className={cn(
        'pointer-events-none fixed bottom-6 left-1/2 z-[9999] -translate-x-1/2 transition-opacity duration-300',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <button
        type="button"
        data-cursor-on-brand="true"
        onClick={onJump}
        tabIndex={visible ? 0 : -1}
        className={cn(
          'inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#F28316] bg-[#E15F03] px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#14110F] shadow-[0_18px_50px_rgba(225,95,3,0.45)] transition-colors duration-300 hover:bg-[#F28316] sm:text-xs',
          visible ? 'pointer-events-auto' : 'pointer-events-none',
          !reduced && 'register-pill-float',
        )}
      >
        <span>Scroll down to register</span>
        <span aria-hidden="true" className="font-pixel text-[14px] leading-none">↓</span>
      </button>
    </div>,
    document.body,
  );
}

export default function LandingPage() {
  const { state } = useAuction();
  const auction = state?.auction;
  const teams = state?.teams || [];
  const pool = state?.pool || [];
  const reducedMotion = useReducedMotion();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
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
    btn.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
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
  const totalSpend = teams.reduce((sum, t) => sum + (t.budget_total - t.budget_remaining), 0);
  const totalBudget = teams.reduce((sum, t) => sum + t.budget_total, 0);
  const topSignings = [...sold].sort((a, b) => (b.sale_price || 0) - (a.sale_price || 0)).slice(0, 5);

  return (
    <div className="page-enter">
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="hero-grid pointer-events-none absolute inset-0 -z-0 opacity-70" />
        <div className="pointer-events-none absolute left-1/2 top-[-20rem] -z-0 h-[34rem] w-[58rem] -translate-x-1/2 rounded-full bg-[#E15F03]/10 blur-[130px]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:px-8 lg:pt-20">
          <HeroStagger className="order-2 max-w-3xl lg:order-1">
            <HeroItem>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D7D7D7]/15 bg-[#26211F]/55 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#D7D7D7]/80">
                <Trophy size={12} className="text-[#F28316]" />
                <span>{auction?.season || '2026'} {auction?.subtitle || 'National Collegiate Draft'}</span>
                <span className="text-[#D7D7D7]/35">/</span>
                <span>{auction?.venue?.trim() || 'Bengaluru'}</span>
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
                {auction?.hero_line_one || 'Sixty players.'}<br />
                <span className="text-[#D7D7D7]/50">{auction?.hero_line_two || 'Eight teams.'}</span><br />
                <span className="relative inline-block text-[#E15F03]">{auction?.hero_line_three || 'Who gets who?'}
                  <span className="absolute -bottom-1 left-0 h-[3px] w-full bg-gradient-to-r from-[#E15F03] via-[#F28316] to-transparent" />
                </span>
              </h1>
            </HeroItem>
            <HeroItem>
              <p className="mt-6 max-w-xl text-sm leading-relaxed text-[#D7D7D7]/65 sm:text-base">
                {auction?.description || 'Sixty college VALORANT players are up for grabs. Eight university teams want them. It all happens at one table.'}
              </p>
            </HeroItem>
            <HeroItem>
              <HeroAuctionCountdown status={auction?.status} scheduledStartAt={auction?.scheduled_start_at} />
            </HeroItem>
            <HeroItem>
              <div className="mt-9 grid max-w-lg grid-cols-3 gap-3">
                {[
                  { value: pool.length, label: 'Players up' },
                  { value: activeTeams.length, label: 'Teams' },
                  { value: sold.length, label: 'Signed so far' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-2xl border border-[#D7D7D7]/10 bg-[#E15F03]/[0.025] px-4 py-3.5">
                    <div className="font-pixel text-2xl text-[#D7D7D7]">
                      <CountUp value={stat.value} />
                    </div>
                    <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#D7D7D7]/50">{stat.label}</div>
                  </div>
                ))}
              </div>
            </HeroItem>
          </HeroStagger>
          <ClubLogoShowcase />
        </div>
      </section>

      {/* STAT STRIP */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/55 lg:grid-cols-4">
          {[
            { icon: Wallet, label: 'Money in play', num: totalBudget, fmt: (n: number) => formatMoney(n, auction), suffix: '', sub: `across ${activeTeams.length} teams` },
            { icon: Gavel, label: 'Spent so far', num: totalSpend, fmt: (n: number) => formatMoney(n, auction), suffix: '', sub: `${sold.length} players signed` },
            { icon: Users, label: 'Still waiting', num: pool.filter((p) => p.pool_status === 'pending').length, fmt: undefined, suffix: '', sub: 'Up for grabs' },
            { icon: ShieldCheck, label: 'Nothing hidden', num: 100, fmt: undefined, suffix: '%', sub: 'Every credit is logged' },
          ].map((item) => (
            <div key={item.label} className="bg-[#14110F] px-4 py-5 sm:px-6">
              <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/50"><item.icon size={13} className="text-[#F28316]" /> {item.label}</div>
              <div className="mt-2.5 font-pixel text-xl text-[#D7D7D7] sm:text-2xl">
                <CountUp value={item.num} format={item.fmt} suffix={item.suffix} />
              </div>
              <div className="mt-1 text-[11px] text-[#D7D7D7]/50">{item.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      {reducedMotion ? (
        <StackedStory staticFinal />
      ) : isDesktop ? (
        <DesktopStory />
      ) : (
        <StackedStory staticFinal={false} />
      )}

      {/* TEAMS + SIGNINGS */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 pt-20 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-8">
        <div className="glass-soft rounded-3xl p-5 sm:p-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">Franchises</div>
              <h2 className="mt-2 font-pixel text-lg uppercase text-[#D7D7D7] sm:text-xl">Who can still spend?</h2>
            </div>
            <Link to="/teams" className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#D7D7D7]/80 hover:text-[#D7D7D7]">All teams <ChevronRight size={14} /></Link>
          </div>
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
        </div>

        <div className="glass-soft rounded-3xl p-5 sm:p-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">Big money</div>
              <h2 className="mt-2 font-pixel text-lg uppercase text-[#D7D7D7] sm:text-xl">Priciest signings</h2>
            </div>
            <Link to="/results" className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#D7D7D7]/80 hover:text-[#D7D7D7]">Results <ChevronRight size={14} /></Link>
          </div>
          {topSignings.length ? (
            <div className="mt-5 space-y-2.5">
              {topSignings.map((entry, idx) => {
                const team = teams.find((t) => t.id === entry.team_id);
                return (
                  <div key={entry.id} data-cursor="blade" className="flex items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-3">
                    <span className="w-5 text-center font-pixel text-[11px] text-[#D7D7D7]/50">{String(idx + 1).padStart(2, '0')}</span>
                    <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="sm" role={entry.player.role} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-[#D7D7D7]">{entry.player.ign}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#D7D7D7]/50"><TeamLogo team={team} size="xs" /> <span className="truncate">{team?.name || 'Free agent'}</span></div>
                    </div>
                    <div className="text-right">
                      <div className="font-pixel text-xs text-[#D7D7D7]">{formatMoney(entry.sale_price, auction)}</div>
                      <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#D7D7D7]/50">{ROLE_LABELS[entry.player.role]}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-[#D7D7D7]/15 px-5 py-10 text-center text-sm text-[#D7D7D7]/50">Nobody's signed yet. Give it a minute.</div>
          )}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] border border-[#D7D7D7]/15 bg-[#26211F] px-6 py-10 sm:px-10 sm:py-12">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[#E15F03]/20 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)', backgroundSize: '38px 38px', maskImage: 'linear-gradient(90deg, transparent, black)' }} />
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
                    'btn-primary !min-h-12 w-full !px-6 uppercase tracking-[0.08em] sm:col-span-2',
                    registerPulse && 'register-pulse',
                  )}
                >
                  REGISTER NOW <ArrowRight size={16} />
                </a>
                <Link to="/live" className="btn-ghost !min-h-12 w-full !px-6">Watch live</Link>
                <Link to="/login" className="btn-ghost !min-h-12 w-full !px-6">Leader login</Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <FloatingRegisterPrompt hidden={registerButtonVisible} onJump={jumpToRegister} />
    </div>
  );
}
