import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

let activeLenis: Lenis | null = null;
let activeCleanup: (() => void) | null = null;
let lockCount = 0;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function shouldUseSmoothScroll(pathname = typeof window !== 'undefined' ? window.location.pathname : ''): boolean {
  if (typeof window === 'undefined') return false;
  // Lenis + ScrollTrigger.update() only powers the scroll-choreographed Landing page.
  // Keep Live Auction, Teams, Players, Results, Login, and Admin on native GPU scrolling.
  if (pathname !== '/') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (window.matchMedia('(max-width: 767px), (pointer: coarse), (hover: none)').matches) return false;
  return true;
}

export function destroySmoothScroll(): void {
  activeCleanup?.();
  activeCleanup = null;
}

export function initSmoothScroll(pathname: string): () => void {
  destroySmoothScroll();
  if (!shouldUseSmoothScroll(pathname)) {
    ScrollTrigger.refresh();
    return () => {};
  }

  const lenis = new Lenis({
    autoRaf: false,
    smoothWheel: true,
    syncTouch: false,
    lerp: 0.14,
    wheelMultiplier: 0.95,
    overscroll: false,
    autoResize: true,
    respectReducedMotion: true,
    smoothKeyboard: false,
    anchors: false,
    allowNestedScroll: false,
  });

  activeLenis = lenis;
  if (lockCount > 0) lenis.stop();

  const onScroll = () => ScrollTrigger.update();
  const raf = (time: number) => lenis.raf(time * 1000);

  lenis.on('scroll', onScroll);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);

  let refreshTimer = 0;
  const refresh = () => {
    if (activeLenis !== lenis) return;
    lenis.resize();
    ScrollTrigger.refresh();
  };
  const scheduleRefresh = () => {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(refresh, 260);
  };
  const onLoad = () => refresh();

  scheduleRefresh();
  if (document.readyState !== 'complete') window.addEventListener('load', onLoad, { once: true });

  const cleanup = () => {
    window.clearTimeout(refreshTimer);
    window.removeEventListener('load', onLoad);
    lenis.off('scroll', onScroll);
    gsap.ticker.remove(raf);
    lenis.destroy();
    if (activeLenis === lenis) activeLenis = null;
  };

  activeCleanup = cleanup;
  return cleanup;
}

export function lockSmoothScroll(): () => void {
  lockCount += 1;
  activeLenis?.stop();
  let unlocked = false;
  return () => {
    if (unlocked) return;
    unlocked = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) activeLenis?.start();
  };
}

export function scrollToTop(): void {
  if (activeLenis) {
    activeLenis.scrollTo(0, { immediate: true, force: true });
    return;
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

export function scrollToElement(target: HTMLElement, options?: { block?: 'center' | 'start'; immediate?: boolean }): void {
  const immediate = options?.immediate === true || prefersReducedMotion();
  const block = options?.block ?? 'center';

  if (activeLenis) {
    const rect = target.getBoundingClientRect();
    const offset = block === 'start' ? -16 : -Math.max(0, (window.innerHeight - rect.height) / 2);
    activeLenis.scrollTo(target, {
      offset,
      immediate,
      duration: immediate ? 0 : 0.72,
      force: true,
    });
    return;
  }

  target.scrollIntoView({ behavior: immediate ? 'auto' : 'smooth', block, inline: 'nearest' });
}
