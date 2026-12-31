import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle, ExternalLink } from 'lucide-react';
import { cn } from '../lib/format';
import { normalizeTrackerUrl } from '../lib/tracker';
import { lockSmoothScroll } from '../lib/smoothScroll';

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', variant = 'default' }: {
  open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; variant?: 'default' | 'hud';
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
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  const isHud = variant === 'hud';
  const content = (
    <div className="fixed inset-0 z-[150] flex items-end justify-center sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label={title} data-lenis-prevent>
      <button type="button" aria-label="Close dialog" onClick={onClose} className={cn('absolute inset-0 cursor-default backdrop-blur-sm', isHud ? 'bg-[#05080d]/85' : 'bg-[#14110F]/85')} />
      <div
        className={cn(
          'relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden',
          isHud
            ? 'rounded-t-md border border-[#22d3ee]/45 bg-[#0a121d] text-[#f4f7fb] shadow-[0_30px_80px_rgba(8,24,38,0.85),0_0_32px_rgba(34,211,238,0.16)] sm:rounded-md'
            : 'rounded-t-[1.75rem] border border-[#D7D7D7]/15 bg-[#26211F] shadow-[0_30px_80px_rgba(20,17,15,0.9)] sm:rounded-[1.75rem]',
          widths,
        )}
      >
        <div className={cn('flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6', isHud ? 'border-[#94afcc]/20 bg-[#0d1624]/90' : 'border-[#D7D7D7]/10')}>
          <div className="min-w-0">
            <h2 className={cn('uppercase tracking-wide', isHud ? 'text-base font-extrabold tracking-[0.08em] text-[#f4f7fb]' : 'font-pixel text-[13px] leading-relaxed text-[#D7D7D7] sm:text-sm')}>{title}</h2>
            {subtitle && <p className={cn('mt-1 text-xs leading-relaxed', isHud ? 'text-[#93a3b8]' : 'text-[#D7D7D7]/65')}>{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center border transition-colors',
              isHud
                ? 'rounded-sm border-[#94afcc]/30 bg-[#080e16] text-[#93a3b8] hover:border-[#22d3ee] hover:text-[#22d3ee]'
                : 'rounded-xl border-[#D7D7D7]/15 bg-[#14110F]/60 text-[#D7D7D7]/70 hover:bg-[#14110F] hover:text-[#F28316]',
            )}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6" data-lenis-prevent>{children}</div>
        {footer && (
          <div className={cn('flex flex-col-reverse gap-2 border-t px-5 py-4 sm:flex-row sm:justify-end sm:px-6', isHud ? 'border-[#94afcc]/20 bg-[#070c13]' : 'border-[#D7D7D7]/10 bg-[#14110F]/55')}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel = 'Confirm', danger = false, busy = false, disabled = false }: {
  open: boolean; onClose: () => void; onConfirm: () => void | Promise<void>; title: string; children: ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean; disabled?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className={danger ? 'btn-danger' : 'btn-primary'} onClick={() => { void onConfirm(); }} disabled={busy || disabled}>{busy ? 'Working…' : confirmLabel}</button>
      </>}>
      <div className="flex items-start gap-3">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', danger ? 'border-[#E15F03]/45 bg-[#E15F03]/15 text-[#F28316]' : 'border-[#D7D7D7]/15 bg-[#14110F]/60 text-[#D7D7D7]')}><AlertTriangle size={18} /></span>
        <div className="space-y-2 text-sm leading-relaxed text-[#D7D7D7]/85">{children}</div>
      </div>
    </Modal>
  );
}

export function TrackerButton({ url, onClick, className }: { url?: string | null; onClick?: (e: React.MouseEvent) => void; className?: string }) {
  const href = normalizeTrackerUrl(url);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      data-cursor="blade"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-xl border border-[#F28316]/45 bg-[#E15F03]/15 px-3 py-2 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#F28316] transition-colors hover:bg-[#E15F03]/25',
        className,
      )}
    >
      View Tracker <ExternalLink size={12} />
    </a>
  );
}

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D7D7D7]/15 bg-[#26211F]/35 px-5 py-12 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D7D7D7]/15 bg-[#14110F]/70 text-[#F28316]">{icon}</span>
      <h3 className="font-pixel text-[11px] uppercase tracking-wide text-[#D7D7D7]">{title}</h3>
      {children && <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#D7D7D7]/60">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, subtitle, right }: { eyebrow?: string; title: ReactNode; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <div className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">{eyebrow}</div>}
        <h2 className="font-pixel text-lg uppercase leading-snug tracking-tight text-[#D7D7D7] sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#D7D7D7]/65 sm:text-sm">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    live: 'border-[#F28316]/45 bg-[#E15F03]/20 text-[#F28316]',
    scheduled: 'border-[#D7D7D7]/25 bg-[#26211F] text-[#D7D7D7]',
    draft: 'border-[#D7D7D7]/15 bg-[#14110F] text-[#D7D7D7]/70',
    completed: 'border-[#F28316]/35 bg-[#26211F] text-[#F28316]',
    cancelled: 'border-[#E15F03]/40 bg-[#14110F] text-[#E15F03]',
    active: 'border-[#F28316]/40 bg-[#E15F03]/15 text-[#F28316]',
    invited: 'border-[#F28316]/30 bg-[#26211F] text-[#F28316]',
    suspended: 'border-[#E15F03]/45 bg-[#14110F] text-[#E15F03]',
    sold: 'border-[#F28316]/45 bg-[#E15F03]/20 text-[#F28316]',
    unsold: 'border-[#D7D7D7]/20 bg-[#14110F] text-[#D7D7D7]/60',
    scouting: 'border-[#D7D7D7]/35 bg-[#26211F] text-[#D7D7D7]',
    bidding: 'border-[#F28316]/45 bg-[#E15F03]/20 text-[#F28316]',
    paused: 'border-[#F28316]/35 bg-[#26211F] text-[#F28316]',
    pending: 'border-[#D7D7D7]/15 bg-[#14110F]/70 text-[#D7D7D7]/75',
    withdrawn: 'border-[#D7D7D7]/20 bg-[#14110F] text-[#D7D7D7]/65',
    leading: 'border-[#F28316]/45 bg-[#E15F03]/20 text-[#F28316]',
    winning: 'border-[#F28316]/45 bg-[#E15F03]/20 text-[#F28316]',
    outbid: 'border-[#D7D7D7]/15 bg-[#14110F] text-[#D7D7D7]/60',
    voided: 'border-[#E15F03]/35 bg-[#14110F] text-[#E15F03]',
  };
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em]', styles[status] || styles.draft)}>{status}</span>;
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 text-center">
      <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-[#D7D7D7]/15 bg-[#26211F]">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#D7D7D7]/25 border-t-[#F28316]" />
      </span>
      <span className="font-pixel text-[10px] uppercase tracking-[0.18em] text-[#D7D7D7]/65">{label}</span>
    </div>
  );
}

export function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#E15F03]/50 bg-[#E15F03]/15 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-[#D7D7D7]">
      <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#F28316]" aria-hidden="true" />
      <span>
        <strong className="font-extrabold uppercase tracking-wider text-[#F28316]">Error: </strong>
        {message}
      </span>
    </div>
  );
}
