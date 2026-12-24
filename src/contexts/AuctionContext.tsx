import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppService } from '../lib/service';
import type { PublicState } from '../types';
import { setServerNow } from '../lib/serverClock';
import { useAuth } from './AuthContext';

interface AuctionValue {
  state: PublicState | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  service: AppService;
}

const AuctionContext = createContext<AuctionValue | null>(null);

export function AuctionProvider({ service, children }: { service: AppService; children: ReactNode }) {
  const { viewer } = useAuth();
  const [state, setState] = useState<PublicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const queued = useRef(false);
  const canTickRef = useRef(false);
  canTickRef.current = Boolean(viewer && (viewer.role === 'admin' || viewer.role === 'leader'));

  const refresh = useCallback(async () => {
    if (inFlight.current) { queued.current = true; return; }
    inFlight.current = true;
    try {
      const next = await service.getPublicState();
      setServerNow(next.server_now);
      setState(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the auction.');
    } finally {
      inFlight.current = false;
      setLoading(false);
      if (queued.current) { queued.current = false; window.setTimeout(() => { void refresh(); }, 80); }
    }
  }, [service]);

  const isLiveRef = useRef(false);
  isLiveRef.current = state?.auction?.status === 'live';

  useEffect(() => {
    void refresh();
    const off = service.subscribe(() => { void refresh(); });
    let tickCount = 0;
    const tick = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      tickCount += 1;
      const isLive = isLiveRef.current;
      if (!isLive && tickCount % 6 !== 0) return;
      if (service.mode === 'local') {
        if (isLive) void service.tick();
      } else {
        // Realtime already pushes instant updates on every bid/lot/team change.
        // Only poll every 3s for spectators (or 1s when an admin/leader drives tick()).
        if (isLive && canTickRef.current) {
          void (async () => {
            try { await service.tick(); } catch { /* ignore transient errors */ }
            await refresh();
          })();
        } else if (tickCount % 3 === 0) {
          void refresh();
        }
      }
    }, 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { off(); window.clearInterval(tick); document.removeEventListener('visibilitychange', onVisible); };
  }, [service, refresh]);

  const value = useMemo(() => ({ state, loading, error, refresh, service }), [state, loading, error, refresh, service]);
  return <AuctionContext.Provider value={value}>{children}</AuctionContext.Provider>;
}

export function useAuction(): AuctionValue {
  const ctx = useContext(AuctionContext);
  if (!ctx) throw new Error('useAuction must be used inside AuctionProvider');
  return ctx;
}
