import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Shield, X } from 'lucide-react';
import { TeamLogo } from '../Brand';
import { BroadcastAvatar } from './TacticalHud';
import pageStyles from './HudPages.module.css';
import { ROLE_LABELS, type Auction, type AuctionPlayerView, type PoolStatus, type PublicLeader, type Team } from '../../types';
import { cn, displayIgn, formatMoney } from '../../lib/format';
import { parseRank } from '../../lib/ranks';
import { isValidTrackerUrl, normalizeTrackerUrl } from '../../lib/tracker';
import { lockSmoothScroll } from '../../lib/smoothScroll';

function statusChipClass(status: PoolStatus): string {
  if (status === 'active') return cn(pageStyles.chip, pageStyles.chipRed);
  if (status === 'sold') return cn(pageStyles.chip, pageStyles.chipSold);
  if (status === 'unsold') return cn(pageStyles.chip, pageStyles.chipUnsold);
  return pageStyles.chip;
}

export function BroadcastTrackerLink({
  url,
  onClick,
}: {
  url?: string | null;
  onClick?: (e: React.MouseEvent) => void;
}) {
  const href = normalizeTrackerUrl(url);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      data-cursor="blade"
      className={pageStyles.trackerBtn}
    >
      View Tracker <ExternalLink size={11} />
    </a>
  );
}

