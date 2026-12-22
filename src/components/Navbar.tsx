import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LogIn, LayoutDashboard, LogOut, Radio } from 'lucide-react';
import { BrandMark } from './Brand';
import { CursorSelector } from './TacticalCursor';
import { useAuth } from '../contexts/AuthContext';
import { useAuction } from '../contexts/AuctionContext';
import { cn } from '../lib/format';

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/live', label: 'Live Auction' },
  { to: '/teams', label: 'Teams' },
  { to: '/players', label: 'Players' },
  { to: '/results', label: 'Results' },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { viewer, signOut } = useAuth();
  const { state } = useAuction();
  const isLive = state?.auction?.status === 'live';
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <header className={cn('sticky top-0 z-50 transition-all duration-300', scrolled || open ? 'border-b border-[#D7D7D7]/10 bg-[#14110F]/92 backdrop-blur-xl' : 'bg-transparent')}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <BrandMark />
        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end}
              className={({ isActive }) => cn('rounded-full px-3.5 py-2 text-xs font-semibold transition-colors', isActive ? 'bg-[#26211F] text-[#F28316]' : 'text-[#D7D7D7]/70 hover:bg-[#26211F]/60 hover:text-[#D7D7D7]')}>
              {link.label}
              {link.to === '/live' && isLive && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#F28316] align-middle" />}
            </NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <CursorSelector />
          {viewer ? (
            <>
              <Link to={viewer.role === 'admin' ? '/admin' : '/live'} className="btn-ghost !min-h-9 !px-3.5 !text-[11px]">
                {viewer.role === 'admin' ? <LayoutDashboard size={14} /> : <Radio size={14} />}
                {viewer.role === 'admin' ? 'Admin Console' : 'Leader Desk'}
              </Link>
              <button type="button" onClick={() => { void handleSignOut(); }} className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D7D7D7]/15 bg-[#26211F] text-[#D7D7D7]/70 transition-colors hover:text-[#F28316]" aria-label="Sign out" title="Sign out"><LogOut size={14} /></button>
            </>
          ) : (
            <Link to="/login" className="btn-ghost !min-h-9 !px-4 !text-[11px]"><LogIn size={14} /> Sign In</Link>
          )}
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D7D7D7]/15 bg-[#26211F] text-[#D7D7D7] lg:hidden" aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && (
        <div className="border-t border-[#D7D7D7]/10 bg-[#14110F]/97 px-4 pb-5 pt-3 backdrop-blur-xl lg:hidden">
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end}
                className={({ isActive }) => cn('rounded-xl px-4 py-3 text-sm font-semibold', isActive ? 'bg-[#26211F] text-[#F28316]' : 'text-[#D7D7D7]/80')}>
                {link.label}
              </NavLink>
            ))}
          </div>
          <div className="mt-3 flex flex-col gap-2 border-t border-[#D7D7D7]/10 pt-3">
            {viewer ? (
              <>
                <Link to={viewer.role === 'admin' ? '/admin' : '/live'} className="btn-primary w-full">{viewer.role === 'admin' ? 'Admin Console' : 'Leader Desk'}</Link>
                <button type="button" className="btn-ghost w-full" onClick={() => { void handleSignOut(); }}><LogOut size={14} /> Sign out</button>
              </>
            ) : (
              <Link to="/login" className="btn-primary w-full"><LogIn size={14} /> Sign in</Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
