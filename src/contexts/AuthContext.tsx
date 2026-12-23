import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppService } from '../lib/service';
import type { Viewer } from '../types';

interface AuthValue {
  viewer: Viewer | null;
  loading: boolean;
  service: AppService;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

function sameViewer(a: Viewer | null, b: Viewer | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.id === b.id
    && a.email === b.email
    && a.display_name === b.display_name
    && a.role === b.role
    && a.leader_id === b.leader_id
    && a.team_id === b.team_id
    && a.team_name === b.team_name
    && a.status === b.status;
}

export function AuthProvider({ service, children }: { service: AppService; children: ReactNode }) {
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await service.getViewer();
      setViewer((prev) => (sameViewer(prev, next) ? prev : next));
    } catch {
      setViewer(null);
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    void refresh();
    const offAuth = service.onAuthChange(() => { void refresh(); });
    const offState = service.subscribe(() => { void refresh(); });
    return () => { offAuth(); offState(); };
  }, [service, refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    await service.signIn(email, password);
    await refresh();
  }, [service, refresh]);

  const signOut = useCallback(async () => {
    await service.signOut();
    setViewer(null);
  }, [service]);

  const value = useMemo(() => ({ viewer, loading, service, signIn, signOut, refresh }), [viewer, loading, service, signIn, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
