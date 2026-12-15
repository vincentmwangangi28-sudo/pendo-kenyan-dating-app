import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInAnonymously,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  confirmPasswordReset,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  signOut as fbSignOut,
  type User,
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
  where,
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
import { validateAndCompressImage } from './mediaUtils';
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
export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);

// Suppress noisy internal @firebase/firestore WebChannel/COOP timeout logs in production/sandboxed clients
setLogLevel('silent');

// Initialize Firestore cleanly with HTTP long-polling & memory cache for proxy/ad-blocker resilience
let dbInstance;
try {
  dbInstance = initializeFirestore(
    firebaseApp,
    {
      experimentalForceLongPolling: true,
      ignoreUndefinedProperties: true,
      localCache: memoryLocalCache(),
    },
    resolvedFirebaseConfig.firestoreDatabaseId
  );
} catch {
  dbInstance = getFirestore(firebaseApp, resolvedFirebaseConfig.firestoreDatabaseId);
}
export const db = dbInstance;

async function getSafeFirebaseStorageModule() {
  try {
    const storageMod = await import('firebase/storage');
    const storageInstance = storageMod.getStorage(firebaseApp);
    return { storage: storageInstance, storageMod };
  } catch {
    return null;
  }
}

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

export const auth = getAuth(firebaseApp);

if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch(() => {});
}

// Standard Google Sign-In provider
const loginProvider = new GoogleAuthProvider();
loginProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated Google Meet provider (requests Meet scopes only when creating a video room)
const meetProvider = new GoogleAuthProvider();
meetProvider.addScope('https://www.googleapis.com/auth/meetings.space.created');
meetProvider.addScope('https://www.googleapis.com/auth/meetings.space.readonly');
meetProvider.addScope('https://www.googleapis.com/auth/meetings.space.settings');

let cachedAccessToken: string | null = null;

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

export function formatFirebaseAuthError(error: any): string {
  const code = String(error?.code || '');
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in or resetting your password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters and include letters and numbers.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/user-not-found':
      return 'No Pendo account was found for that email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled or suspended. Please contact Pendo Support.';
    case 'auth/too-many-requests':
      return 'Too many attempts detected. Please wait a few minutes before trying again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console → Authentication → Sign-in method.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign out and sign back in before deleting your account.';
    case 'auth/expired-action-code':
    case 'auth/invalid-action-code':
      return 'This password reset link is invalid or has expired. Please request a new reset email.';
    case 'auth/network-request-failed':
      return 'Network error while reaching authentication servers. Check your connection and retry.';
    default:
      return error?.message && !String(error.message).includes('FirebaseError')
        ? String(error.message)
        : 'Authentication could not be completed. Please try again.';
  }
}

