import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { MotionConfig } from 'motion/react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { TacticalBackground } from './components/TacticalBackground';
import { SmoothScroll } from './components/SmoothScroll';
import { CursorProvider } from './components/TacticalCursor';
import { LoadingBlock } from './components/common';
import { useAuth } from './contexts/AuthContext';
import { useAuction } from './contexts/AuctionContext';
import { canViewPublicAuction } from './lib/access';
import { scrollToTop } from './lib/smoothScroll';
import LandingPage from './pages/LandingPage';

function lazyWithRetry(loader: () => Promise<{ default: ComponentType }>) {
  return lazy(async () => {
    try {
      return await loader();
    } catch (err) {
      const key = 'vca:chunk-reload';
      if (typeof window !== 'undefined' && !window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, '1');
        window.location.reload();
      }
      throw err;
    }
  });
}

const LiveAuctionPage = lazyWithRetry(() => import('./pages/LiveAuctionPage'));
const TeamsPage = lazyWithRetry(() => import('./pages/TeamsPage'));
const PlayersPage = lazyWithRetry(() => import('./pages/PlayersPage'));
const ResultsPage = lazyWithRetry(() => import('./pages/ResultsPage'));
const LoginPage = lazyWithRetry(() => import('./pages/LoginPage'));
const AdminPage = lazyWithRetry(() => import('./pages/AdminPage'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    scrollToTop();
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <div className="font-pixel text-[10px] uppercase tracking-[0.2em] text-[#F28316]">404</div>
      <h1 className="mt-3 font-pixel text-xl uppercase text-[#D7D7D7]">Room not found</h1>
      <p className="mt-3 text-sm text-[#D7D7D7]/65">There's nothing here. Head back home or jump into the auction.</p>
      <div className="mt-6 flex gap-3">
        <Link to="/" className="btn-primary">Back to home</Link>
        <Link to="/live" className="btn-ghost">Live auction</Link>
      </div>
    </div>
  );
}

function PublicLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return (
    <>
      <TacticalBackground />
      <div className="flex min-h-dvh flex-col">
        <Navbar />
        <main className="flex-1">
          <div key={location.pathname} className="valo-route-transition">
            <Suspense fallback={<LoadingBlock label="Loading…" />}>
              {children}
            </Suspense>
          </div>
        </main>
        <Footer />
      </div>
    </>
  );
}

function RequirePublicOrAuth({ children }: { children: React.ReactNode }) {
  const { viewer, loading: authLoading } = useAuth();
  const { state, loading: auctionLoading } = useAuction();
  const location = useLocation();
  if (authLoading || auctionLoading) return <LoadingBlock label="Checking access…" />;
  if (!canViewPublicAuction(viewer, state?.auction)) {
    return (
      <div className="page-enter mx-auto flex min-h-[65vh] max-w-lg items-center px-4 py-14">
        <div className="glass w-full rounded-[2rem] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E15F03]/30 bg-[#E15F03]/10 text-[#F28316]">
            <ShieldAlert size={24} />
          </div>
          <h1 className="mt-5 font-pixel text-xl uppercase text-[#D7D7D7]">Access Restricted</h1>
          <p className="mt-2 text-sm text-[#D7D7D7]/65">
            Viewing the live auction, teams, and players is currently turned off by the admin.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {!viewer && (
              <Link to="/login" state={{ from: `${location.pathname}${location.search}` }} className="btn-primary">
                <KeyRound size={15} /> Sign In
              </Link>
            )}
            <Link to="/" className="btn-ghost">Back to Home</Link>
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="never">
      <CursorProvider>
        <SmoothScroll />
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<PublicLayout><LandingPage /></PublicLayout>} />
          <Route path="/live" element={<PublicLayout><RequirePublicOrAuth><LiveAuctionPage /></RequirePublicOrAuth></PublicLayout>} />
          <Route path="/teams" element={<PublicLayout><RequirePublicOrAuth><TeamsPage /></RequirePublicOrAuth></PublicLayout>} />
          <Route path="/players" element={<PublicLayout><RequirePublicOrAuth><PlayersPage /></RequirePublicOrAuth></PublicLayout>} />
          <Route path="/results" element={<PublicLayout><RequirePublicOrAuth><ResultsPage /></RequirePublicOrAuth></PublicLayout>} />
          <Route path="/login" element={<PublicLayout><LoginPage /></PublicLayout>} />
          <Route path="/admin" element={<PublicLayout><AdminPage /></PublicLayout>} />
          <Route path="*" element={<PublicLayout><NotFoundPage /></PublicLayout>} />
        </Routes>
      </CursorProvider>
    </MotionConfig>
  );
}
