import { useState, useEffect, useRef, useCallback } from 'react';
import { AppNotification, AppView, VibeMeetupEvent } from '../types';

export type RealtimeConnectionState = 'idle' | 'connected' | 'reconnecting' | 'silent_fallback';

// Module-level capability cache prevents /api/notifications 404s and WS failure loops
// when running on static hosting or offline environments without the Node/WS server.
let cachedBackendCapability: { supported: boolean; checkedAt: number } | null = null;
let inFlightCapabilityCheck: Promise<boolean> | null = null;
const CAPABILITY_CACHE_TTL_MS = 5 * 60 * 1000;

async function getRealtimeAuthToken(): Promise<string | null> {
  try {
    const fb = await import('../services/firebase');
    const current = fb.auth.currentUser;
    if (!current || current.isAnonymous) return null;
    return await current.getIdToken();
  } catch {
    return null;
  }
}

async function probeRealtimeBackend(forceRefresh = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  const now = Date.now();
  if (
    !forceRefresh &&
    cachedBackendCapability &&
    now - cachedBackendCapability.checkedAt < CAPABILITY_CACHE_TTL_MS
  ) {
    return cachedBackendCapability.supported;
  }

  if (inFlightCapabilityCheck && !forceRefresh) {
    return inFlightCapabilityCheck;
  }

  inFlightCapabilityCheck = (async () => {
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
      const res = await fetch('/api/health', {
        cache: 'no-store',
        signal: controller?.signal,
      }).finally(() => {
        if (timer) clearTimeout(timer);
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        cachedBackendCapability = { supported: false, checkedAt: Date.now() };
        return false;
      }

      const data = await res.json().catch(() => null);
      const supported = Boolean(data && data.status === 'ok');
      cachedBackendCapability = { supported, checkedAt: Date.now() };
      return supported;
    } catch {
      cachedBackendCapability = { supported: false, checkedAt: Date.now() };
      return false;
    } finally {
      inFlightCapabilityCheck = null;
    }
  })();

  return inFlightCapabilityCheck;
}

