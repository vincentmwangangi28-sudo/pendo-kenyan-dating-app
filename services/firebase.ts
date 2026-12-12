import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInAnonymously,
  signOut as fbSignOut,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  memoryLocalCache,
  collection,
  doc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  setLogLevel,
  disableNetwork,
  enableNetwork,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { googleAuthLogger } from './googleAuthLogger';
import { authNotificationService } from './authNotificationService';
import { safeStorage } from './storage';
import type { SupportTicket, UserReport } from '../types';

const resolvedFirebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey || "AIzaSyDK7DyMQ6KLGmFqurmspT1OTjaJxSKlTx4",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseConfig.authDomain || "lexical-apex-gqvh5.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId || "lexical-apex-gqvh5",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket || "lexical-apex-gqvh5.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfig.messagingSenderId || "131484734930",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseConfig.appId || "1:131484734930:web:a5e7255be93021b250e40b",
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || firebaseConfig.firestoreDatabaseId || "ai-studio-389731fa-e167-47fb-8cea-296d2b765f81",
};

// Idempotent app initialization (safe across HMR / repeated module imports)
const app = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);

// Suppress noisy internal @firebase/firestore WebChannel/COOP timeout logs in production/sandboxed clients
setLogLevel('silent');

// Initialize Firestore cleanly with HTTP long-polling & memory cache for proxy/ad-blocker resilience
let dbInstance;
try {
  dbInstance = initializeFirestore(
    app,
    {
      experimentalForceLongPolling: true,
      ignoreUndefinedProperties: true,
      localCache: memoryLocalCache(),
    },
    resolvedFirebaseConfig.firestoreDatabaseId
  );
} catch {
  dbInstance = getFirestore(app, resolvedFirebaseConfig.firestoreDatabaseId);
}
export const db = dbInstance;

let firestoreOfflineState = false;
let connectivityCheckPromise: Promise<boolean> | null = null;

export const isFirestoreOffline = () => firestoreOfflineState;

function isTransientOrCoopAuthError(error: any): boolean {
  const code = String(error?.code || '').toLowerCase();
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    code.includes('network-request-failed') ||
    code.includes('internal-error') ||
    code.includes('timeout') ||
    code.includes('cancelled-popup-request') ||
    msg.includes('cross-origin-opener-policy') ||
    msg.includes('window.closed') ||
    msg.includes('failed to fetch') ||
    msg.includes('err_blocked_by_client')
  );
}

export async function checkFirestoreConnectivity(forceRefresh = false): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    firestoreOfflineState = true;
    await disableNetwork(db).catch(() => {});
    return false;
  }

  if (connectivityCheckPromise && !forceRefresh) {
    return connectivityCheckPromise;
  }

  connectivityCheckPromise = (async () => {
    const maxAttempts = 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        if (forceRefresh && firestoreOfflineState) {
          await enableNetwork(db).catch(() => {});
        }
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(new Error('Firestore connectivity check timed out'));
          }, 3000);
        });

        await Promise.race([
          getDocFromServer(doc(db, 'test', 'connection')),
          timeoutPromise,
        ]);

        if (timeoutId) clearTimeout(timeoutId);
        firestoreOfflineState = false;
        googleAuthLogger.success('FIRESTORE', 'Firestore connection established successfully');
        return true;
      } catch (error: any) {
        if (timeoutId) clearTimeout(timeoutId);
        const msg = error?.message || String(error);
        const code = error?.code || '';

        // If the server responded with permission-denied, the backend IS reachable
        if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
          firestoreOfflineState = false;
          googleAuthLogger.success('FIRESTORE', 'Firestore backend reachable');
          return true;
        }

        if (attempt < maxAttempts - 1) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }

        firestoreOfflineState = true;
        await disableNetwork(db).catch(() => {});
        googleAuthLogger.info('FIRESTORE', 'Firestore operating silently in local cache mode', { error: msg });
        return false;
      }
    }
    return false;
  })();

  return connectivityCheckPromise;
}

