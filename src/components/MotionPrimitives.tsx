import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../lib/format';

/**
 * Staggered hero container & item using motion/react (transform + opacity only).
 */
export function HeroStagger({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduced ? false : 'hidden'}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduced ? 0 : 0.065,
            delayChildren: reduced ? 0 : 0.03,
          },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

export function HeroItem({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={{
        hidden: reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.42, ease: [0.16, 1, 0.3, 1] },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Delta-time rAF count-up stat that respects prefers-reduced-motion
 * and stays smooth at 60Hz, 90Hz, 120Hz+ refresh rates.
 */
export function CountUp({
  value,
  durationMs = 650,
  format,
  suffix = '',
  startOnView = false,
}: {
  value: number;
  durationMs?: number;
  format?: (n: number) => string;
  suffix?: string;
  startOnView?: boolean;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const [inView, setInView] = useState(!startOnView);
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const fromRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!startOnView || inView) return;
    const el = spanRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, startOnView]);

  useEffect(() => {
    if (reduced || !Number.isFinite(value)) {
      setDisplay(value);
      fromRef.current = value;
      initializedRef.current = true;
      return;
    }
    if (!inView) {
      setDisplay(0);
      return;
    }

    const startVal = initializedRef.current ? fromRef.current : 0;
    initializedRef.current = true;
    if (startVal === value) {
      setDisplay(value);
      return;
    }

    let elapsed = 0;
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(now - lastTs, 50);
      lastTs = now;
      elapsed += dt;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (value - startVal) * eased;
      fromRef.current = current;
      setDisplay(current);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, reduced, inView]);

  const rounded = Math.round(display);
  const text = format ? format(rounded) : String(rounded);
  return <span ref={spanRef}>{text}{suffix}</span>;
}

/**
 * Subtle GPU-composited card hover tilt (transform only, disabled on touch & reduced motion).
 */
export function TiltCard({
  children,
  className,
  maxTilt = 4.5,
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (isCoarse) return;
    const el = cardRef.current;
    if (!el) return;

    let rect: DOMRect | null = null;

    const onEnter = () => {
      rect = el.getBoundingClientRect();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!rect) rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      const rx = (-ny * maxTilt * 2).toFixed(2);
      const ry = (nx * maxTilt * 2).toFixed(2);
      el.style.transform = `perspective(850px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(0)`;
    };

    const onLeave = () => {
      rect = null;
      el.style.transform = 'perspective(850px) rotateX(0deg) rotateY(0deg) translateZ(0)';
    };

    el.addEventListener('pointerenter', onEnter, { passive: true });
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [maxTilt, reduced]);

  return (
    <div
      ref={cardRef}
      className={cn('transition-transform duration-200 ease-out will-change-transform', className)}
    >
      {children}
    </div>
  );
}
