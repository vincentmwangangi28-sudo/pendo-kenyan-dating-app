import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title?: string;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, options?: { tone?: ToastTone; title?: string; durationMs?: number }) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  dismissToast: (id: string) => void;
}

const noop = () => {};
const FALLBACK_TOAST_CONTEXT: ToastContextValue = {
  showToast: noop,
  success: noop,
  error: noop,
  info: noop,
  warning: noop,
  dismissToast: noop,
};

const ToastContext = createContext<ToastContextValue>(FALLBACK_TOAST_CONTEXT);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, options?: { tone?: ToastTone; title?: string; durationMs?: number }) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const tone = options?.tone || 'info';
      const durationMs = options?.durationMs ?? (tone === 'error' ? 5200 : 3800);

      setToasts((prev) => [...prev.slice(-3), { id, tone, title: options?.title, message }]);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (message: string, title?: string) => showToast(message, { tone: 'success', title }),
      error: (message: string, title?: string) => showToast(message, { tone: 'error', title }),
      info: (message: string, title?: string) => showToast(message, { tone: 'info', title }),
      warning: (message: string, title?: string) => showToast(message, { tone: 'warning', title }),
      dismissToast,
    }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[200] flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((toast) => {
          const styles =
            toast.tone === 'success'
              ? 'bg-emerald-950/95 text-white border-emerald-500/40'
              : toast.tone === 'error'
              ? 'bg-rose-950/95 text-white border-rose-500/40'
              : toast.tone === 'warning'
              ? 'bg-amber-950/95 text-white border-amber-500/40'
              : 'bg-slate-900/95 text-white border-slate-700';

          const Icon =
            toast.tone === 'success'
              ? CheckCircle2
              : toast.tone === 'error'
              ? AlertCircle
              : toast.tone === 'warning'
              ? AlertTriangle
              : Info;

          const iconColor =
            toast.tone === 'success'
              ? 'text-emerald-400'
              : toast.tone === 'error'
              ? 'text-rose-400'
              : toast.tone === 'warning'
              ? 'text-amber-400'
              : 'text-sky-400';

          return (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md animate-fade-in ${styles}`}
            >
              <Icon size={18} className={`${iconColor} shrink-0 mt-0.5`} aria-hidden="true" />
              <div className="flex-1 min-w-0">
                {toast.title && <p className="text-xs font-extrabold leading-tight">{toast.title}</p>}
                <p className="text-xs text-slate-100 leading-snug mt-0.5 break-words">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="min-w-[32px] min-h-[32px] rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition shrink-0 cursor-pointer"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
