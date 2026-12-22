export type RafCallback = (now: number, dt: number, rawDt: number) => void;

const callbacks = new Set<RafCallback>();
let rafId = 0;
let lastTs = 0;
let listeningVisibility = false;

function tick(now: number) {
  if (document.hidden) {
    rafId = 0;
    return;
  }
  const rawDt = now - lastTs;
  lastTs = now;
  const dt = Math.min(Math.max(rawDt, 0) / 1000, 0.05);

  for (const cb of callbacks) {
    cb(now, dt, rawDt);
  }

  if (callbacks.size > 0) {
    rafId = requestAnimationFrame(tick);
  } else {
    rafId = 0;
  }
}

function onVisibilityChange() {
  if (!document.hidden && callbacks.size > 0 && rafId === 0) {
    lastTs = performance.now();
    rafId = requestAnimationFrame(tick);
  } else if (document.hidden && rafId !== 0) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

/**
 * Subscribe to the single shared requestAnimationFrame loop.
 * Automatically pauses when the tab is hidden and stops when no subscribers remain.
 */
export function subscribeRaf(cb: RafCallback): () => void {
  callbacks.add(cb);

  if (!listeningVisibility) {
    document.addEventListener('visibilitychange', onVisibilityChange);
    listeningVisibility = true;
  }

  if (rafId === 0 && !document.hidden) {
    lastTs = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  return () => {
    callbacks.delete(cb);
    if (callbacks.size === 0) {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (listeningVisibility) {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        listeningVisibility = false;
      }
    }
  };
}
