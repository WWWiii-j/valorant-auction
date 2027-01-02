import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LogIn, LayoutDashboard, LogOut, Radio } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useAuction } from '../contexts/AuctionContext';
import { cn } from '../lib/format';
import { canViewPublicAuction } from '../lib/access';
import { scrollToTop } from '../lib/smoothScroll';

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/live', label: 'Live Auction' },
  { to: '/teams', label: 'Teams' },
  { to: '/players', label: 'Players' },
  { to: '/results', label: 'Results' },
];

const linkFocus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F28316] focus-visible:ring-offset-4 focus-visible:ring-offset-[#14110F]';

function NavBrand() {
  return (
    <Link
      to="/"
      onClick={() => scrollToTop()}
      className={cn('group flex min-w-0 items-center justify-self-start gap-2 rounded-sm sm:gap-2.5', linkFocus)}
      aria-label="GITAM Vizag Valorant Auction home"
    >
      <img
        src="/esports-club-logo.png"
        alt=""
        width={1000}
        height={619}
        draggable={false}
        className="h-10 w-auto shrink-0 select-none object-contain sm:h-11 lg:h-12"
      />
      <span className="min-w-0 leading-none">
        <span className="block whitespace-nowrap font-pixel text-[18px] uppercase leading-none tracking-[0.1em] text-[#D7D7D7] sm:text-[20px] lg:text-[22px]">VALORANT</span>
        <span className="mt-1 block whitespace-nowrap text-[9px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">Auction League</span>
      </span>
    </Link>
  );
}

function LiveDot({ className }: { className?: string }) {
  return <span className={cn('live-dot shrink-0', className)} aria-hidden="true" />;
}

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastScrollY = useRef(0);
  const { viewer, loading: authLoading, signOut } = useAuth();
  const { state } = useAuction();
  const isLive = state?.auction?.status === 'live';
  const canAccessPublic = canViewPublicAuction(viewer, state?.auction);
  const visibleLinks = canAccessPublic ? links : links.filter((l) => l.to === '/');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setOpen(false);
    setHidden(false);
    lastScrollY.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [location.pathname]);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    let rafId = 0;

    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const currentY = Math.max(0, window.scrollY);
        const delta = currentY - lastScrollY.current;

        if (open || currentY <= 72) {
          setHidden(false);
        } else if (delta > 6) {
          setHidden(true);
        } else if (delta < -6) {
          setHidden(false);
        }

        lastScrollY.current = currentY;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full transition-transform duration-300 ease-out will-change-transform',
        hidden && !open ? '-translate-y-[calc(100%+10px)] pointer-events-none' : 'translate-y-0',
      )}
    >
      <div className="relative z-10 w-full bg-[#14110F]">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 sm:px-6 lg:h-[72px] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-4 lg:px-8 xl:gap-6">
          <NavBrand />

          <nav aria-label="Primary" className="hidden items-center justify-center gap-0.5 lg:flex">
            {visibleLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) => cn(
                  'relative inline-flex items-center gap-2 whitespace-nowrap px-2 py-2 font-pixel text-[18px] uppercase leading-none tracking-[0.08em] transition-colors xl:px-3',
                  linkFocus,
                  isActive ? 'text-[#D7D7D7]' : 'text-[#D7D7D7]/60 hover:text-[#D7D7D7]',
                )}
              >
                {({ isActive }) => (
                  <>
                    {link.to === '/live' && isLive && <LiveDot />}
                    <span>{link.label}</span>
                    {link.to === '/live' && isLive && <span className="sr-only"> live now</span>}
                    {isActive && (
                      <span aria-hidden="true" className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] -skew-x-12 bg-[#F28316]" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center justify-end justify-self-end gap-2 lg:flex">
            {authLoading && !viewer ? (
              <span
                aria-hidden="true"
                className="nav-cut-button inline-flex h-10 w-[108px] shrink-0 bg-[#26211F]/70"
              />
            ) : viewer ? (
              <>
                {(viewer.role === 'admin' || canAccessPublic) && (
                  <Link
                    to={viewer.role === 'admin' ? '/admin' : '/live'}
                    className={cn(
                      'nav-cut-button inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap bg-[#E15F03] px-4 text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#14110F] transition-colors hover:bg-[#F28316]',
                      linkFocus,
                    )}
                  >
                    {viewer.role === 'admin' ? <LayoutDashboard size={14} /> : <Radio size={14} />}
                    {viewer.role === 'admin' ? 'Admin Console' : 'Leader Desk'}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => { void handleSignOut(); }}
                  className={cn(
                    'nav-cut-button inline-flex h-10 w-10 shrink-0 items-center justify-center bg-[#26211F] text-[#D7D7D7]/75 transition-colors hover:bg-[#E15F03]/20 hover:text-[#F28316]',
                    linkFocus,
                  )}
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut size={15} />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className={cn(
                  'nav-cut-button inline-flex h-10 min-w-[108px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap bg-[#E15F03] px-4 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#14110F] transition-colors hover:bg-[#F28316]',
                  linkFocus,
                )}
              >
                <LogIn size={14} /> Sign In
              </Link>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 lg:hidden">
            {isLive && canAccessPublic && (
              <Link
                to="/live"
                className={cn('inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-1 font-pixel text-[15px] uppercase leading-none tracking-[0.12em] text-[#F28316] transition-colors hover:text-[#D7D7D7]', linkFocus)}
                aria-label="Live Auction, live now"
              >
                <LiveDot />
                <span>Live</span>
              </Link>
            )}
            <span className="nav-cut-frame">
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className={cn('nav-cut-button flex h-11 w-11 items-center justify-center bg-[#26211F] text-[#D7D7D7] transition-colors hover:bg-[#E15F03]/20 hover:text-[#F28316]', linkFocus)}
                aria-label="Toggle menu"
                aria-expanded={open}
                aria-controls="mobile-nav-menu"
              >
                {open ? <X size={18} /> : <Menu size={18} />}
              </button>
            </span>
          </div>
        </div>
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[#E15F03]" />
        <span aria-hidden="true" className="nav-notch pointer-events-none absolute left-1/2 top-full h-2 w-16 -translate-x-1/2 bg-[#E15F03]" />
      </div>

      {open && (
        <div id="mobile-nav-menu" className="relative w-full bg-[#14110F] px-4 pb-5 pt-4 sm:px-6 lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {visibleLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) => cn(
                  'relative flex items-center gap-2.5 whitespace-nowrap px-1 py-3 font-pixel text-[20px] uppercase leading-none tracking-[0.08em] transition-colors',
                  linkFocus,
                  isActive ? 'text-[#D7D7D7]' : 'text-[#D7D7D7]/60 hover:text-[#D7D7D7]',
                )}
              >
                {({ isActive }) => (
                  <>
                    {link.to === '/live' && isLive && <LiveDot />}
                    <span>{link.label}</span>
                    {link.to === '/live' && isLive && <span className="sr-only"> live now</span>}
                    {isActive && (
                      <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 h-[2px] w-10 -skew-x-12 bg-[#F28316]" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="mt-3 flex flex-col gap-2.5 border-t border-[#D7D7D7]/10 pt-4">
            {viewer ? (
              <>
                {(viewer.role === 'admin' || canAccessPublic) && (
                  <span className="nav-cut-frame nav-cut-frame-brand w-full">
                    <Link
                      to={viewer.role === 'admin' ? '/admin' : '/live'}
                      className={cn('nav-cut-button flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap bg-[#E15F03] px-4 text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#14110F] transition-colors hover:bg-[#F28316]', linkFocus)}
                    >
                      {viewer.role === 'admin' ? <LayoutDashboard size={15} /> : <Radio size={15} />}
                      {viewer.role === 'admin' ? 'Admin Console' : 'Leader Desk'}
                    </Link>
                  </span>
                )}
                <span className="nav-cut-frame w-full">
                  <button
                    type="button"
                    onClick={() => { void handleSignOut(); }}
                    className={cn('nav-cut-button flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap bg-[#26211F] px-4 text-[11px] font-bold uppercase tracking-[0.06em] text-[#D7D7D7] transition-colors hover:bg-[#E15F03]/15 hover:text-[#F28316]', linkFocus)}
                    aria-label="Sign out"
                  >
                    <LogOut size={15} /> Sign out
                  </button>
                </span>
              </>
            ) : (
              <span className="nav-cut-frame nav-cut-frame-brand w-full">
                <Link
                  to="/login"
                  className={cn('nav-cut-button flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap bg-[#E15F03] px-4 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#14110F] transition-colors hover:bg-[#F28316]', linkFocus)}
                >
                  <LogIn size={15} /> Sign In
                </Link>
              </span>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
