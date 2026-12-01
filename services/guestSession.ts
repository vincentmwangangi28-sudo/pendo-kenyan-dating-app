import { safeStorage } from './storage';

export interface AppAuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isAnonymous: boolean;
  providerData: Array<{ providerId: string }>;
}

export const getOrCreateGuestUser = (): AppAuthUser => {
  const existingGuest = safeStorage.getItem('pendo_guest_user');
  if (existingGuest) {
    try {
      return JSON.parse(existingGuest);
    } catch {}
  }
  const guestUid = 'guest_' + Math.random().toString(36).substring(2, 11);
  const newGuest: AppAuthUser = {
    uid: guestUid,
    displayName: 'Kenyan Guest',
    email: 'guest@pendo.app',
    photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=75',
    isAnonymous: true,
    providerData: [],
  };
  safeStorage.setItem('pendo_guest_user', JSON.stringify(newGuest));
  return newGuest;
};
