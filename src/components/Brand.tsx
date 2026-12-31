import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { initials, avatarGradient, resolveImageUrl } from '../lib/format';
import type { Team } from '../types';

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="group flex items-center gap-2.5" aria-label="GITAM Vizag Valorant Auction home">
      <img
        src="/esports-club-logo.png"
        alt=""
        width={1000}
        height={619}
        draggable={false}
        className="h-11 w-auto shrink-0 select-none object-contain transition-transform duration-300 group-hover:scale-105 sm:h-12"
      />
      {!compact && (
        <span className="leading-none">
          <span className="block font-pixel text-[11px] uppercase tracking-[0.12em] text-[#D7D7D7]">VALORANT</span>
          <span className="mt-1 block text-[9px] font-extrabold uppercase tracking-[0.22em] text-[#D7D7D7]/60">Auction League</span>
        </span>
      )}
    </Link>
  );
}

export function PlayerAvatar({ name, photoUrl, size = 'md', role }: { name: string; photoUrl?: string | null; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; role?: string }) {
  const dims = { xs: 'h-8 w-8 text-[10px]', sm: 'h-10 w-10 text-xs', md: 'h-14 w-14 text-sm', lg: 'h-20 w-20 text-lg', xl: 'h-32 w-32 text-2xl' }[size];
  const [a, b] = avatarGradient(name + (role || ''));
  const resolved = resolveImageUrl(photoUrl);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [resolved]);
  if (resolved && !failed) {
    return <img src={resolved} alt={name} onError={() => setFailed(true)} className={`${dims} shrink-0 rounded-2xl border border-[#D7D7D7]/15 object-cover object-top`} loading="lazy" />;
  }
  return (
    <span
      className={`${dims} relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#D7D7D7]/15 font-black tracking-tight text-[#D7D7D7] shadow-inner`}
      style={{ background: `linear-gradient(140deg, ${a}, ${b})` }}
      aria-hidden="true"
    >
      <span className="absolute inset-0 opacity-25" style={{ backgroundImage: 'radial-gradient(rgba(215,215,215,0.5) 0.6px, transparent 0.6px)', backgroundSize: '7px 7px' }} />
      <span className="relative">{initials(name)}</span>
    </span>
  );
}

export function TeamLogo({ team, size = 'md' }: { team?: Pick<Team, 'name' | 'short_name' | 'primary_color' | 'secondary_color' | 'logo_url'> | null; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' }) {
  const dims = { xs: 'h-7 w-7 text-[8px] rounded-lg', sm: 'h-9 w-9 text-[9px] rounded-xl', md: 'h-11 w-11 text-[10px] rounded-xl', lg: 'h-14 w-14 text-xs rounded-2xl', xl: 'h-20 w-20 text-sm rounded-2xl' }[size];
  if (!team) return <span className={`${dims} flex shrink-0 items-center justify-center border border-[#D7D7D7]/15 bg-[#26211F] text-[#D7D7D7]/50`}>—</span>;
  if (team.logo_url) return <img src={team.logo_url} alt={team.name} loading="lazy" decoding="async" className={`${dims} shrink-0 border border-[#D7D7D7]/15 bg-[#26211F] object-contain p-1`} />;
  return (
    <span
      className={`${dims} relative flex shrink-0 items-center justify-center overflow-hidden border font-pixel font-bold uppercase tracking-tight shadow-[0_6px_18px_rgba(20,17,15,0.45)]`}
      style={{ backgroundColor: team.primary_color, color: team.secondary_color, borderColor: 'rgba(215,215,215,0.22)' }}
      aria-hidden="true"
    >
      <span className="absolute inset-0 opacity-20" style={{ background: 'linear-gradient(135deg, rgba(215,215,215,0.5), transparent 55%)' }} />
      <span className="relative">{team.short_name.slice(0, 3)}</span>
    </span>
  );
}