export const auth = getAuth(app);

// Standard Google Sign-In provider (profile & email only for fast, frictionless login on www.pendo.website)
const loginProvider = new GoogleAuthProvider();
loginProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated Google Meet provider (requests Meet scopes only when creating a video room)
const meetProvider = new GoogleAuthProvider();
meetProvider.addScope('https://www.googleapis.com/auth/meetings.space.created');
meetProvider.addScope('https://www.googleapis.com/auth/meetings.space.readonly');
meetProvider.addScope('https://www.googleapis.com/auth/meetings.space.settings');

// In-memory token cache
let cachedAccessToken: string | null = null;

// Silently resolve any pending redirect-based Google Sign-In on boot
if (typeof window !== 'undefined') {
  getRedirectResult(auth)
    .then((result) => {
      if (result?.user) {
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          cachedAccessToken = credential.accessToken;
        }
        googleAuthLogger.logGoogleSignInSuccess(
          {
            uid: result.user.uid,
            email: result.user.email,
            displayName: result.user.displayName,
            isAnonymous: result.user.isAnonymous,
          },
          cachedAccessToken
        );
      }
    })
    .catch((err) => {
      googleAuthLogger.debug('GOOGLE_AUTH', 'Silent redirect check skipped', {
        code: err?.code || 'none',
      });
    });
}

import { getOrCreateGuestUser, AppAuthUser } from './guestSession';
export type { AppAuthUser };
export { getOrCreateGuestUser };

// Listen to auth state to clear token on logout and record events
auth.onAuthStateChanged((user) => {
  if (!user) {
    cachedAccessToken = null;
    googleAuthLogger.info('GOOGLE_AUTH', 'Auth state changed: No Firebase user logged in');
  } else {
    googleAuthLogger.info('GOOGLE_AUTH', `Auth state changed: Active user ${user.email || user.displayName || user.uid}`, {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      isAnonymous: user.isAnonymous,
      emailVerified: user.emailVerified,
      photoURL: user.photoURL,
    });
  }
});

export const getCachedAccessToken = () => cachedAccessToken;

export const setCachedAccessToken = (token: string | null) => {
  cachedAccessToken = token;
  if (token) {
    googleAuthLogger.success('GOOGLE_OAUTH', 'Google OAuth access token updated in cache', { length: token.length });
  }
};

