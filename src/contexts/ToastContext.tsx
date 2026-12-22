import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

type ToastKind = 'success' | 'error' | 'info';
interface Toast { id: number; kind: ToastKind; message: string }
interface ToastValue { push: (kind: ToastKind, message: string) => void; success: (message: string) => void; error: (message: string) => void; info: (message: string) => void }

const ToastContext = createContext<ToastValue | null>(null);
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const remove = useCallback((id: number) => setToasts((items) => items.filter((t) => t.id !== id)), []);
  const push = useCallback((kind: ToastKind, message: string) => {
    const id = nextId++;
    setToasts((items) => [...items.slice(-3), { id, kind, message }]);
    window.setTimeout(() => remove(id), kind === 'error' ? 6500 : 4200);
  }, [remove]);
  const value = useMemo<ToastValue>(() => ({
    push,
    success: (message) => push('success', message),
    error: (message) => push('error', message),
    info: (message) => push('info', message),
  }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-[200] flex flex-col items-center gap-2 px-3" aria-live="polite">
        {toasts.map((toast) => {
          const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertCircle : Info;
          return (
            <div key={toast.id} className={`pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm shadow-[0_24px_60px_rgba(20,17,15,0.85)] backdrop-blur-xl ${
              toast.kind === 'success'
                ? 'border-[#F28316]/45 bg-[#26211F]/95 text-[#D7D7D7]'
                : toast.kind === 'error'
                  ? 'border-[#E15F03]/60 bg-[#14110F]/95 text-[#F28316]'
                  : 'border-[#D7D7D7]/20 bg-[#26211F]/95 text-[#D7D7D7]'
            }`}>
              <Icon size={17} className={`mt-0.5 shrink-0 ${toast.kind === 'error' ? 'text-[#E15F03]' : 'text-[#F28316]'}`} />
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button type="button" onClick={() => remove(toast.id)} className="rounded-md p-0.5 text-[#D7D7D7]/60 hover:bg-[#14110F] hover:text-[#F28316]" aria-label="Dismiss notification"><X size={14} /></button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
