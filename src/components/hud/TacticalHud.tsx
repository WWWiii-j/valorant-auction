import { useEffect, useState, type ReactNode } from 'react';
import pageStyles from './HudPages.module.css';
import { ROLE_LABELS, ROLE_ORDER, type PlayerRole } from '../../types';
import { cn, initials, resolveImageUrl } from '../../lib/format';

export function HudCard({
  heading,
  sub,
  urgent = false,
  sold = false,
  className,
  children,
}: {
  heading?: ReactNode;
  sub?: ReactNode;
  urgent?: boolean;
  sold?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn(pageStyles.card, urgent && pageStyles.cardAccentTop, sold && pageStyles.cardAccentSold, className)}>
      {heading && (
        <div className={pageStyles.cardHeading}>
          <span>{heading}</span>
          {sub}
        </div>
      )}
      <div className={heading ? pageStyles.cardBodyPadded : undefined}>
        {children}
      </div>
    </div>
  );
}

export function HudPageShell({ children }: { children: ReactNode }) {
  return (
    <div className={pageStyles.root}>
      <div className={pageStyles.stage}>{children}</div>
    </div>
  );
}

export function BroadcastAvatar({
  name,
  photoUrl,
  large = false,
}: {
  name: string;
  photoUrl?: string | null;
  large?: boolean;
}) {
  const resolved = resolveImageUrl(photoUrl);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [resolved]);
  return (
    <div className={cn(pageStyles.avatarBox, large && pageStyles.avatarBoxLarge)}>
      {resolved && !failed ? (
        <img
          src={resolved}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={pageStyles.avatarImg}
        />
      ) : (
        <span className={pageStyles.avatarInitials} aria-hidden="true">
          {initials(name)}
        </span>
      )}
    </div>
  );
}

export function ValorantRoleBadge({ role, size = 'md' }: { role: PlayerRole; size?: 'sm' | 'md' }) {
  const isSm = size === 'sm';
  return (
    <span
      className={cn(pageStyles.tradingRoleBadge, isSm && '!h-5 !w-5')}
      title={ROLE_LABELS[role]}
    >
      <svg viewBox="0 0 24 24" className={isSm ? 'h-3 w-3' : 'h-4 w-4'} fill="currentColor" aria-hidden="true">
        {role === 'duelist' && (
          <path d="M12 2L19 14L14.5 14L12 10.2L9.5 14L5 14L12 2ZM12 13.5L15.2 21H8.8L12 13.5Z" />
        )}
        {role === 'controller' && (
          <path d="M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9Zm0 3.2a5.8 5.8 0 0 1 4.1 9.9L7.9 7.9A5.77 5.77 0 0 1 12 6.2ZM7.9 16.1a5.8 5.8 0 0 1 0-8.2l8.2 8.2a5.8 5.8 0 0 1-8.2 0Z" />
        )}
        {role === 'initiator' && (
          <path d="M13.5 3L21 10.5L18.8 12.7L15 8.9V21H12V8.9L8.2 12.7L6 10.5L13.5 3ZM4 15.5L8.5 20L6.7 21.8L2.2 17.3L4 15.5Z" />
        )}
        {role === 'sentinel' && (
          <path d="M12 2.5L20 6V12.2C20 16.9 16.6 20.8 12 22C7.4 20.8 4 16.9 4 12.2V6L12 2.5ZM12 5.4L6.8 7.7V12.2C6.8 15.4 9 18.2 12 19.3C15 18.2 17.2 15.4 17.2 12.2V7.7L12 5.4Z" />
        )}
        {role === 'flex' && (
          <path d="M12 3L14.8 9.2L21 12L14.8 14.8L12 21L9.2 14.8L3 12L9.2 9.2L12 3Z" />
        )}
      </svg>
    </span>
  );
}

export function RoleLegend({ className }: { className?: string }) {
  return (
    <div
      className={cn('mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-medium text-[#A69E98]', className)}
      aria-label="Role symbol legend"
    >
      <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#A69E98]">Roles</span>
      {ROLE_ORDER.map((role) => (
        <span key={role} className="inline-flex items-center gap-1.5 text-[#D7D7D7]">
          <ValorantRoleBadge role={role} size="sm" />
          <span>{ROLE_LABELS[role]}</span>
        </span>
      ))}
    </div>
  );
}

export function TradingCardPortrait({
  name,
  photoUrl,
}: {
  name: string;
  photoUrl?: string | null;
}) {
  const resolved = resolveImageUrl(photoUrl);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [resolved]);

  return (
    <div className={pageStyles.tradingPortraitCol}>
      {resolved && !failed ? (
        <img
          src={resolved}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={pageStyles.tradingPortraitImg}
        />
      ) : (
        <div className={pageStyles.tradingSilhouetteWrap} aria-hidden="true">
          <svg viewBox="0 0 120 160" className={pageStyles.tradingSilhouetteSvg} fill="none">
            <path
              d="M60 16C48 16 40 25 40 37C40 46 44 54 50 58V65C32 70 20 82 17 104L14 156H106L103 104C100 82 88 70 70 65V58C76 54 80 46 80 37C80 25 72 16 60 16Z"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
