import { Link } from 'react-router-dom';
import { BrandMark } from './Brand';
import { useAuth } from '../contexts/AuthContext';
import { useAuction } from '../contexts/AuctionContext';
import { canViewPublicAuction } from '../lib/access';

export function Footer() {
  const { viewer } = useAuth();
  const { state } = useAuction();
  const canAccessPublic = canViewPublicAuction(viewer, state?.auction);
  return (
    <footer className="mt-20 border-t border-[#D7D7D7]/10 bg-[#14110F]/75">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <BrandMark />
          <p className="mt-3 max-w-sm text-xs leading-relaxed text-[#D7D7D7]/55">GITAM Vizag's campus VALORANT player auction by Esports Club VSP at KRC. Register with your GITAM mail, watch the draft live, and see who lands where.</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold text-[#D7D7D7]/65">
          {canAccessPublic && (
            <>
              <Link to="/live" className="hover:text-[#F28316]">Live Auction</Link>
              <Link to="/teams" className="hover:text-[#F28316]">Teams</Link>
              <Link to="/players" className="hover:text-[#F28316]">Players</Link>
              <Link to="/results" className="hover:text-[#F28316]">Results</Link>
            </>
          )}
          <Link to="/login" className="hover:text-[#F28316]">Leader Login</Link>
        </div>
      </div>
      <div className="border-t border-[#D7D7D7]/[0.07] px-4 py-4 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-[#D7D7D7]/45">© 2026 GITAM Vizag Valorant Auction · Esports Club VSP · KRC</div>
    </footer>
  );
}
