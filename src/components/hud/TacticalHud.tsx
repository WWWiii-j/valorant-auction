import type { ReactNode } from 'react';
import pageStyles from './HudPages.module.css';
import { useEffect, useState } from 'react';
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
