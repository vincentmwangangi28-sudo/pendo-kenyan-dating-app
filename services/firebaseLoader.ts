import { safeStorage } from './storage';

type FirebaseBundle = {
  firebase: typeof import('./firebase');
  authMod: typeof import('firebase/auth');
  firestoreMod: typeof import('firebase/firestore');
};

let cachedBundlePromise: Promise<FirebaseBundle> | null = null;

export function loadFirebase(): Promise<FirebaseBundle> {
  if (!cachedBundlePromise) {
    cachedBundlePromise = Promise.all([
      import('./firebase'),
      import('firebase/auth'),
      import('firebase/firestore'),
    ]).then(([firebase, authMod, firestoreMod]) => ({
      firebase,
      authMod,
      firestoreMod,
    }));
  }
  return cachedBundlePromise;
}

export function hasSyncFirebaseHint(): boolean {
  if (typeof window === 'undefined') return false;
  if (safeStorage.getItem('pendo_has_firebase_session') === '1') return true;
  const pathname = (window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (pathname === '/admin') return true;
  try {
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith('firebase:redirectUser')) return true;
    }
  } catch {}
  return false;
}

export async function hasIndexedDbFirebaseSession(): Promise<boolean> {
  if (hasSyncFirebaseHint()) return true;
  if (typeof window === 'undefined' || !window.indexedDB || typeof window.indexedDB.databases !== 'function') {
    return false;
  }
  try {
    const dbs = await window.indexedDB.databases();
    return dbs.some((d) => Boolean(d.name && d.name.toLowerCase().includes('firebase')));
  } catch {
    return false;
  }
}
