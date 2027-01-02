import { useEffect, useRef, useState, type ReactNode } from 'react';
import { subscribeRaf } from '../lib/rafLoop';

function hasFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(pointer: fine)').matches);
}

function isTextInputTarget(el: Element | null): boolean {
  if (!el) return false;
  if (el.closest('textarea, [contenteditable="true"], [data-cursor="native"]')) return true;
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
      'a, button, [role="button"], [role="tab"], [role="link"], [role="option"], [role="menuitem"], [role="checkbox"], [role="switch"], select, option, summary, label, input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"], input[type="range"], input[type="color"], input[type="file"], [data-cursor="interactive"], [data-cursor="blade"]',
    ),
  );
}

export function CursorProvider({ children }: { children: ReactNode }) {
  const [supported, setSupported] = useState(() => hasFinePointer());

  useEffect(() => {
    const mqs = ['(pointer: coarse)', '(pointer: fine)']
      .map((query) => window.matchMedia?.(query))
      .filter((mq): mq is MediaQueryList => Boolean(mq));
    const update = () => setSupported(hasFinePointer());
    update();
    for (const mq of mqs) mq.addEventListener?.('change', update);
    return () => {
      for (const mq of mqs) mq.removeEventListener?.('change', update);
    };
  }, []);

  return (
    <>
      {children}
      {supported && <AngularCursorOverlay />}
    </>
  );
}

function AngularCursorOverlay() {
  const pointerRef = useRef<HTMLDivElement | null>(null);
  const hitBurstRef = useRef<HTMLDivElement | null>(null);
  const trailRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    document.documentElement.classList.add('tactical-cursor-active');

    let x = -100;
    let y = -100;
    let visible = false;
    let isText = false;
    let isHover = false;
    let isDisabled = false;
    let isOnBrand = false;
    let burstTimer = 0;

    let prevOpacity = '';
    let prevHover = '';
    let prevDisabled = '';
    let prevOnBrand = '';
    let lastTarget: EventTarget | null = null;
    let trailSettled = true;
    let initializedTrail = false;

    const trailCount = 6;
    const trail = Array.from({ length: trailCount }, () => ({ x: -100, y: -100 }));

    let viewportW = window.innerWidth;
    let viewportH = window.innerHeight;

    const onResize = () => {
      viewportW = window.innerWidth;
      viewportH = window.innerHeight;
    };

    const syncPointerAttrs = () => {
      const el = pointerRef.current;
      if (!el) return;
      const nextOpacity = visible && !isText ? '1' : '0';
      const nextHover = isHover ? '1' : '0';
      const nextDisabled = isDisabled ? '1' : '0';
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
      if (nextOnBrand !== prevOnBrand) {
        el.dataset.onBrand = nextOnBrand;
        prevOnBrand = nextOnBrand;
      }
    };

    const updateTargetState = (rawTarget: EventTarget | null) => {
      const target = rawTarget instanceof Element ? rawTarget : null;
      isText = isTextInputTarget(target);
      isDisabled = !isText && isDisabledTarget(target);
      isHover = !isText && !isDisabled && isInteractiveTarget(target);
      isOnBrand = isHover && Boolean(target?.closest('.btn-primary, [data-cursor-on-brand]'));
      syncPointerAttrs();
    };

    const movePointer = (nextX: number, nextY: number) => {
      x = nextX;
      y = nextY;

      if (!initializedTrail) {
        initializedTrail = true;
        for (let i = 0; i < trailCount; i += 1) {
          trail[i].x = nextX;
          trail[i].y = nextY;
        }
      }

      if (pointerRef.current) {
        const cx = Math.max(2, Math.min(viewportW - 26, nextX));
        const cy = Math.max(2, Math.min(viewportH - 26, nextY));
        pointerRef.current.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') {
        if (visible) {
          visible = false;
          syncPointerAttrs();
        }
        return;
      }
      visible = true;
      trailSettled = false;
      movePointer(e.clientX, e.clientY);

      if (e.target !== lastTarget) {
        lastTarget = e.target;
        updateTargetState(e.target);
      }
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      if (e.target !== lastTarget) {
        lastTarget = e.target;
        updateTargetState(e.target);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') {
        if (visible) {
          visible = false;
          syncPointerAttrs();
        }
        return;
      }
      lastTarget = null;
      if (isText || isDisabled) return;
      burstTimer = 0.18;
      if (hitBurstRef.current) {
        hitBurstRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(0.75)`;
        hitBurstRef.current.style.opacity = '1';
      }
    };

    const onPointerLeave = () => {
      visible = false;
      lastTarget = null;
      trailSettled = false;
      syncPointerAttrs();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerover', onPointerOver, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onPointerLeave, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    const unsubscribe = subscribeRaf((_now, dt) => {
      if (burstTimer > 0 && hitBurstRef.current) {
        burstTimer = Math.max(0, burstTimer - dt);
        const progress = 1 - burstTimer / 0.18;
        const scale = 0.75 + progress * 0.9;
        hitBurstRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale.toFixed(3)})`;
        hitBurstRef.current.style.opacity = (1 - progress).toFixed(3);
      }

      if (!trailSettled) {
        const followRate = 1 - Math.exp(-32 * dt);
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

        if (maxDelta < 0.15) {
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
      window.removeEventListener('blur', onPointerLeave);
      window.removeEventListener('resize', onResize);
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

      {/* Angular Blade pointer */}
      <div
        ref={pointerRef}
        className="tactical-pointer fixed left-0 top-0 opacity-0 will-change-transform"
        data-style="blade"
      >
        <svg viewBox="0 0 28 28" data-cursor-variant="blade" className="-ml-[2px] -mt-[2px] block h-7 w-7 transition-transform duration-150 ease-out">
          <path className="cursor-blade-base" d="M2 2l9 21 3.2-7.8L22 12 2 2Z" fill="#14110F" stroke="#D7D7D7" strokeWidth="1.5" strokeLinejoin="miter" />
          <path className="cursor-blade-edge" d="M2 2l12.2 13.2L22 12 2 2Z" fill="#E15F03" fillOpacity="0.85" />
        </svg>
      </div>
    </div>
  );
}
