import React, { useEffect, useRef } from 'react';

interface AdSenseBannerProps {
  slotId?: string;
  format?: 'auto' | 'horizontal' | 'rectangle';
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: any[];
  }
}

export const AdSenseBanner: React.FC<AdSenseBannerProps> = ({
  slotId = 'default',
  format = 'auto',
  className = '',
}) => {
  const adRef = useRef<HTMLModElement>(null);
  const isLoadedRef = useRef(false);

  useEffect(() => {
    const insEl = adRef.current;
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.local');
    if (
      isLocalHost ||
      isLoadedRef.current ||
      !insEl ||
      insEl.getAttribute('data-adsbygoogle-status') ||
      insEl.getAttribute('data-pendo-pushed')
    ) {
      return;
    }

    let cancelled = false;
    let engaged = false;
    let inView = false;
    let settleTimer: number | null = null;
    let observer: IntersectionObserver | null = null;

    const pushIfMountedAndVisible = () => {
      if (cancelled) return;
      const target = adRef.current;
      if (
        !target ||
        !target.isConnected ||
        target.getAttribute('data-adsbygoogle-status') ||
        target.getAttribute('data-pendo-pushed')
      ) {
        return;
      }
      const rect = target.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 20) return;

      target.setAttribute('data-pendo-pushed', 'true');
      isLoadedRef.current = true;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // Ignore ad blocker or duplicate load errors gracefully
      }
    };

    const tryLoadAdSlot = () => {
      if (cancelled || !engaged || !inView || isLoadedRef.current) return;
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (cancelled) return;
        const target = adRef.current;
        if (!target || !target.isConnected || target.getBoundingClientRect().width < 120) return;

        let scriptEl = document.querySelector<HTMLScriptElement>('script[src*="adsbygoogle"]');
        if (!scriptEl) {
          scriptEl = document.createElement('script');
          scriptEl.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1375386376692976';
          scriptEl.async = true;
          scriptEl.crossOrigin = 'anonymous';
          scriptEl.addEventListener('load', pushIfMountedAndVisible, { once: true });
          document.head.appendChild(scriptEl);
        } else if (Array.isArray(window.adsbygoogle) && (window.adsbygoogle as any).loaded) {
          pushIfMountedAndVisible();
        } else {
          scriptEl.addEventListener('load', pushIfMountedAndVisible, { once: true });
        }
      }, 250);
    };

    const onEngage = () => {
      engaged = true;
      cleanupEngagementListeners();
      tryLoadAdSlot();
    };

    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    const cleanupEngagementListeners = () => {
      events.forEach((ev) => window.removeEventListener(ev, onEngage));
    };

    events.forEach((ev) => window.addEventListener(ev, onEngage, { passive: true, once: true }));

    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          inView = entries.some((entry) => entry.isIntersecting && entry.boundingClientRect.width >= 120);
          if (inView) {
            tryLoadAdSlot();
          }
        },
        { threshold: 0.1 }
      );
      observer.observe(insEl);
    } else {
      inView = true;
    }

    return () => {
      cancelled = true;
      if (settleTimer) window.clearTimeout(settleTimer);
      cleanupEngagementListeners();
      observer?.disconnect();
    };
  }, []);

  return (
    <aside aria-label="Sponsored Content" className={`w-full text-center overflow-hidden my-3 ${className}`}>
      <div className="inline-block px-2.5 py-0.5 rounded-full bg-slate-950/90 text-[10px] font-extrabold uppercase tracking-widest text-slate-100 mb-1.5">
        Sponsored · Pendo Partner Network
      </div>
      <div className="min-h-[60px] bg-slate-900/90 border border-white/25 rounded-xl flex items-center justify-center p-2 relative overflow-hidden">
        <ins
          ref={adRef}
          className="adsbygoogle"
          style={{ display: 'block', width: '100%', minWidth: '250px', minHeight: '60px' }}
          data-ad-client="ca-pub-1375386376692976"
          data-ad-slot={slotId !== 'default' ? slotId : undefined}
          data-ad-format={format}
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
};
