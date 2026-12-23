import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  KeyRound, LogOut, Radio, ReceiptText, Settings, ShieldAlert, Users, UserCog, Wallet,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { setServerNow } from '../lib/serverClock';
import type { AdminState } from '../types';
import { LoadingBlock, SectionTitle, StatusPill } from '../components/common';
import LiveControlTab from '../components/admin/LiveControlTab';
import PlayersTab from '../components/admin/PlayersTab';
import TeamsTab from '../components/admin/TeamsTab';
import LeadersTab from '../components/admin/LeadersTab';
import LedgerTab from '../components/admin/LedgerTab';
import SettingsTab from '../components/admin/SettingsTab';

type AdminTab = 'control' | 'players' | 'teams' | 'leaders' | 'ledger' | 'settings';

const TABS: { key: AdminTab; label: string; icon: typeof Radio }[] = [
  { key: 'control', label: 'Live Control', icon: Radio },
  { key: 'players', label: 'Players & Pool', icon: Users },
  { key: 'teams', label: 'Teams & Budgets', icon: Wallet },
  { key: 'leaders', label: 'Leaders', icon: UserCog },
  { key: 'ledger', label: 'Bids & Ledger', icon: ReceiptText },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export default function AdminPage() {
  const { viewer, loading: authLoading, service, signOut } = useAuth();
  const isAdmin = viewer?.role === 'admin';
  const [tab, setTab] = useState<AdminTab>('control');
  const [state, setState] = useState<AdminState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const queued = useRef(false);
  const isLiveRef = useRef(false);
  isLiveRef.current = state?.auction?.status === 'live';

  const refresh = useCallback(async () => {
    if (inFlight.current) { queued.current = true; return; }
    inFlight.current = true;
    try {
      const next = await service.getAdminState();
      setServerNow(next.server_now);
      setState(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load admin console.');
    } finally {
      inFlight.current = false;
      setLoading(false);
      if (queued.current) { queued.current = false; window.setTimeout(() => { void refresh(); }, 80); }
    }
  }, [service]);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    void refresh();
    const off = service.subscribe(() => { void refresh(); });
    let tickCount = 0;
    const poll = service.mode === 'supabase'
      ? window.setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        tickCount += 1;
        if (!isLiveRef.current && tickCount % 3 !== 0) return;
        void refresh();
      }, 2500)
      : null;
    return () => { off(); if (poll) window.clearInterval(poll); };
  }, [isAdmin, service, refresh]);

  if (authLoading) return <LoadingBlock label="Checking access…" />;

  if (!isAdmin) {
    return (
      <div className="page-enter mx-auto flex min-h-[65vh] max-w-lg items-center px-4 py-14">
        <div className="glass w-full rounded-[2rem] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E15F03]/30 bg-[#E15F03]/10 text-[#F28316]">
            <ShieldAlert size={24} />
          </div>
          <h1 className="mt-5 font-pixel text-xl uppercase text-[#D7D7D7]">Admin Access Required</h1>
          <p className="mt-2 text-sm text-[#D7D7D7]/65">
            You'll need the Auction Admin account to run lots and manage players, teams, leaders, budgets and settings.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link to="/login" state={{ from: '/admin' }} className="btn-primary">
              <KeyRound size={15} /> Admin Sign In
            </Link>
            <Link to="/live" className="btn-ghost">Back to Live Room</Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading && !state?.auction) return <LoadingBlock label="Loading admin console…" />;
  if (!state?.auction) {
    return (
      <div className="page-enter mx-auto max-w-lg px-4 py-16 text-center">
        <div className="glass rounded-3xl p-8">
          <div className="font-pixel text-sm uppercase text-[#E15F03]">Admin Console Error</div>
          <p className="mt-2 text-sm text-[#D7D7D7]/70">{error || 'Could not load auction data.'}</p>
          <button type="button" className="btn-primary mt-5" onClick={() => { void refresh(); }}>Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <SectionTitle
        eyebrow="Auction Desk"
        title="Admin Console"
        subtitle="Run the auction and manage players, teams, leaders, money and rules."
        right={
          <div className="flex items-center gap-2">
            <StatusPill status={state.auction.status} />
            <Link to="/live" className="btn-ghost !min-h-10 !px-4 !text-[11px]">
              <Radio size={14} /> Open Live Room
            </Link>
            <button type="button" className="btn-danger !min-h-10 !px-4 !text-[11px]" onClick={() => { void signOut(); }}>
              <LogOut size={14} /> Lock / Sign Out
            </button>
          </div>
        }
      />

      {error && (
        <div className="mt-5 rounded-2xl border border-[#E15F03]/45 bg-[#E15F03]/15 px-4 py-3 text-xs text-[#E15F03]">{error}</div>
      )}

      {/* Navigation Tabs */}
      <div className="no-scrollbar mt-7 flex gap-2 overflow-x-auto pb-1">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
              tab === key
                ? 'border-[#E15F03] bg-[#E15F03] text-[#14110F]'
                : 'border-[#D7D7D7]/15 bg-[#26211F]/55 text-[#D7D7D7]/80 hover:bg-[#26211F]/80'
            }`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="mt-6">
        {tab === 'control' && <LiveControlTab state={state} service={service} refresh={refresh} />}
        {tab === 'players' && <PlayersTab state={state} service={service} refresh={refresh} />}
        {tab === 'teams' && <TeamsTab state={state} service={service} refresh={refresh} />}
        {tab === 'leaders' && <LeadersTab state={state} service={service} refresh={refresh} />}
        {tab === 'ledger' && <LedgerTab state={state} service={service} refresh={refresh} />}
        {tab === 'settings' && <SettingsTab state={state} service={service} refresh={refresh} />}
      </div>
    </div>
  );
}