export function useRealtimeNotifications(
  userId: string,
  enabled = true,
  isRealFirestoreUser = false
) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>('idle');
  const [lastMeetupUpdate, setLastMeetupUpdate] = useState<VibeMeetupEvent | null>(null);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'default'
  );

  const wsRef = useRef<WebSocket | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);
  const hadOpenRef = useRef(false);
  const backendSupportedRef = useRef<boolean | null>(null);
  const isPageHiddenRef = useRef(false);

  const showNativeNotification = useCallback((item: AppNotification) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready
          .then((reg) =>
            reg.showNotification(item.title, {
              body: item.body,
              icon: '/pwa-192x192.png',
              badge: '/favicon.png',
              tag: item.id,
            })
          )
          .catch(() => {
            new Notification(item.title, { body: item.body, icon: '/pwa-192x192.png' });
          });
      } else {
        new Notification(item.title, { body: item.body, icon: '/pwa-192x192.png' });
      }
    } catch {}
  }, []);

  const mergeNotification = useCallback(
    (incoming: AppNotification, notifyBrowser = true) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === incoming.id)) return prev;
        if (notifyBrowser) showNativeNotification(incoming);
        return [incoming, ...prev].slice(0, 40);
      });
    },
    [showNativeNotification]
  );

  // Real-time Firestore notifications listener for authenticated non-anonymous users
  useEffect(() => {
    if (!enabled || !isRealFirestoreUser || !userId || typeof window === 'undefined') return;
    let isUnmounted = false;
    let unsubscribeFs: (() => void) | null = null;

    const inferTargetView = (type: AppNotification['type']): AppView => {
      switch (type) {
        case 'MATCH':
        case 'MESSAGE':
        case 'ZAWADI':
          return AppView.CHAT_LIST;
        case 'CIRCLE':
        case 'MEETUP':
        case 'COMMUNITY_UPDATE':
          return AppView.VIBES;
        case 'LIKE':
          return AppView.DISCOVERY;
        case 'EVENT':
          return AppView.EVENTS;
        case 'FOLLOW':
        case 'CONNECTION_REQUEST':
        case 'CONNECTION_ACCEPTED':
          return AppView.PUBLIC_PROFILE;
        case 'POST_LIKE':
        case 'POST_COMMENT':
        case 'MENTION':
        case 'TAG':
        case 'STORY':
          return AppView.FEED;
        default:
          return AppView.DASHBOARD;
      }
    };

    Promise.all([import('../services/firebase'), import('firebase/firestore')])
      .then(([fb, fs]) => {
        if (isUnmounted || !fb.auth.currentUser || fb.auth.currentUser.isAnonymous || fb.isFirestoreOffline()) {
          return;
        }
        const q = fs.query(
          fs.collection(fb.db, 'notifications', userId, 'items'),
          fs.orderBy('createdAt', 'desc'),
          fs.limit(40)
        );
        unsubscribeFs = fs.onSnapshot(
          q,
          (snap) => {
            if (isUnmounted) return;
            const firestoreItems: AppNotification[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data() as any;
              const nType = (d.type || 'ACCOUNT') as AppNotification['type'];
              firestoreItems.push({
                id: docSnap.id,
                userId: String(d.userId || userId),
                type: nType,
                title: String(d.title || 'Pendo Alert'),
                body: String(d.body || ''),
                read: Boolean(d.read),
                targetView: (d.targetView as AppView) || inferTargetView(nType),
                targetId: d.targetId ? String(d.targetId) : undefined,
                dedupeKey: d.dedupeKey ? String(d.dedupeKey) : undefined,
                createdAt: typeof d.createdAt === 'number' ? d.createdAt : Date.now(),
              });
            });
            setNotifications((prev) => {
              const fsIds = new Set(firestoreItems.map((i) => i.id));
              const localOnly = prev.filter((p) => p.id.startsWith('local_') && !fsIds.has(p.id));
              return [...firestoreItems, ...localOnly]
                .sort((a, b) => b.createdAt - a.createdAt)
                .slice(0, 40);
            });
          },
          () => {}
        );
      })
      .catch(() => {});

    return () => {
      isUnmounted = true;
      if (unsubscribeFs) unsubscribeFs();
    };
  }, [userId, enabled, isRealFirestoreUser]);

  // Initial REST sync + bounded WebSocket live subscription (only when enabled & signed in, silent fallback, bfcache-safe)
  useEffect(() => {
    if (!enabled || !isRealFirestoreUser || !userId || typeof window === 'undefined') {
      setWsConnected(false);
      setConnectionState('silent_fallback');
      return;
    }
    let isUnmounted = false;
    isPageHiddenRef.current = false;
    retryCountRef.current = 0;
    hadOpenRef.current = false;

    const connectWs = async () => {
      if (isUnmounted || isPageHiddenRef.current || typeof WebSocket === 'undefined') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setWsConnected(false);
        setConnectionState('silent_fallback');
        return;
      }

      const token = await getRealtimeAuthToken();
      if (!token || isUnmounted || isPageHiddenRef.current) {
        setWsConnected(false);
        setConnectionState('silent_fallback');
        return;
      }

      try {
        setConnectionState(retryCountRef.current > 0 ? 'reconnecting' : 'idle');
        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(
          `${wsProto}//${window.location.host}/ws/events?userId=${encodeURIComponent(userId)}&token=${encodeURIComponent(token)}`
        );
        wsRef.current = ws;

        ws.onopen = () => {
          retryCountRef.current = 0;
          hadOpenRef.current = true;
          setWsConnected(true);
          setConnectionState('connected');
        };

        ws.onmessage = (evt) => {
          try {
            const payload = JSON.parse(evt.data);
            if (payload.type === 'NOTIFICATION' && payload.notification) {
              mergeNotification(payload.notification, true);
            } else if (payload.type === 'MEETUP_UPDATED' && payload.event) {
              setLastMeetupUpdate(payload.event);
            }
          } catch {}
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (isUnmounted || isPageHiddenRef.current) return;

          const maxAttempts = hadOpenRef.current ? 4 : 1;
          if (retryCountRef.current >= maxAttempts) {
            setConnectionState('silent_fallback');
            return;
          }

          setConnectionState('reconnecting');
          const baseDelay = 2000 * Math.pow(2, retryCountRef.current);
          const jitter = Math.floor(Math.random() * 700);
          const delay = Math.min(20000, baseDelay + jitter);
          retryCountRef.current += 1;
          retryTimerRef.current = setTimeout(() => {
            void connectWs();
          }, delay);
        };

        ws.onerror = () => {
          setWsConnected(false);
        };
      } catch {
        setWsConnected(false);
        setConnectionState('silent_fallback');
      }
    };

    const initializeRealtime = async (forceProbe = false) => {
      const supported = await probeRealtimeBackend(forceProbe);
      if (isUnmounted || isPageHiddenRef.current) return;
      backendSupportedRef.current = supported;

      if (!supported) {
        setWsConnected(false);
        setConnectionState('silent_fallback');
        return;
      }

      const token = await getRealtimeAuthToken();
      if (!token || isUnmounted || isPageHiddenRef.current) {
        setWsConnected(false);
        setConnectionState('silent_fallback');
        return;
      }

      // Sync stored notifications silently
      try {
        const res = await fetch(`/api/notifications/${encodeURIComponent(userId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          const data = await res.json().catch(() => null);
          if (!isUnmounted && data?.notifications && Array.isArray(data.notifications)) {
            setNotifications(data.notifications);
          }
        }
      } catch {}

      void connectWs();
    };

    void initializeRealtime(false);

    const handleOnline = () => {
      if (isUnmounted || isPageHiddenRef.current) return;
      retryCountRef.current = 0;
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        initializeRealtime(true);
      }
    };

    const handleVisibilityChange = () => {
      if (
        !isUnmounted &&
        !isPageHiddenRef.current &&
        document.visibilityState === 'visible' &&
        backendSupportedRef.current === true &&
        (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED)
      ) {
        retryCountRef.current = 0;
        connectWs();
      }
    };

    // Close open WebSocket on pagehide so browser bfcache can restore the page cleanly
    const handlePageHide = () => {
      isPageHiddenRef.current = true;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
        wsRef.current.close();
      }
    };

    const handlePageShow = (e: PageTransitionEvent) => {
      if (!isUnmounted && e.persisted) {
        isPageHiddenRef.current = false;
        retryCountRef.current = 0;
        if (backendSupportedRef.current) {
          connectWs();
        }
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isUnmounted = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
        wsRef.current.close();
      }
    };
  }, [userId, enabled, isRealFirestoreUser, mergeNotification]);

  const requestPushPermission = async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    try {
      const perm = await Notification.requestPermission();
      setPushPermission(perm);
      if (perm === 'granted') {
        const token = isRealFirestoreUser ? await getRealtimeAuthToken() : null;
        if (backendSupportedRef.current && token) {
          await fetch('/api/notifications/subscribe', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              userId,
              endpoint: `pendo-browser-push://${userId}/${Date.now()}`,
            }),
          }).catch(() => {});
        }
        return true;
      }
    } catch {}
    return false;
  };

  const triggerNotification = async (params: {
    type: AppNotification['type'];
    title: string;
    body: string;
    targetView?: AppView;
    targetId?: string;
  }) => {
    const localNotification: AppNotification = {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId,
      type: params.type,
      title: params.title,
      body: params.body,
      read: false,
      createdAt: Date.now(),
      targetView: params.targetView,
      targetId: params.targetId,
    };

    const token = isRealFirestoreUser ? await getRealtimeAuthToken() : null;
    if (!backendSupportedRef.current || !token) {
      mergeNotification(localNotification, false);
      return;
    }

    try {
      const res = await fetch('/api/notifications/trigger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId,
          ...params,
        }),
      });
      const data = await res.json().catch(() => null);
      if (data?.notification) {
        mergeNotification(data.notification, false);
      } else {
        mergeNotification(localNotification, false);
      }
    } catch {
      mergeNotification(localNotification, false);
    }
  };

  const markAsRead = async (notificationId?: string) => {
    const unreadTargets = notifications
      .filter((n) => !n.read && !n.id.startsWith('local_') && (!notificationId || n.id === notificationId))
      .map((n) => n.id);

    setNotifications((prev) =>
      prev.map((n) => (!notificationId || n.id === notificationId ? { ...n, read: true } : n))
    );

    if (isRealFirestoreUser && userId && unreadTargets.length > 0) {
      Promise.all([import('../services/firebase'), import('firebase/firestore')])
        .then(async ([fb, fs]) => {
          if (!fb.auth.currentUser || fb.auth.currentUser.isAnonymous || fb.isFirestoreOffline()) return;
          await Promise.all(
            unreadTargets.map((id) =>
              fs
                .updateDoc(fs.doc(fb.db, 'notifications', userId, 'items', id), { read: true })
                .catch(() => {})
            )
          );
        })
        .catch(() => {});
    }

    const token = isRealFirestoreUser ? await getRealtimeAuthToken() : null;
    if (!backendSupportedRef.current || !token) return;
    try {
      await fetch('/api/notifications/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId, notificationId }),
      });
    } catch {}
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return {
    notifications,
    unreadCount,
    wsConnected,
    connectionState,
    pushPermission,
    lastMeetupUpdate,
    requestPushPermission,
    triggerNotification,
    markAsRead,
  };
}