function BroadcastModal({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const unlockScroll = lockSmoothScroll();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
      unlockScroll();
    };
  }, [open]);

  if (!open) return null;

  const content = (
    <div className={pageStyles.modalBackdrop} role="dialog" aria-modal="true" aria-label={title} data-lenis-prevent>
      <button type="button" aria-label="Close dialog" onClick={onClose} className={pageStyles.modalScrim} />
      <div className={pageStyles.modalPanel}>
        <div className={pageStyles.modalHeader}>
          <div className="min-w-0">
            <h2 className={pageStyles.modalTitle}>{title}</h2>
            {subtitle && <p className={pageStyles.modalSubtitle}>{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className={pageStyles.modalClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className={pageStyles.modalBody} data-lenis-prevent>{children}</div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

export function PlayerDetailModal({
  entry,
  auction,
  team,
  captain = false,
  photoUrl,
  onClose,
}: {
  entry: AuctionPlayerView | null;
  auction?: Auction | null;
  team?: Team | null;
  captain?: boolean;
  photoUrl?: string | null;
  onClose: () => void;
}) {
  const rank = entry ? parseRank(entry.player.rank) : null;

  return (
    <BroadcastModal
      open={Boolean(entry)}
      onClose={onClose}
      title={entry ? displayIgn(entry.player.ign) : 'Player'}
      subtitle={entry ? entry.player.full_name : undefined}
    >
      {entry && (
        <div className="space-y-5">
          <div className="flex items-start gap-4">
            <BroadcastAvatar
              name={displayIgn(entry.player.ign)}
              photoUrl={photoUrl ?? entry.player.photo_url}
              large
            />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {captain && (
                  <span className={cn(pageStyles.chip, pageStyles.chipRed)}>
                    <Shield size={10} /> Captain
                  </span>
                )}
                <span className={statusChipClass(entry.pool_status)}>{entry.pool_status}</span>
                <span className={pageStyles.chip}>{ROLE_LABELS[entry.player.role]}</span>
                {entry.player.secondary_role && (
                  <span className={pageStyles.chip}>Secondary: {ROLE_LABELS[entry.player.secondary_role]}</span>
                )}
                <span className={pageStyles.chip}>
                  {rank?.iconPath && (
                    <img src={rank.iconPath} alt={rank.label} className="h-3.5 w-3.5 object-contain" />
                  )}
                  {entry.player.rank}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#8a949e]">
                {entry.player.bio || 'No scouting notes yet.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className={pageStyles.modalTile}>
              <div className={pageStyles.figLabel}>Base price</div>
              <div className="mt-1.5 text-lg font-extrabold tabular-nums text-[#ece8e1]">
                {formatMoney(entry.base_price, auction ?? undefined)}
              </div>
            </div>
            <div className={pageStyles.modalTile}>
              <div className={pageStyles.figLabel}>Queue position</div>
              <div className="mt-1.5 text-lg font-extrabold tabular-nums text-[#ece8e1]">
                #{String(entry.lot_order).padStart(2, '0')}
              </div>
            </div>
          </div>

          <div className={cn(pageStyles.modalSection, 'space-y-3')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#ece8e1]">Valorant Profile</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {entry.player.peak_rank && (
                  <span className={pageStyles.chip}>Peak: {entry.player.peak_rank}</span>
                )}
                {entry.player.kd != null && (
                  <span className={pageStyles.chip}>{entry.player.kd.toFixed(2)} K/D</span>
                )}
                {entry.player.main_agents?.map((a) => (
                  <span key={a} className={pageStyles.chip}>{a}</span>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <BroadcastTrackerLink url={entry.player.tracker_url} />
              {!isValidTrackerUrl(entry.player.tracker_url) && (
                <span className="text-xs text-[#8a949e]">No Tracker.gg profile linked.</span>
              )}
            </div>
          </div>

          {entry.pool_status === 'sold' && team && (
            <div className={cn(pageStyles.modalSigned, 'flex items-center justify-between gap-3')}>
              <div className="flex items-center gap-3">
                <TeamLogo team={team} size="md" />
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#22c55e]">Signed by</div>
                  <div className="font-bold text-[#ece8e1]">{team.name}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#22c55e]">Fee</div>
                <div className="text-base font-extrabold tabular-nums text-[#ece8e1]">
                  {formatMoney(entry.sale_price, auction ?? undefined)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </BroadcastModal>
  );
}

export function CaptainDetailModal({
  leader,
  team,
  onClose,
}: {
  leader: PublicLeader | null;
  team?: Team | null;
  onClose: () => void;
}) {
  const rank = leader?.rank ? parseRank(leader.rank) : null;
  const heading = displayIgn(leader?.ign) || leader?.display_name || 'Captain';
  const subtitle = leader?.ign ? leader.display_name : (team ? `${team.name} · Team Captain` : 'Team Captain');

  return (
    <BroadcastModal
      open={Boolean(leader)}
      onClose={onClose}
      title={heading}
      subtitle={subtitle}
    >
      {leader && team && (
        <div className="space-y-5">
          <div className="flex items-start gap-4">
            <BroadcastAvatar
              name={displayIgn(leader.ign) || leader.display_name}
              photoUrl={leader.photo_url}
              large
            />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={cn(pageStyles.chip, pageStyles.chipRed)}>
                  <Shield size={10} /> Captain
                </span>
                {leader.role && (
                  <span className={pageStyles.chip}>{ROLE_LABELS[leader.role]}</span>
                )}
                {leader.secondary_role && (
                  <span className={pageStyles.chip}>Secondary: {ROLE_LABELS[leader.secondary_role]}</span>
                )}
                {rank && (
                  <span className={pageStyles.chip}>
                    {rank.iconPath && (
                      <img src={rank.iconPath} alt={rank.label} className="h-3.5 w-3.5 object-contain" />
                    )}
                    {leader.rank}
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-[#8a949e]">
                {leader.bio || `Leads bidding and roster decisions for ${team.name}.`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className={pageStyles.modalTile}>
              <div className={pageStyles.figLabel}>K/D</div>
              <div className="mt-1.5 text-lg font-extrabold tabular-nums text-[#ece8e1]">
                {leader.kd != null ? leader.kd.toFixed(2) : '—'}
              </div>
            </div>
            <div className={pageStyles.modalTile}>
              <div className={pageStyles.figLabel}>Current rank</div>
              <div className="mt-1.5 inline-flex items-center gap-1.5 text-lg font-extrabold text-[#ece8e1]">
                {rank?.iconPath && (
                  <img src={rank.iconPath} alt="" className="h-5 w-5 object-contain" />
                )}
                {leader.rank || '—'}
              </div>
            </div>
          </div>

          <div className={cn(pageStyles.modalSection, 'space-y-3')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#ece8e1]">Valorant Profile</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {leader.peak_rank && (
                  <span className={pageStyles.chip}>Peak: {leader.peak_rank}</span>
                )}
                {leader.kd != null && (
                  <span className={pageStyles.chip}>{leader.kd.toFixed(2)} K/D</span>
                )}
                {leader.main_agents?.map((a) => (
                  <span key={a} className={pageStyles.chip}>{a}</span>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <BroadcastTrackerLink url={leader.tracker_url} />
              {!isValidTrackerUrl(leader.tracker_url) && (
                <span className="text-xs text-[#8a949e]">No Tracker.gg profile linked.</span>
              )}
            </div>
          </div>

          <div className={cn(pageStyles.modalCaptain, 'flex items-center justify-between gap-3')}>
            <div className="flex items-center gap-3">
              <TeamLogo team={team} size="md" />
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#ff4655]">Franchise Captain</div>
                <div className="font-bold text-[#ece8e1]">{team.name}</div>
              </div>
            </div>
            <div className="text-sm font-extrabold uppercase tracking-[0.1em] text-[#a8b2bd]">
              {team.short_name}
            </div>
          </div>
        </div>
      )}
    </BroadcastModal>
  );
}