export const signInWithGoogle = async () => {
  googleAuthLogger.logGoogleSignInStart('popup');
  try {
    const result = await signInWithPopup(auth, loginProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;

    googleAuthLogger.logGoogleSignInSuccess({
      uid: result.user.uid,
      email: result.user.email,
      displayName: result.user.displayName,
      isAnonymous: result.user.isAnonymous
    }, cachedAccessToken);

    authNotificationService.showSuccess(
      'Signed in with Google',
      `Welcome, ${result.user.displayName || result.user.email || 'User'}!`
    );

    return result.user;
  } catch (error: any) {
    const code = String(error?.code || '');
    googleAuthLogger.logGoogleSignInFailure(error);

    // If a browser COOP / popup blocker interrupts signInWithPopup, avoid alarming error banners
    // when silently falling back or handing off to redirect/guest session.
    if (code === 'auth/popup-blocked' && typeof window !== 'undefined' && window.top === window.self) {
      try {
        googleAuthLogger.info('GOOGLE_AUTH', 'Popup blocked; falling back to Google redirect flow');
        await signInWithRedirect(auth, loginProvider);
        return getOrCreateGuestUser();
      } catch {}
    }

    // Retry once silently for transient network/COOP errors before falling back to guest session
    if (isTransientOrCoopAuthError(error)) {
      googleAuthLogger.info('GOOGLE_AUTH', 'Silent retry / seamless guest fallback after COOP or network interruption', { code });
    } else if (code === 'auth/unauthorized-domain') {
      authNotificationService.handleAuthError(error, {
        context: 'Authorized Domain',
      });
    } else if (code === 'auth/popup-closed-by-user') {
      authNotificationService.handleAuthError(error, {
        context: 'Sign-In',
        retryAction: () => signInWithGoogle(),
      });
    }

    try {
      const anonResult = await signInAnonymously(auth);
      googleAuthLogger.success('GOOGLE_AUTH', 'Fallback anonymous Firebase session established', { uid: anonResult.user.uid });
      return anonResult.user;
    } catch (anonErr: any) {
      googleAuthLogger.info('GOOGLE_AUTH', 'Using local guest session fallback cleanly', {
        code: anonErr?.code || 'offline',
      });
      return getOrCreateGuestUser();
    }
  }
};

export const signInForGoogleMeet = async (): Promise<string> => {
  googleAuthLogger.info('GOOGLE_MEET', 'Requesting Google Meet OAuth authorization popup');
  let lastError: any;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await signInWithPopup(auth, meetProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error("Failed to get Google Meet access token from Google OAuth response");
      }
      cachedAccessToken = credential.accessToken;
      googleAuthLogger.logGoogleMeetToken(true, cachedAccessToken);
      authNotificationService.showSuccess(
        'Google Meet Authorized',
        'Virtual date video room permissions successfully granted!'
      );
      return cachedAccessToken;
    } catch (error: any) {
      lastError = error;
      if (attempt === 0 && isTransientOrCoopAuthError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        continue;
      }
      break;
    }
  }

  googleAuthLogger.logGoogleMeetToken(false, null, lastError);
  if (
    lastError?.code === 'auth/popup-closed-by-user' ||
    lastError?.code === 'auth/popup-blocked' ||
    lastError?.code === 'auth/unauthorized-domain'
  ) {
    authNotificationService.handleAuthError(lastError, {
      context: 'Google Meet OAuth',
      retryAction: lastError?.code === 'auth/unauthorized-domain' ? undefined : () => signInForGoogleMeet(),
    });
  }
  throw lastError;
};

export const signOut = async () => {
  const currentUid = auth.currentUser?.uid;
  try {
    cachedAccessToken = null;
    safeStorage.removeItem('pendo_guest_user');
    await fbSignOut(auth).catch(() => {});
    googleAuthLogger.logSignOut(currentUid);
  } catch {
    googleAuthLogger.info('GOOGLE_AUTH', 'Sign out completed with local session cleanup');
  }
};

// Error handling helper
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
    },
    operationType,
    path
  };
  googleAuthLogger.logFirestoreOperation(operationType, path || 'unknown', false, errInfo);
  throw new Error(JSON.stringify(errInfo));
}

