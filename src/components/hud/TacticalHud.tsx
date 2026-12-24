import type { ReactNode } from 'react';
import pageStyles from './HudPages.module.css';
import { cn, initials } from '../../lib/format';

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
  return (
    <div className={cn(pageStyles.avatarBox, large && pageStyles.avatarBoxLarge)}>
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          decoding="async"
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
