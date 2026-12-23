import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronDown, MousePointer2 } from 'lucide-react';
import { cn } from '../lib/format';
import { subscribeRaf } from '../lib/rafLoop';

export type CursorStyle = 'pixel' | 'crosshair' | 'blade' | 'system';

const CURSOR_STORAGE_KEY = 'vca:cursor:v1';

const CURSOR_OPTIONS: { id: CursorStyle; label: string }[] = [
  { id: 'pixel', label: 'Pixel Tactical' },
  { id: 'crosshair', label: 'Crosshair' },
  { id: 'blade', label: 'Angular Blade' },
  { id: 'system', label: 'System Cursor' },
];

const CursorContext = createContext<{
  style: CursorStyle;
  setStyle: (s: CursorStyle) => void;
  supported: boolean;
}>({
  style: 'pixel',
  setStyle: () => {},
  supported: true,
});

function hasFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  const fine = window.matchMedia?.('(pointer: fine)').matches;
  const anyFine = window.matchMedia?.('(any-pointer: fine)').matches;
  return Boolean(fine || anyFine);
}

function isTextInputTarget(el: Element | null): boolean {
  if (!el) return false;
  if (el.closest('textarea, [contenteditable="true"]')) return true;
  const input = el.closest('input');
  if (!input) return false;
  const t = (input.getAttribute('type') || 'text').toLowerCase();
  return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file'].includes(t);
}

function isDisabledTarget(el: Element | null): boolean {
  if (!el) return false;
  return Boolean(el.closest(':disabled, [aria-disabled="true"]'));
}

function isInteractiveTarget(el: Element | null): boolean {
  if (!el) return false;
  return Boolean(
    el.closest(
      'a, button, [role="button"], [role="tab"], [role="link"], [role="option"], [role="menuitem"], [role="checkbox"], [role="switch"], select, option, summary, label, input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"], input[type="range"], input[type="color"], input[type="file"], [data-cursor="interactive"]',
    ),
  );
}

