import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useLanguage } from '../src/contexts/LanguageContext';

export const PwaUpdateBanner: React.FC = () => {
  const { t } = useLanguage();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    let cancelled = false;

    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return;
        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            if (!cancelled) {
              setUpdateAvailable(true);
            }
          },
          onOfflineReady() {
            // App shell precached cleanly; no intrusive toast required
          },
        });
        updateFnRef.current = updateSW;
      })
      .catch(() => {
        // Ignore in unit test / non-Vite environments
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!updateAvailable) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-md bg-slate-900 text-white rounded-2xl p-3.5 shadow-2xl border border-slate-700 flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-white">{t.pwaUpdateTitle}</p>
        <p className="text-[11px] text-slate-300 leading-snug">{t.pwaUpdateBody}</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => updateFnRef.current?.(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.pwaUpdateAction}</span>
        </button>
        <button
          type="button"
          onClick={() => setUpdateAvailable(false)}
          aria-label={t.pwaDismiss}
          className="rounded-lg p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
