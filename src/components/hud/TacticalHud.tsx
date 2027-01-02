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
      className={cn(pageStyles.tradingRoleBadge, isSm && '!h-6 !w-6')}
      title={ROLE_LABELS[role]}
    >
      <svg viewBox="0 0 24 24" className={isSm ? 'h-3.5 w-3.5' : 'h-5 w-5'} fill="currentColor" aria-hidden="true">
        {role === 'duelist' && (
          <>
            <path d="M12 2L19.5 14.2L15.4 14.2L12 8.4L8.6 14.2L4.5 14.2L12 2Z" />
            <path d="M12 12.2L15.2 17.6L12 22L8.8 17.6L12 12.2Z" />
          </>
        )}
        {role === 'controller' && (
          <>
            <path d="M12 2.5C6.75 2.5 2.5 6.75 2.5 12c0 2.08.67 4.01 1.8 5.58l2.15-2.15A6.5 6.5 0 0 1 15.43 6.45l2.15-2.15A9.45 9.45 0 0 0 12 2.5Z" />
            <path d="M19.7 6.42l-2.15 2.15a6.5 6.5 0 0 1-8.98 8.98l-2.15 2.15A9.45 9.45 0 0 0 12 21.5c5.25 0 9.5-4.25 9.5-9.5 0-2.08-.67-4.01-1.8-5.58Z" />
            <circle cx="12" cy="12" r="2.2" />
          </>
        )}
        {role === 'initiator' && (
          <>
            <path d="M12 2L16.4 8.4H13.4V15.4L17 19L15 21L12 18L9 21L7 19L10.6 15.4V8.4H7.6L12 2Z" />
            <path d="M3.6 9.6L6.8 12.8L5.1 14.5L1.9 11.3L3.6 9.6Z" />
            <path d="M20.4 9.6L22.1 11.3L18.9 14.5L17.2 12.8L20.4 9.6Z" />
          </>
        )}
        {role === 'sentinel' && (
          <>
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M12 2.2L20 5.4V11.8C20 16.7 16.5 20.5 12 22C7.5 20.5 4 16.7 4 11.8V5.4L12 2.2ZM12 4.8L6.5 7V11.7C6.5 15.2 8.9 18 12 19.3C15.1 18 17.5 15.2 17.5 11.7V7L12 4.8Z"
            />
            <path d="M11.1 7.4H12.9V16.6H11.1V7.4Z" />
            <path d="M8.6 10.6H15.4V12.4H8.6V10.6Z" />
          </>
        )}
        {role === 'flex' && (
          <path d="M12 2.5L14.6 9.4L21.5 12L14.6 14.6L12 21.5L9.4 14.6L2.5 12L9.4 9.4L12 2.5Z" />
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