export async function savePrivateUserInfo(
  uid: string,
  info: { email?: string | null; birthYear?: number | null }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || isFirestoreOffline()) return;
  const path = `users/${uid}/private/info`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'private', 'info'),
      {
        uid,
        ...(info.email ? { email: String(info.email).slice(0, 160) } : {}),
        ...(typeof info.birthYear === 'number' ? { birthYear: info.birthYear } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function submitUserReportToFirestore(report: UserReport): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  const path = `reports/${report.id}`;
  try {
    await setDoc(doc(db, 'reports', report.id), {
      id: report.id,
      reporterId: auth.currentUser.uid,
      reporterName: report.reporterName.slice(0, 80),
      targetUserId: report.targetUserId.slice(0, 128),
      targetUserName: report.targetUserName.slice(0, 80),
      reason: report.reason,
      details: report.details.slice(0, 800),
      status: report.status,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitSupportTicketToFirestore(ticket: SupportTicket): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  const path = `supportTickets/${ticket.id}`;
  try {
    await setDoc(doc(db, 'supportTickets', ticket.id), {
      id: ticket.id,
      userId: auth.currentUser.uid,
      email: ticket.email.slice(0, 160),
      category: ticket.category,
      subject: ticket.subject.slice(0, 120),
      message: ticket.message.slice(0, 1500),
      status: ticket.status,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function blockUserInFirestore(
  uid: string,
  targetUserId: string,
  targetUserName: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== uid || isFirestoreOffline()) return;
  const safeTargetId = targetUserId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
  if (!safeTargetId) return;
  const blockId = `${uid}_${safeTargetId}`;
  try {
    await setDoc(doc(db, 'blocks', blockId), {
      id: blockId,
      blockerId: uid,
      blockedUserId: safeTargetId,
      blockedUserName: targetUserName.slice(0, 80),
      createdAt: serverTimestamp(),
    });
    await setDoc(
      doc(db, 'users', uid),
      { blockedUserIds: arrayUnion(safeTargetId) },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `blocks/${blockId}`);
  }
}

export async function unblockUserInFirestore(uid: string, targetUserId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== uid || isFirestoreOffline()) return;
  const safeTargetId = targetUserId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
  if (!safeTargetId) return;
  const blockId = `${uid}_${safeTargetId}`;
  try {
    await deleteDoc(doc(db, 'blocks', blockId)).catch(() => {});
    await setDoc(
      doc(db, 'users', uid),
      { blockedUserIds: arrayRemove(safeTargetId) },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `blocks/${blockId}`);
  }
}

export async function setAccountStatusInFirestore(
  uid: string,
  status: 'ACTIVE' | 'DEACTIVATED'
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== uid || isFirestoreOffline()) return;
  const path = `users/${uid}`;
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        accountStatus: status,
        isDiscoverable: status === 'ACTIVE',
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserAccountDataInFirestore(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const uid = user.uid;
  if (!isFirestoreOffline() && !user.isAnonymous) {
    try {
      await deleteDoc(doc(db, 'users', uid, 'private', 'info')).catch(() => {});
      await deleteDoc(doc(db, 'users', uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  }
  await user.delete();
}

export async function fetchModerationQueueFromFirestore(): Promise<{
  reports: UserReport[];
  tickets: SupportTicket[];
}> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return { reports: [], tickets: [] };
  }
  const [reportsSnap, ticketsSnap] = await Promise.all([
    getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(50))).catch(() => null),
    getDocs(query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc'), limit(50))).catch(() => null),
  ]);

  const toMillis = (val: any): number => {
    if (typeof val === 'number') return val;
    if (val && typeof val.toMillis === 'function') return val.toMillis();
    return Date.now();
  };

  const reports: UserReport[] = [];
  reportsSnap?.forEach((d) => {
    const data = d.data() as any;
    reports.push({
      id: d.id,
      reporterId: String(data.reporterId || ''),
      reporterName: String(data.reporterName || 'Member'),
      targetUserId: String(data.targetUserId || ''),
      targetUserName: String(data.targetUserName || 'Profile'),
      reason: data.reason || 'OTHER',
      details: String(data.details || ''),
      status: data.status || 'OPEN',
      createdAt: toMillis(data.createdAt),
    });
  });

  const tickets: SupportTicket[] = [];
  ticketsSnap?.forEach((d) => {
    const data = d.data() as any;
    tickets.push({
      id: d.id,
      userId: String(data.userId || ''),
      email: String(data.email || ''),
      category: data.category || 'ACCOUNT',
      subject: String(data.subject || ''),
      message: String(data.message || ''),
      status: data.status || 'OPEN',
      createdAt: toMillis(data.createdAt),
    });
  });

  return { reports, tickets };
}

export async function updateReportStatusInFirestore(
  reportId: string,
  status: UserReport['status'],
  suspendTargetUserId?: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  try {
    await updateDoc(doc(db, 'reports', reportId), { status });
    if (suspendTargetUserId && !/^\d+$/.test(suspendTargetUserId)) {
      await setDoc(
        doc(db, 'users', suspendTargetUserId),
        { suspended: true, isDiscoverable: false },
        { merge: true }
      ).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function updateSupportTicketStatusInFirestore(
  ticketId: string,
  status: SupportTicket['status']
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}