export function CursorProvider({ children }: { children: ReactNode }) {
  const [supported, setSupported] = useState(() => hasFinePointer());
  const [style, setStyleState] = useState<CursorStyle>(() => {
    try {
      const saved = localStorage.getItem(CURSOR_STORAGE_KEY) as CursorStyle | null;
      if (saved && ['pixel', 'crosshair', 'blade', 'system'].includes(saved)) return saved;
    } catch { /* ignore */ }
    return 'pixel';
  });

  useEffect(() => {
    const mqs = ['(pointer: coarse)', '(pointer: fine)', '(any-pointer: fine)']
      .map((query) => window.matchMedia?.(query))
      .filter((mq): mq is MediaQueryList => Boolean(mq));
    const update = () => setSupported(hasFinePointer());
    update();
    for (const mq of mqs) mq.addEventListener?.('change', update);
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') setSupported(true);
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    return () => {
      for (const mq of mqs) mq.removeEventListener?.('change', update);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  const setStyle = (next: CursorStyle) => {
    setStyleState(next);
    try { localStorage.setItem(CURSOR_STORAGE_KEY, next); } catch { /* ignore */ }
  };

  return (
    <CursorContext.Provider value={{ style, setStyle, supported }}>
      {children}
      {supported && style !== 'system' && <TacticalCursorOverlay style={style} />}
    </CursorContext.Provider>
  );
}

export function useCursorStyle() {
  return useContext(CursorContext);
}

function TacticalCursorOverlay({ style }: { style: Exclude<CursorStyle, 'system'> }) {
  const { pathname } = useLocation();
  const pointerRef = useRef<HTMLDivElement | null>(null);
  const graphicRef = useRef<HTMLDivElement | null>(null);
  const hitBurstRef = useRef<HTMLDivElement | null>(null);
  const trailRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const styleRef = useRef(style);
  styleRef.current = style;

  useEffect(() => {
    const el = pointerRef.current;
    if (!el) return;
    if (style !== 'pixel') {
      el.dataset.style = style;
    } else if (el.dataset.blade !== '1') {
      el.dataset.style = pathname.startsWith('/live') ? 'crosshair' : 'pixel';
    }
  }, [pathname, style]);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.add('tactical-cursor-active');

    let x = -100;
    let y = -100;
    let visible = false;
    let isText = false;
    let isHover = false;
    let isDisabled = false;
    let isBladeCard = false;
    let isOnBrand = false;
    let burstTimer = 0;

    let prevOpacity = '';
    let prevHover = '';
    let prevDisabled = '';
    let prevStyle = '';
    let prevOnBrand = '';
    let lastTarget: EventTarget | null = null;
    let trailSettled = true;

    const trailCount = reducedMotion ? 0 : 6;
    const trail = Array.from({ length: trailCount }, () => ({ x: -100, y: -100 }));

    // Magnetic hover state (buttons & nav links, within 30px)
    const MAGNET_RADIUS = 30;
    const MAX_BTN_SHIFT = 4;
    const MAX_CURSOR_PULL = 12;
    const MAGNET_SELECTOR = 'button, nav a, a.btn-primary, a.btn-ghost, a.btn-danger, [data-cursor-magnet]';

    interface MagnetEntry {
      el: HTMLElement;
      rect: DOMRect;
    }
    let magnetCache: MagnetEntry[] = [];
    let magnetCacheDirty = true;
    let lastCacheTime = 0;

    let activeMagnetEl: HTMLElement | null = null;
    const activeBtnOffset = { x: 0, y: 0 };
    const leavingMagnets = new Map<HTMLElement, { x: number; y: number }>();
    const cursorMagOffset = { x: 0, y: 0 };
    let cursorMagSettled = true;
    let lastGraphicX = Number.NaN;
    let lastGraphicY = Number.NaN;
    let viewportW = window.innerWidth;
    let viewportH = window.innerHeight;

    const refreshMagnetCache = (now: number) => {
      magnetCacheDirty = false;
      lastCacheTime = now;
      const nodes = document.querySelectorAll<HTMLElement>(MAGNET_SELECTOR);
      const next: MagnetEntry[] = [];
      for (const el of nodes) {
        if (el.matches(':disabled, [aria-disabled="true"]')) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        next.push({ el, rect: r });
      }
      magnetCache = next;
    };

    const markMagnetDirty = () => {
      magnetCacheDirty = true;
    };

    const onResize = () => {
      viewportW = window.innerWidth;
      viewportH = window.innerHeight;
      magnetCacheDirty = true;
    };

    const resolveActiveStyle = (): Exclude<CursorStyle, 'system'> => {
      if (styleRef.current !== 'pixel') return styleRef.current;
      if (isBladeCard) return 'blade';
      if (pathnameRef.current.startsWith('/live')) return 'crosshair';
      return 'pixel';
    };

    const syncPointerAttrs = () => {
      const el = pointerRef.current;
      if (!el) return;
      const nextOpacity = visible && !isText ? '1' : '0';
      const nextHover = isHover ? '1' : '0';
      const nextDisabled = isDisabled ? '1' : '0';
      const nextStyle = resolveActiveStyle();
      const nextOnBrand = isOnBrand ? '1' : '0';

      if (nextOpacity !== prevOpacity) {
        el.style.opacity = nextOpacity;
        prevOpacity = nextOpacity;
      }
      if (nextHover !== prevHover) {
        el.dataset.hover = nextHover;
        prevHover = nextHover;
      }
      if (nextDisabled !== prevDisabled) {
        el.dataset.disabled = nextDisabled;
        prevDisabled = nextDisabled;
      }
      if (nextStyle !== prevStyle) {
        el.dataset.style = nextStyle;
        prevStyle = nextStyle;
      }
      if (nextOnBrand !== prevOnBrand) {
        el.dataset.onBrand = nextOnBrand;
        prevOnBrand = nextOnBrand;
      }
      el.dataset.blade = isBladeCard ? '1' : '0';
    };

    const updateTargetState = (rawTarget: EventTarget | null) => {
      const target = rawTarget instanceof Element ? rawTarget : null;
      isText = isTextInputTarget(target);
      isDisabled = !isText && isDisabledTarget(target);
      isBladeCard = !isText && !isDisabled && Boolean(target?.closest('[data-cursor="blade"]'));
      isHover = !isText && !isDisabled && isInteractiveTarget(target);
      isOnBrand = isHover && Boolean(target?.closest('.btn-primary, [data-cursor-on-brand]'));
      syncPointerAttrs();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      x = e.clientX;
      y = e.clientY;
      visible = true;
      trailSettled = false;

      // Zero-lag direct transform on primary pointer (no transition, no layout read)
      if (pointerRef.current) {
        pointerRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }

      if (e.target !== lastTarget) {
        lastTarget = e.target;
        updateTargetState(e.target);
      }
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      lastTarget = e.target;
      updateTargetState(e.target);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      lastTarget = null;
      if (isText || isDisabled || reducedMotion) return;
      burstTimer = 0.18;
      if (hitBurstRef.current) {
        hitBurstRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1)`;
        hitBurstRef.current.style.opacity = '1';
      }
    };

    const onPointerLeave = () => {
      visible = false;
      lastTarget = null;
      syncPointerAttrs();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerover', onPointerOver, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });
    window.addEventListener('scroll', markMagnetDirty, { passive: true, capture: true });
    window.addEventListener('resize', onResize, { passive: true });

    const unsubscribe = reducedMotion
      ? () => {}
      : subscribeRaf((now, dt) => {
          // Hit-marker burst decay
          if (burstTimer > 0 && hitBurstRef.current) {
            burstTimer = Math.max(0, burstTimer - dt);
            const progress = 1 - burstTimer / 0.18;
            const scale = 0.75 + progress * 0.9;
            hitBurstRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale.toFixed(3)})`;
            hitBurstRef.current.style.opacity = (1 - progress).toFixed(3);
          }

          // Magnetic hover calculation (only when pointer is visible & not in text input)
          let targetCursorX = 0;
          let targetCursorY = 0;
          let targetBtnX = 0;
          let targetBtnY = 0;
          let matchedEl: HTMLElement | null = null;

          if (visible && !isText && !isDisabled) {
            if (magnetCacheDirty || now - lastCacheTime > 350) {
              refreshMagnetCache(now);
            }

            let bestDist = MAGNET_RADIUS;
            let bestRect: DOMRect | null = null;
            for (let i = 0; i < magnetCache.length; i += 1) {
              const entry = magnetCache[i];
              const r = entry.rect;
              const cx = Math.max(r.left, Math.min(x, r.right));
              const cy = Math.max(r.top, Math.min(y, r.bottom));
              const dist = Math.hypot(x - cx, y - cy);
              if (dist <= bestDist && entry.el.isConnected && !entry.el.matches(':disabled, [aria-disabled="true"]')) {
                bestDist = dist;
                matchedEl = entry.el;
                bestRect = r;
              }
            }

            if (matchedEl && bestRect) {
              const strength = 1 - bestDist / MAGNET_RADIUS;
              const centerX = bestRect.left + bestRect.width * 0.5;
              const centerY = bestRect.top + bestRect.height * 0.5;
              const toCenterX = centerX - x;
              const toCenterY = centerY - y;
              const centerLen = Math.hypot(toCenterX, toCenterY);

              if (centerLen > 0.5) {
                const rawCursorPull = Math.min(MAX_CURSOR_PULL, centerLen * 0.28 * strength);
                targetCursorX = (toCenterX / centerLen) * rawCursorPull;
                targetCursorY = (toCenterY / centerLen) * rawCursorPull;

                const dirX = x - centerX;
                const dirY = y - centerY;
                const halfSpan = Math.max(24, Math.min(bestRect.width, bestRect.height) * 0.5);
                const btnPull = Math.min(MAX_BTN_SHIFT, (centerLen / halfSpan) * MAX_BTN_SHIFT) * strength;
                targetBtnX = (dirX / centerLen) * btnPull;
                targetBtnY = (dirY / centerLen) * btnPull;
              }
              cursorMagSettled = false;
            }
          }

          // Handle active magnet element transitions
          if (matchedEl !== activeMagnetEl) {
            if (activeMagnetEl) {
              leavingMagnets.set(activeMagnetEl, { x: activeBtnOffset.x, y: activeBtnOffset.y });
            }
            if (matchedEl) {
              const existing = leavingMagnets.get(matchedEl);
              if (existing) {
                activeBtnOffset.x = existing.x;
                activeBtnOffset.y = existing.y;
                leavingMagnets.delete(matchedEl);
              } else {
                activeBtnOffset.x = 0;
                activeBtnOffset.y = 0;
              }
              matchedEl.style.transition = 'none';
            }
            activeMagnetEl = matchedEl;
          }

          const magEase = 1 - Math.exp(-18 * dt);

          if (activeMagnetEl) {
            activeBtnOffset.x += (targetBtnX - activeBtnOffset.x) * magEase;
            activeBtnOffset.y += (targetBtnY - activeBtnOffset.y) * magEase;
            activeMagnetEl.style.transform = `translate3d(${activeBtnOffset.x.toFixed(2)}px, ${activeBtnOffset.y.toFixed(2)}px, 0)`;
          }

          if (leavingMagnets.size > 0) {
            for (const [el, off] of leavingMagnets.entries()) {
              off.x += (0 - off.x) * magEase;
              off.y += (0 - off.y) * magEase;
              if (Math.abs(off.x) < 0.05 && Math.abs(off.y) < 0.05) {
                el.style.transform = '';
                el.style.transition = '';
                leavingMagnets.delete(el);
              } else {
                el.style.transform = `translate3d(${off.x.toFixed(2)}px, ${off.y.toFixed(2)}px, 0)`;
              }
            }
          }

          if (!cursorMagSettled) {
            cursorMagOffset.x += (targetCursorX - cursorMagOffset.x) * magEase;
            cursorMagOffset.y += (targetCursorY - cursorMagOffset.y) * magEase;
            if (!matchedEl && Math.abs(cursorMagOffset.x) < 0.05 && Math.abs(cursorMagOffset.y) < 0.05) {
              cursorMagOffset.x = 0;
              cursorMagOffset.y = 0;
              cursorMagSettled = true;
            }
          }

          const graphicEl = graphicRef.current;
          if (graphicEl) {
            const active = resolveActiveStyle();
            const margin = active === 'blade'
              ? { left: 4, top: 4, right: 30, bottom: 30 }
              : { left: 18, top: 18, right: 18, bottom: 18 };
            const minX = margin.left - x;
            const maxX = viewportW - margin.right - x;
            const minY = margin.top - y;
            const maxY = viewportH - margin.bottom - y;
            const clampedX = Math.max(minX, Math.min(maxX, cursorMagOffset.x));
            const clampedY = Math.max(minY, Math.min(maxY, cursorMagOffset.y));
            if (clampedX !== lastGraphicX || clampedY !== lastGraphicY) {
              graphicEl.style.transform = `translate3d(${clampedX.toFixed(2)}px, ${clampedY.toFixed(2)}px, 0)`;
              lastGraphicX = clampedX;
              lastGraphicY = clampedY;
            }
          }

          // Faint orange trail (only updates DOM while moving/settling)
          if (trailCount > 0 && !trailSettled) {
            const followRate = 1 - Math.exp(-26 * dt);
            let prevX = x;
            let prevY = y;
            let maxDelta = 0;
            for (let i = 0; i < trailCount; i += 1) {
              const p = trail[i];
              const dx = prevX - p.x;
              const dy = prevY - p.y;
              maxDelta = Math.max(maxDelta, Math.abs(dx) + Math.abs(dy));
              p.x += dx * followRate;
              p.y += dy * followRate;
              prevX = p.x;
              prevY = p.y;
              const node = trailRefs.current[i];
              if (node) {
                const alpha = visible && !isText && !isDisabled ? (1 - i / trailCount) * 0.34 : 0;
                node.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
                node.style.opacity = alpha.toFixed(3);
              }
            }
            if (maxDelta < 0.25 && (!visible || isText || isDisabled)) {
              trailSettled = true;
            }
          }
        });

    return () => {
      document.documentElement.classList.remove('tactical-cursor-active');
      unsubscribe();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerover', onPointerOver);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('scroll', markMagnetDirty, { capture: true });
      window.removeEventListener('resize', onResize);
      if (activeMagnetEl) {
        activeMagnetEl.style.transform = '';
        activeMagnetEl.style.transition = '';
      }
      for (const el of leavingMagnets.keys()) {
        el.style.transform = '';
        el.style.transition = '';
      }
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[10001]" aria-hidden="true">
      {/* Trail dots */}
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          ref={(el) => { trailRefs.current[i] = el; }}
          className="fixed left-0 top-0 -ml-[2px] -mt-[2px] h-1 w-1 rounded-full bg-[#F28316] opacity-0 will-change-transform"
        />
      ))}

      {/* Click hit-marker burst */}
      <div
        ref={hitBurstRef}
        className="fixed left-0 top-0 -ml-4 -mt-4 h-8 w-8 opacity-0 will-change-transform"
      >
        <svg viewBox="0 0 32 32" className="h-full w-full">
          <path d="M5 5l5 5M27 5l-5 5M5 27l5-5M27 27l-5-5" stroke="#F28316" strokeWidth="2" strokeLinecap="square" />
        </svg>
      </div>

      {/* Primary pointer: all 3 SVGs pre-mounted, switched via data-style with zero React re-renders */}
      <div
        ref={pointerRef}
        className="tactical-pointer fixed left-0 top-0 opacity-0 will-change-transform"
        data-style={style}
      >
        <div ref={graphicRef} className="will-change-transform">
          <svg viewBox="0 0 28 28" data-cursor-variant="pixel" className="-ml-[14px] -mt-[14px] hidden h-7 w-7 transition-transform duration-150 ease-out">
            <g className="cursor-brackets">
              <path d="M3 7V3h4M21 3h4v4M25 21v4h-4M7 25H3v-4" fill="none" stroke="#E15F03" strokeWidth="2" shapeRendering="crispEdges" />
            </g>
            <rect className="cursor-pixel-ring" x="8" y="8" width="12" height="12" fill="#F28316" fillOpacity="0" stroke="#F28316" strokeOpacity="0" strokeWidth="1.5" shapeRendering="crispEdges" />
            <rect className="cursor-pixel-core" x="13" y="13" width="2" height="2" fill="#F28316" />
            <rect className="cursor-pixel-tick" x="13" y="7" width="2" height="3" fill="#D7D7D7" />
            <rect className="cursor-pixel-tick" x="13" y="18" width="2" height="3" fill="#D7D7D7" />
            <rect className="cursor-pixel-tick" x="7" y="13" width="3" height="2" fill="#D7D7D7" />
            <rect className="cursor-pixel-tick" x="18" y="13" width="3" height="2" fill="#D7D7D7" />
          </svg>

          <svg viewBox="0 0 28 28" data-cursor-variant="crosshair" className="-ml-[14px] -mt-[14px] hidden h-7 w-7 transition-transform duration-150 ease-out">
            <circle cx="14" cy="14" r="8" fill="#F28316" fillOpacity="0" stroke="#D7D7D7" strokeOpacity="0.45" strokeWidth="1" className="cursor-ring" />
            <path className="cursor-cross-ticks" d="M14 3v6M14 19v6M3 14h6M19 14h6" stroke="#D7D7D7" strokeWidth="1.5" strokeLinecap="square" />
            <circle cx="14" cy="14" r="1.8" fill="#F28316" />
          </svg>

          <svg viewBox="0 0 28 28" data-cursor-variant="blade" className="-ml-[2px] -mt-[2px] hidden h-7 w-7 transition-transform duration-150 ease-out">
            <path className="cursor-blade-base" d="M2 2l9 21 3.2-7.8L22 12 2 2Z" fill="#14110F" stroke="#D7D7D7" strokeWidth="1.5" strokeLinejoin="miter" />
            <path className="cursor-blade-edge" d="M2 2l12.2 13.2L22 12 2 2Z" fill="#E15F03" fillOpacity="0.85" />
          </svg>
        </div>
      </div>
    </div>
  );
}