export async function registerWithEmailPassword(params: {
  email: string;
  password: string;
  displayName: string;
  birthYear: number;
  birthDate?: string;
}): Promise<User> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.displayName.trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (cleanName.length < 2) {
    throw new Error('Display name must be at least 2 characters.');
  }
  if (params.password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  try {
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
    await updateProfile(credential.user, { displayName: cleanName }).catch(() => {});
    await sendEmailVerification(credential.user).catch(() => {});

    // Store private identity fields ONLY in /users/{uid}/private/info (never passwords)
    await savePrivateUserInfo(credential.user.uid, {
      email: cleanEmail,
      birthYear: params.birthYear,
      birthDate: params.birthDate,
    }).catch(() => {});

    googleAuthLogger.success('EMAIL_AUTH', 'Registered new Email/Password user and sent verification email', {
      uid: credential.user.uid,
    });
    return credential.user;
  } catch (err: any) {
    googleAuthLogger.warn('EMAIL_AUTH', 'Email registration error', { code: err?.code || 'error' });
    await logSystemErrorToFirestore('email_register', err?.code || 'unknown', formatFirebaseAuthError(err)).catch(() => {});
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signInWithEmailPassword(params: {
  email: string;
  password: string;
}): Promise<User> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!cleanEmail || !params.password) {
    throw new Error('Email and password are required.');
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, cleanEmail, params.password);
    await credential.user.reload().catch(() => {});
    googleAuthLogger.success('EMAIL_AUTH', 'Email/Password sign-in succeeded', {
      uid: credential.user.uid,
      emailVerified: credential.user.emailVerified,
    });
    return credential.user;
  } catch (err: any) {
    googleAuthLogger.warn('EMAIL_AUTH', 'Email sign-in error', { code: err?.code || 'error' });
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No signed-in user to verify.');
  }
  try {
    await sendEmailVerification(auth.currentUser);
  } catch (err: any) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function refreshCurrentAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (err: any) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function confirmUserPasswordReset(oobCode: string, newPassword: string): Promise<void> {
  if (!oobCode.trim()) {
    throw new Error('Reset code from your email link is required.');
  }
  if (newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters long.');
  }
  try {
    await confirmPasswordReset(auth, oobCode.trim(), newPassword);
  } catch (err: any) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function uploadProfilePhotoToStorage(
  uid: string,
  file: File
): Promise<{ url: string; usedStorage: boolean }> {
  const { dataUrl } = await validateAndCompressImage(file, {
    maxDimension: 1024,
    maxDataUrlBytes: 180_000,
  });

  if (!auth.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== uid || isFirestoreOffline()) {
    return { url: dataUrl, usedStorage: false };
  }

  try {
    const storageBundle = await getSafeFirebaseStorageModule();
    if (!storageBundle) return { url: dataUrl, usedStorage: false };
    const { storage, storageMod } = storageBundle;
    const fileId = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`;
    const targetRef = storageMod.ref(storage, `profiles/${uid}/${fileId}`);
    await storageMod.uploadString(targetRef, dataUrl, 'data_url');
    const url = await storageMod.getDownloadURL(targetRef);
    return { url, usedStorage: true };
  } catch (err: any) {
    googleAuthLogger.warn('STORAGE', 'Storage upload unavailable; falling back to compressed profile photo', {
      code: err?.code || 'unknown',
    });
    return { url: dataUrl, usedStorage: false };
  }
}

export async function uploadVerificationPhotoToStorage(
  uid: string,
  dataUrl: string
): Promise<{ storagePath?: string; previewDataUrl: string }> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== uid || isFirestoreOffline()) {
    return { previewDataUrl: dataUrl.slice(0, 190_000) };
  }

  try {
    const storageBundle = await getSafeFirebaseStorageModule();
    if (!storageBundle) return { previewDataUrl: dataUrl.slice(0, 190_000) };
    const { storage, storageMod } = storageBundle;
    const storagePath = `verifications/${uid}/ngao_${Date.now()}.jpg`;
    const targetRef = storageMod.ref(storage, storagePath);
    await storageMod.uploadString(targetRef, dataUrl, 'data_url');
    return { storagePath, previewDataUrl: dataUrl.slice(0, 190_000) };
  } catch {
    return { previewDataUrl: dataUrl.slice(0, 190_000) };
  }
}

export async function resolveVerificationImageUrl(storagePath?: string): Promise<string | null> {
  if (!storagePath) return null;
  try {
    const storageBundle = await getSafeFirebaseStorageModule();
    if (!storageBundle) return null;
    return await storageBundle.storageMod.getDownloadURL(storageBundle.storageMod.ref(storageBundle.storage, storagePath));
  } catch {
    return null;
  }
}

export async function deleteStorageFileByUrl(urlOrPath: string): Promise<void> {
  if (!urlOrPath || urlOrPath.startsWith('data:')) return;
  try {
    const storageBundle = await getSafeFirebaseStorageModule();
    if (!storageBundle) return;
    const ref = storageBundle.storageMod.ref(storageBundle.storage, urlOrPath);
    await storageBundle.storageMod.deleteObject(ref);
  } catch {}
}

export const USER_STORAGE_QUOTA_BYTES = 250 * 1024 * 1024; // 250 MB per adult account

export async function recordUserStorageDelta(
  uid: string,
  bytesDelta: number,
  fileDelta: number
): Promise<number> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== uid || isFirestoreOffline()) {
    return 0;
  }
  try {
    const usageRef = doc(db, 'storageUsage', uid);
    const snap = await getDocs(query(collection(db, 'storageUsage'), limit(1))).catch(() => null);
    void snap;
    const docSnap = await (await import('firebase/firestore')).getDoc(usageRef).catch(() => null);
    const prevBytes = Number(docSnap?.data()?.totalBytes || 0);
    const prevFiles = Number(docSnap?.data()?.fileCount || 0);
    const nextBytes = Math.min(USER_STORAGE_QUOTA_BYTES, Math.max(0, prevBytes + bytesDelta));
    const nextFiles = Math.max(0, prevFiles + fileDelta);
    const now = Date.now();
    await setDoc(
      usageRef,
      { userId: uid, totalBytes: nextBytes, fileCount: nextFiles, updatedAt: now },
      { merge: true }
    );
    await setDoc(doc(db, 'users', uid), { storageUsedBytes: nextBytes, updatedAt: now }, { merge: true }).catch(() => {});
    return nextBytes;
  } catch {
    return 0;
  }
}

export async function uploadSocialMediaToStorage(params: {
  uid: string;
  folder: 'posts' | 'stories' | 'albums' | 'events' | 'circles';
  subId?: string;
  fileOrBlob: Blob;
  contentType: string;
  extension: string;
  fallbackDataUrl?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<{ url: string; storagePath?: string; usedStorage: boolean; sizeBytes: number }> {
  const { uid, folder, subId, fileOrBlob, contentType, extension, fallbackDataUrl, onProgress, signal } = params;
  if (signal?.aborted) {
    throw new Error('Upload cancelled.');
  }

  const sizeBytes = fileOrBlob.size || (fallbackDataUrl ? fallbackDataUrl.length : 0);

  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    if (fallbackDataUrl) {
      onProgress?.(100);
      return { url: fallbackDataUrl, usedStorage: false, sizeBytes };
    }
    if (typeof URL !== 'undefined' && fileOrBlob) {
      onProgress?.(100);
      return { url: URL.createObjectURL(fileOrBlob), usedStorage: false, sizeBytes };
    }
    throw new Error('Media upload requires an active session.');
  }

  const safeExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  const fileName = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${safeExt}`;
  const path =
    folder === 'albums' && subId
      ? `albums/${uid}/${subId}/${fileName}`
      : folder === 'circles' && subId
      ? `circles/${subId}/${uid}/${fileName}`
      : `${folder}/${uid}/${fileName}`;

  try {
    const storageBundle = await getSafeFirebaseStorageModule();
    if (!storageBundle) {
      if (fallbackDataUrl) {
        onProgress?.(100);
        return { url: fallbackDataUrl, usedStorage: false, sizeBytes };
      }
      throw new Error('Firebase Storage is unavailable.');
    }

    const { storage, storageMod } = storageBundle;
    const targetRef = storageMod.ref(storage, path);
    const task = storageMod.uploadBytesResumable(targetRef, fileOrBlob, { contentType });

    const abortHandler = () => {
      try {
        task.cancel();
      } catch {}
    };
    signal?.addEventListener('abort', abortHandler, { once: true });

    await new Promise<void>((resolve, reject) => {
      task.on(
        'state_changed',
        (snap) => {
          if (snap.totalBytes > 0) {
            const pct = Math.min(99, Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
            onProgress?.(pct);
          }
        },
        (err) => reject(err),
        () => resolve()
      );
    });
    signal?.removeEventListener('abort', abortHandler);

    const url = await storageMod.getDownloadURL(targetRef);
    onProgress?.(100);
    await recordUserStorageDelta(uid, sizeBytes, 1).catch(() => {});
    return { url, storagePath: path, usedStorage: true, sizeBytes };
  } catch (err: any) {
    if (signal?.aborted || err?.code === 'storage/canceled') {
      throw new Error('Upload cancelled.');
    }
    if (fallbackDataUrl) {
      onProgress?.(100);
      return { url: fallbackDataUrl, usedStorage: false, sizeBytes };
    }
    throw err;
  }
}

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

    if (code === 'auth/popup-blocked' && typeof window !== 'undefined' && window.top === window.self) {
      try {
        googleAuthLogger.info('GOOGLE_AUTH', 'Popup blocked; falling back to Google redirect flow');
        await signInWithRedirect(auth, loginProvider);
        return getOrCreateGuestUser();
      } catch {}
    }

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

export async function logSystemErrorToFirestore(source: string, code: string, message: string): Promise<void> {
  if (!auth.currentUser || isFirestoreOffline()) return;
  const errId = `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'systemErrors', errId), {
      id: errId,
      userId: auth.currentUser.uid,
      source: source.slice(0, 80),
      code: String(code || 'unknown').slice(0, 60),
      message: String(message || '').slice(0, 500),
      createdAt: Date.now(),
    });
  } catch {}
}

export async function savePrivateUserInfo(
  uid: string,
  info: { email?: string | null; birthYear?: number | null; birthDate?: string | null }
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
        ...(info.birthDate ? { birthDate: String(info.birthDate).slice(0, 20) } : {}),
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
        updatedAt: Date.now(),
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
      const cleanupQueries = [
        query(collection(db, 'swipes'), where('swiperId', '==', uid), limit(100)),
        query(collection(db, 'follows'), where('followerId', '==', uid), limit(100)),
        query(collection(db, 'connections'), where('participants', 'array-contains', uid), limit(100)),
        query(collection(db, 'blocks'), where('blockerId', '==', uid), limit(100)),
        query(collection(db, 'bookmarks', uid, 'items'), limit(100)),
        query(collection(db, 'mutes', uid, 'users'), limit(100)),
        query(collection(db, 'hashtagFollows', uid, 'tags'), limit(100)),
        query(collection(db, 'notifications', uid, 'items'), limit(100)),
      ];
      await Promise.all(
        cleanupQueries.map(async (q) => {
          const snap = await getDocs(q).catch(() => null);
          if (!snap) return;
          await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
        })
      );
      await deleteDoc(doc(db, 'users', uid, 'private', 'info')).catch(() => {});
      await deleteDoc(doc(db, 'notificationPreferences', uid)).catch(() => {});
      await deleteDoc(doc(db, 'storageUsage', uid)).catch(() => {});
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
        { suspended: true, isDiscoverable: false, updatedAt: Date.now() },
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
