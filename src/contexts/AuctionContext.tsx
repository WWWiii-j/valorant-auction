import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppService } from '../lib/service';
import type { PublicState } from '../types';
import { serverNow, setServerNow } from '../lib/serverClock';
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
  const reqSeq = useRef(0);
  const canTickRef = useRef(false);
  const isDemoRef = useRef(false);
  canTickRef.current = Boolean(viewer && (viewer.role === 'admin' || viewer.role === 'leader'));
  isDemoRef.current = Boolean(state?.is_demo);

  const refresh = useCallback(async () => {
    // Let demo/local instant updates bypass the HTTP in-flight gate, guarded by reqSeq
    // so stale slower HTTP responses can never overwrite fresher live state.
    if (inFlight.current && !isDemoRef.current && service.mode !== 'local') {
      queued.current = true;
      return;
    }
    const mySeq = (reqSeq.current += 1);
    inFlight.current = true;
    try {
      const next = await service.getPublicState();
      if (mySeq < reqSeq.current) return;
      setServerNow(next.server_now);
      setState(next);
      setError(null);
    } catch (err) {
      if (mySeq < reqSeq.current) return;
      setError(err instanceof Error ? err.message : 'Could not load the auction.');
    } finally {
      if (mySeq === reqSeq.current) inFlight.current = false;
      setLoading(false);
      if (queued.current && !inFlight.current) {
        queued.current = false;
        window.setTimeout(() => { void refresh(); }, 40);
      }
    }
  }, [service]);

  const isLiveRef = useRef(false);
  const activeLotRef = useRef<PublicState['activeLot']>(null);
  isLiveRef.current = state?.auction?.status === 'live';
  activeLotRef.current = state?.activeLot ?? null;

  useEffect(() => {
    void refresh();
    const off = service.subscribe(() => { void refresh(); });
    let tickCount = 0;
    const tick = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      if (isDemoRef.current) return;
      tickCount += 1;
      const isLive = isLiveRef.current;
      if (!isLive && tickCount % 2 !== 0) return;
      if (service.mode === 'local') {
        if (isLive) void service.tick();
      } else {
        if (isLive && canTickRef.current) {
          const lot = activeLotRef.current;
          const now = serverNow();
          const timerExpired = Boolean(
            !lot
            || ((lot.status === 'scouting' || lot.status === 'bidding') && lot.ends_at && new Date(lot.ends_at).getTime() <= now + 150)
            || ((lot.status === 'sold' || lot.status === 'unsold') && lot.next_advance_at && new Date(lot.next_advance_at).getTime() <= now + 150),
          );
          if (timerExpired || tickCount % 5 === 0) {
            void (async () => {
              try { await service.tick(); } catch { /* ignore transient errors */ }
              if (timerExpired) await refresh();
            })();
          } else if (tickCount % 2 === 0) {
            void refresh();
          }
        } else if (tickCount % 2 === 0) {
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