export function CursorSelector({ variant = 'icon' }: { variant?: 'icon' | 'menu' }) {
  const { style, setStyle } = useCursorStyle();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const activeLabel = CURSOR_OPTIONS.find((o) => o.id === style)?.label || 'Cursor';
  const isMenu = variant === 'menu';

  return (
    <div ref={boxRef} className={cn('relative', isMenu && 'w-full')}>
      <span className={cn('nav-cut-frame', isMenu && 'w-full')}>
        {isMenu ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="nav-cut-button flex h-11 w-full items-center justify-between gap-3 bg-[#26211F] px-3.5 text-left transition-colors hover:bg-[#E15F03]/15 focus-visible:outline-none"
            title={`Cursor: ${activeLabel}`}
            aria-label={`Switch cursor style (current: ${activeLabel})`}
            aria-expanded={open}
            aria-haspopup="menu"
          >
            <span className="flex shrink-0 items-center gap-2">
              <MousePointer2 size={15} className="text-[#F28316]" />
              <span className="font-pixel text-[16px] uppercase leading-none tracking-[0.08em] text-[#D7D7D7]">Cursor</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[11px] font-semibold text-[#D7D7D7]/60">{activeLabel}</span>
              <ChevronDown size={14} className={cn('shrink-0 text-[#D7D7D7]/50 transition-transform', open && 'rotate-180')} aria-hidden="true" />
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="nav-cut-button flex h-10 w-10 items-center justify-center bg-[#26211F] transition-colors hover:bg-[#E15F03]/20 focus-visible:outline-none"
            title={`Cursor: ${activeLabel}`}
            aria-label={`Switch cursor style (current: ${activeLabel})`}
            aria-expanded={open}
            aria-haspopup="menu"
          >
            <MousePointer2 size={16} className="text-[#F28316]" />
          </button>
        )}
      </span>

      {open && (
        <div
          role="menu"
          aria-label="Cursor style"
          className={cn(
            'absolute top-full z-[120] mt-2 rounded-2xl border border-[#D7D7D7]/15 bg-[#26211F] p-1.5 shadow-[0_18px_48px_rgba(20,17,15,0.9)]',
            isMenu ? 'left-0 right-0' : 'right-0 w-48',
          )}
        >
          <div className="px-2.5 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#D7D7D7]/50">
            Cursor Pack
          </div>
          {CURSOR_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="menuitemradio"
              aria-checked={style === opt.id}
              onClick={() => { setStyle(opt.id); setOpen(false); }}
              className={cn(
                'flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F28316]',
                style === opt.id
                  ? 'bg-[#E15F03]/20 text-[#F28316]'
                  : 'text-[#D7D7D7]/80 hover:bg-[#14110F]/60 hover:text-[#D7D7D7]',
              )}
            >
              <span>{opt.label}</span>
              {style === opt.id && <span className="h-1.5 w-1.5 rounded-full bg-[#F28316]" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
