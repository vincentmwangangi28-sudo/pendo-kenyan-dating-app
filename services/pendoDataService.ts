import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  runTransaction,
  onSnapshot,
  serverTimestamp,
  increment,
  getCountFromServer,
  type QueryDocumentSnapshot,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { getMessaging, getToken, isSupported as isMessagingSupported } from 'firebase/messaging';
import { db, auth, firebaseApp, isFirestoreOffline, uploadVerificationPhotoToStorage } from './firebase';
import { VIBE_CIRCLE_RULES } from '../src/lib/vibeCirclesData';
import type {
  AdminAuditLog,
  AppNotification,
  BoostTransaction,
  ChatMessage,
  ChatSession,
  CircleComment,
  CircleCommunity,
  CircleMembership,
  CirclePost,
  MatchProfile,
  MatchRecord,
  NotificationPreferences,
  SystemErrorLog,
  UserProfile,
  VerificationHistoryEntry,
  VerificationRequest,
  ZawadiTransaction,
} from '../types';

export function getDeterministicPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].map((s) => s.replace(/[^a-zA-Z0-9_-]/g, '')).sort().join('_');
}

function toMillis(val: any): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val.toMillis === 'function') return val.toMillis();
  if (val instanceof Date) return val.getTime();
  return Date.now();
}

export function calculateCityDistanceKm(
  coordsA?: { latitude: number; longitude: number },
  coordsB?: { latitude: number; longitude: number }
): number {
  if (!coordsA || !coordsB) return 0;
  const R = 6371;
  const dLat = ((coordsB.latitude - coordsA.latitude) * Math.PI) / 180;
  const dLon = ((coordsB.longitude - coordsA.longitude) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((coordsA.latitude * Math.PI) / 180) *
      Math.cos((coordsB.latitude * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(1, Math.round(R * c));
}

export interface DiscoveryFilters {
  city?: string;
  vibeCircle?: string;
  interest?: string;
  language?: string;
  lookingFor?: string; // 'Everyone' | 'Women' | 'Men' | 'Non-binary'
  minAge?: number;
  maxAge?: number;
  verifiedOnly?: boolean;
}

export async function fetchDiscoverableProfilesPage(params: {
  currentUid?: string;
  currentCoordinates?: { latitude: number; longitude: number };
  blockedUserIds?: string[];
  filters?: DiscoveryFilters;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  pageSize?: number;
}): Promise<{
  profiles: MatchProfile[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return { profiles: [], lastDoc: null, hasMore: false };
  }

  const pageSize = params.pageSize ?? 12;
  const fetchLimit = Math.min(40, Math.max(pageSize, pageSize * 3));
  const constraints: any[] = [where('isDiscoverable', '==', true)];
  if (params.filters?.city && params.filters.city !== 'All') {
    constraints.push(where('location', '==', params.filters.city));
  }
  constraints.push(limit(fetchLimit));
  if (params.cursor) {
    constraints.push(startAfter(params.cursor));
  }

  try {
    const snap = await getDocs(query(collection(db, 'users'), ...constraints));
    const blockedSet = new Set(params.blockedUserIds || []);
    const profiles: MatchProfile[] = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data() as UserProfile;
      const uid = docSnap.id;
      if (uid === params.currentUid) return;
      if (blockedSet.has(uid)) return;
      if (data.suspended === true) return;
      if (data.accountStatus === 'DEACTIVATED') return;
      if (!Number.isFinite(data.age) || data.age < 18 || data.age > 99) return;
      if (data.blockedUserIds?.includes(params.currentUid || '')) return;

      const f = params.filters;
      if (f?.vibeCircle && f.vibeCircle !== 'All Vibes' && data.vibeCircle !== f.vibeCircle) return;
      if (f?.minAge && data.age < f.minAge) return;
      if (f?.maxAge && data.age > f.maxAge) return;
      if (f?.verifiedOnly && !data.isVerified) return;
      if (f?.interest && f.interest !== 'All' && !(data.interests || []).includes(f.interest)) return;
      if (f?.language && f.language !== 'All' && !(data.languages || []).includes(f.language)) return;
      if (f?.lookingFor && f.lookingFor !== 'Everyone') {
        const gender = (data.gender || '').toLowerCase();
        if (f.lookingFor === 'Women' && !['female', 'woman'].includes(gender)) return;
        if (f.lookingFor === 'Men' && !['male', 'man'].includes(gender)) return;
        if (f.lookingFor === 'Non-binary' && gender !== 'non-binary') return;
      }

      // Privacy safeguard: never expose raw GPS coordinates when profile uses CITY_ONLY privacy
      const safeCoords =
        data.locationPrivacyMode === 'PRECISE' ? data.coordinates : undefined;
      const dist =
        params.currentCoordinates && safeCoords
          ? calculateCityDistanceKm(params.currentCoordinates, safeCoords)
          : 5;

      const badges: MatchProfile['badges'] = [];
      if (data.isVerified) badges.push('Verified');
      if (data.boostExpiresAt && data.boostExpiresAt > Date.now()) badges.push('Top Pick');

      profiles.push({
        id: uid,
        name: data.name || 'Pendo Member',
        age: data.age,
        location: data.location || 'Kenya',
        neighborhood: data.neighborhood,
        zodiacSign: data.zodiacSign,
        bio: data.bio || '',
        interests: Array.isArray(data.interests) ? data.interests : [],
        languages: Array.isArray(data.languages) ? data.languages : [],
        gender: data.gender,
        lookingFor: data.lookingFor,
        photoUrl: data.photoUrl || '',
        photoUrls: data.photoUrls,
        voiceUrl: data.voiceUrl,
        distance: dist,
        isVerified: Boolean(data.isVerified),
        verificationStatus: data.verificationStatus || 'UNVERIFIED',
        trustScore: data.trustScore || 0,
        subscriptionTier: 'FREE',
        vibeCircle: data.vibeCircle,
        boostExpiresAt: data.boostExpiresAt,
        badges,
        coordinates: safeCoords,
      });
    });

    // Prioritize active boosted profiles
    const now = Date.now();
    profiles.sort((a, b) => {
      const aBoosted = Boolean(a.boostExpiresAt && a.boostExpiresAt > now);
      const bBoosted = Boolean(b.boostExpiresAt && b.boostExpiresAt > now);
      if (aBoosted !== bBoosted) return aBoosted ? -1 : 1;
      return (b.trustScore || 0) - (a.trustScore || 0);
    });

    const pagedProfiles = profiles.slice(0, pageSize);
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return {
      profiles: pagedProfiles,
      lastDoc,
      hasMore: snap.docs.length === fetchLimit || profiles.length > pageSize,
    };
  } catch {
    return { profiles: [], lastDoc: null, hasMore: false };
  }
}

export async function fetchUserSwipesAndMatches(uid: string): Promise<{
  likedIds: string[];
  passedIds: string[];
  incomingLikeUserIds: string[];
  matches: MatchRecord[];
}> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return { likedIds: [], passedIds: [], incomingLikeUserIds: [], matches: [] };
  }

  try {
    const [outgoingSnap, incomingSnap, matchesSnap] = await Promise.all([
      getDocs(query(collection(db, 'swipes'), where('userId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'swipes'), where('targetId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'matches'), where('participants', 'array-contains', uid), limit(100))),
    ]);

    const likedIds: string[] = [];
    const passedIds: string[] = [];
    outgoingSnap.forEach((d) => {
      const data = d.data() as any;
      if (data.action === 'LIKE' && data.targetId) likedIds.push(data.targetId);
      if (data.action === 'PASS' && data.targetId) passedIds.push(data.targetId);
    });

    const incomingLikeUserIds: string[] = [];
    incomingSnap.forEach((d) => {
      const data = d.data() as any;
      if (data.action === 'LIKE' && data.userId) incomingLikeUserIds.push(data.userId);
    });

    const matches: MatchRecord[] = [];
    matchesSnap.forEach((d) => {
      const data = d.data() as MatchRecord;
      if (data.status === 'MATCHED') {
        matches.push({ ...data, id: d.id });
      }
    });
    matches.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    return { likedIds, passedIds, incomingLikeUserIds, matches };
  } catch {
    return { likedIds: [], passedIds: [], incomingLikeUserIds: [], matches: [] };
  }
}

export async function expressInterestTransactional(params: {
  currentUser: UserProfile;
  currentUid: string;
  targetProfile: MatchProfile;
}): Promise<{ matched: boolean; match?: MatchRecord; sessionId?: string }> {
  const { currentUser, currentUid, targetProfile } = params;
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return { matched: false };
  }

  const targetUid = targetProfile.id;
  if (!targetUid || targetUid === currentUid) return { matched: false };
  if (currentUser.blockedUserIds?.includes(targetUid)) {
    throw new Error('You have blocked this member. Unblock them in Settings first.');
  }

  const now = Date.now();
  const swipeId = `${currentUid}_${targetUid}`;
  const reverseSwipeId = `${targetUid}_${currentUid}`;
  const pairId = getDeterministicPairId(currentUid, targetUid);

  // 1. Persist directional LIKE swipe first so security rules can verify mutual existence atomically
  await setDoc(doc(db, 'swipes', swipeId), {
    userId: currentUid,
    targetId: targetUid,
    targetName: targetProfile.name.slice(0, 80),
    action: 'LIKE',
    createdAt: now,
  });

  // 2. Run atomic transaction checking if target already liked current user
  const matchResult = await runTransaction(db, async (tx) => {
    const reverseSnap = await tx.get(doc(db, 'swipes', reverseSwipeId));
    if (!reverseSnap.exists() || reverseSnap.data()?.action !== 'LIKE') {
      return { matched: false as const };
    }

    const matchRef = doc(db, 'matches', pairId);
    const existingMatch = await tx.get(matchRef);
    const sortedParticipants = [currentUid, targetUid].sort();
    const matchRecord: MatchRecord = {
      id: pairId,
      participants: sortedParticipants,
      participantNames: {
        [currentUid]: currentUser.name || 'Member',
        [targetUid]: targetProfile.name || 'Member',
      },
      participantPhotos: {
        [currentUid]: currentUser.photoUrl || '',
        [targetUid]: targetProfile.photoUrl || '',
      },
      status: 'MATCHED',
      initiatedBy: currentUid,
      createdAt: existingMatch.exists() ? Number(existingMatch.data()?.createdAt || now) : now,
      updatedAt: now,
    };

    if (!existingMatch.exists() || existingMatch.data()?.status !== 'MATCHED') {
      tx.set(matchRef, matchRecord);
    }

    const sessionRef = doc(db, 'chatSessions', pairId);
    const sessionSnap = await tx.get(sessionRef);
    if (!sessionSnap.exists()) {
      tx.set(sessionRef, {
        participants: sortedParticipants,
        matchName: `${currentUser.name} & ${targetProfile.name}`.slice(0, 100),
        isGroup: false,
        isMatched: true,
        matchPhoto: (targetProfile.photoUrl || '').slice(0, 2048),
        lastMessage: 'Mutual match! Say Jambo safely.',
        unreadCounts: {
          [currentUid]: 0,
          [targetUid]: 1,
        },
        lastReadAt: {
          [currentUid]: now,
          [targetUid]: 0,
        },
        updaterId: currentUid,
        updatedAt: now,
      });
    }

    return { matched: true as const, match: matchRecord, sessionId: pairId };
  });

  // 3. Deliver deduplicated notifications
  if (matchResult.matched) {
    await Promise.all([
      sendNotificationWithDedupe({
        recipientUid: targetUid,
        senderId: currentUid,
        type: 'MATCH',
        title: `New Mutual Match: ${currentUser.name}`,
        body: `${currentUser.name} liked you back! Start a conversation safely.`,
        dedupeKey: `match_${pairId}_${targetUid}`,
        targetId: pairId,
      }),
      sendNotificationWithDedupe({
        recipientUid: currentUid,
        senderId: currentUid,
        type: 'MATCH',
        title: `You matched with ${targetProfile.name}!`,
        body: `Mutual interest confirmed. Say Jambo in Messages.`,
        dedupeKey: `match_${pairId}_${currentUid}`,
        targetId: pairId,
      }),
    ]).catch(() => {});
  } else {
    await sendNotificationWithDedupe({
      recipientUid: targetUid,
      senderId: currentUid,
      type: 'LIKE',
      title: 'Someone expressed interest in you',
      body: `${currentUser.name} liked your Pendo profile. Check Discover to see if you vibe.`,
      dedupeKey: `like_${currentUid}_${targetUid}`,
      targetId: currentUid,
    }).catch(() => {});
  }

  return matchResult;
}

export async function removeInterestInFirestore(currentUid: string, targetUid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  await deleteDoc(doc(db, 'swipes', `${currentUid}_${targetUid}`)).catch(() => {});
}

export async function recordPassSwipeInFirestore(currentUid: string, targetProfile: MatchProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  await setDoc(doc(db, 'swipes', `${currentUid}_${targetProfile.id}`), {
    userId: currentUid,
    targetId: targetProfile.id,
    targetName: targetProfile.name.slice(0, 80),
    action: 'PASS',
    createdAt: Date.now(),
  }).catch(() => {});
}

export async function unmatchUserInFirestore(currentUid: string, partnerUid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  const pairId = getDeterministicPairId(currentUid, partnerUid);
  const now = Date.now();
  await updateDoc(doc(db, 'matches', pairId), {
    status: 'UNMATCHED',
    unmatchedBy: currentUid,
    updatedAt: now,
  }).catch(() => {});
  await updateDoc(doc(db, 'chatSessions', pairId), {
    isMatched: false,
    lastMessage: 'This connection was unmatched.',
    updaterId: currentUid,
    updatedAt: now,
  }).catch(() => {});
}

const partnerProfileCache = new Map<string, { name: string; photoUrl: string; cachedAt: number }>();
const PARTNER_CACHE_TTL_MS = 5 * 60 * 1000;

export function subscribeToUserChatSessions(
  uid: string,
  onSessions: (sessions: ChatSession[]) => void
): Unsubscribe {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    onSessions([]);
    return () => {};
  }

  const q = query(
    collection(db, 'chatSessions'),
    where('participants', 'array-contains', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    async (snap) => {
      const now = Date.now();
      const rawSessions = snap.docs.map((d) => ({ id: d.id, data: d.data() as any }));
      const partnerUidsToFetch = Array.from(
        new Set(
          rawSessions
            .filter((item) => !item.data.isGroup && Array.isArray(item.data.participants) && item.data.participants.length === 2)
            .map((item) => (item.data.participants as string[]).find((p) => p !== uid))
            .filter((pid): pid is string => {
              if (!pid) return false;
              const cached = partnerProfileCache.get(pid);
              return !cached || now - cached.cachedAt >= PARTNER_CACHE_TTL_MS;
            })
        )
      );

      if (partnerUidsToFetch.length > 0) {
        await Promise.all(
          partnerUidsToFetch.map(async (partnerUid) => {
            try {
              const partnerDoc = await getDoc(doc(db, 'users', partnerUid));
              if (partnerDoc.exists()) {
                const partnerData = partnerDoc.data() as UserProfile;
                partnerProfileCache.set(partnerUid, {
                  name: partnerData.name || 'Pendo Chat',
                  photoUrl: partnerData.photoUrl || '',
                  cachedAt: Date.now(),
                });
              }
            } catch {}
          })
        );
      }

      const sessions: ChatSession[] = rawSessions.map(({ id, data }) => {
        const participants: string[] = Array.isArray(data.participants) ? data.participants : [];
        let displayName = data.matchName || 'Pendo Chat';
        let displayPhoto = data.matchPhoto || '';

        if (!data.isGroup && participants.length === 2) {
          const partnerUid = participants.find((p) => p !== uid);
          const cached = partnerUid ? partnerProfileCache.get(partnerUid) : undefined;
          if (cached) {
            displayName = cached.name || displayName;
            displayPhoto = cached.photoUrl || displayPhoto;
          }
        }

        const unreadCounts = (data.unreadCounts || {}) as Record<string, number>;
        return {
          matchId: id,
          participants,
          isGroup: Boolean(data.isGroup),
          isVenue: Boolean(data.isVenue),
          isMatched: data.isMatched !== false,
          matchName: displayName,
          matchPhoto: displayPhoto,
          lastMessage: String(data.lastMessage || ''),
          unreadCount: Number(unreadCounts[uid] || 0),
          unreadCounts,
          lastReadAt: data.lastReadAt || {},
          updatedAt: toMillis(data.updatedAt),
          messages: [],
        };
      });
      sessions.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      onSessions(sessions);
    },
    () => {
      onSessions([]);
    }
  );
}

export function subscribeToChatMessages(
  sessionId: string,
  pageSize: number,
  onMessages: (messages: ChatMessage[], oldestDoc: QueryDocumentSnapshot<DocumentData> | null, hasMore: boolean) => void
): Unsubscribe {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    onMessages([], null, false);
    return () => {};
  }

  const q = query(
    collection(db, 'chatSessions', sessionId, 'messages'),
    orderBy('timestamp', 'desc'),
    limit(pageSize)
  );

  return onSnapshot(
    q,
    (snap) => {
      const uid = auth.currentUser?.uid;
      const items: ChatMessage[] = snap.docs
        .map((d) => {
          const data = d.data() as any;
          return {
            id: d.id,
            senderId: data.senderId === uid ? 'me' : String(data.senderId || ''),
            senderName: data.senderName,
            text: String(data.text || ''),
            imageUrl: data.imageUrl,
            audioUrl: data.audioUrl,
            timestamp: new Date(toMillis(data.timestamp)),
            isSystem: Boolean(data.isSystem),
            status: data.status || 'delivered',
            translation: data.translation,
            reactions: data.reactions,
            userReaction: data.userReaction,
          } as ChatMessage;
        })
        .reverse();

      const oldestDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onMessages(items, oldestDoc, snap.docs.length === pageSize);
    },
    () => {
      onMessages([], null, false);
    }
  );
}

export async function loadOlderChatMessages(
  sessionId: string,
  oldestDoc: QueryDocumentSnapshot<DocumentData>,
  pageSize = 25
): Promise<{ messages: ChatMessage[]; oldestDoc: QueryDocumentSnapshot<DocumentData> | null; hasMore: boolean }> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return { messages: [], oldestDoc: null, hasMore: false };
  }
  const q = query(
    collection(db, 'chatSessions', sessionId, 'messages'),
    orderBy('timestamp', 'desc'),
    startAfter(oldestDoc),
    limit(pageSize)
  );
  const snap = await getDocs(q);
  const uid = auth.currentUser.uid;
  const messages: ChatMessage[] = snap.docs
    .map((d) => {
      const data = d.data() as any;
      return {
        id: d.id,
        senderId: data.senderId === uid ? 'me' : String(data.senderId || ''),
        senderName: data.senderName,
        text: String(data.text || ''),
        imageUrl: data.imageUrl,
        audioUrl: data.audioUrl,
        timestamp: new Date(toMillis(data.timestamp)),
        isSystem: Boolean(data.isSystem),
        status: data.status || 'delivered',
        translation: data.translation,
        reactions: data.reactions,
        userReaction: data.userReaction,
      };
    })
    .reverse();
  const nextOldest = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return { messages, oldestDoc: nextOldest, hasMore: snap.docs.length === pageSize };
}

export async function sendFirestoreChatMessage(params: {
  sessionId: string;
  senderUid: string;
  senderName: string;
  participants: string[];
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  isSystem?: boolean;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;

  const { sessionId, senderUid, senderName, participants, text, imageUrl, audioUrl, isSystem } = params;
  const now = Date.now();
  const sessionRef = doc(db, 'chatSessions', sessionId);
  const sessionSnap = await getDoc(sessionRef);

  const existingUnread = (sessionSnap.exists() ? sessionSnap.data()?.unreadCounts : {}) || {};
  const nextUnread: Record<string, number> = { ...existingUnread, [senderUid]: 0 };
  for (const pid of participants) {
    if (pid !== senderUid) {
      nextUnread[pid] = Number(existingUnread[pid] || 0) + 1;
    }
  }

  await addDoc(collection(db, 'chatSessions', sessionId, 'messages'), {
    senderId: senderUid,
    senderName: senderName.slice(0, 100),
    text: text.slice(0, 2000),
    ...(imageUrl ? { imageUrl: imageUrl.slice(0, 195_000) } : {}),
    ...(audioUrl ? { audioUrl: audioUrl.slice(0, 440_000) } : {}),
    status: 'delivered',
    isSystem: Boolean(isSystem),
    timestamp: serverTimestamp(),
  });

  const previewText = (text || (audioUrl ? 'Voice note' : imageUrl ? 'Photo' : '')).slice(0, 200);
  if (sessionSnap.exists()) {
    await updateDoc(sessionRef, {
      lastMessage: previewText,
      updaterId: senderUid,
      updatedAt: now,
      unreadCounts: nextUnread,
    });
  } else {
    await setDoc(sessionRef, {
      participants,
      matchName: senderName.slice(0, 100),
      isGroup: participants.length > 2,
      lastMessage: previewText,
      unreadCounts: nextUnread,
      updaterId: senderUid,
      updatedAt: now,
    });
  }

  // Notify recipient(s)
  for (const pid of participants) {
    if (pid !== senderUid && !isSystem) {
      await sendNotificationWithDedupe({
        recipientUid: pid,
        senderId: senderUid,
        type: 'MESSAGE',
        title: `New message from ${senderName}`,
        body: previewText || 'Sent you a message on Pendo.',
        dedupeKey: `msg_${sessionId}_${Math.floor(now / 15000)}`,
        targetId: sessionId,
      }).catch(() => {});
    }
  }
}

export async function markChatSessionReadInFirestore(sessionId: string, myUid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  try {
    const sessionRef = doc(db, 'chatSessions', sessionId);
    const snap = await getDoc(sessionRef);
    if (!snap.exists()) return;
    const data = snap.data() as any;
    const unreadCounts = { ...(data.unreadCounts || {}), [myUid]: 0 };
    const lastReadAt = { ...(data.lastReadAt || {}), [myUid]: Date.now() };
    await updateDoc(sessionRef, { unreadCounts, lastReadAt });

    // Mark latest incoming messages as read
    const msgsSnap = await getDocs(
      query(collection(db, 'chatSessions', sessionId, 'messages'), orderBy('timestamp', 'desc'), limit(15))
    );
    const updates: Promise<void>[] = [];
    msgsSnap.forEach((m) => {
      const mData = m.data() as any;
      if (mData.senderId !== myUid && mData.status !== 'read') {
        updates.push(updateDoc(doc(db, 'chatSessions', sessionId, 'messages', m.id), { status: 'read' }).catch(() => {}));
      }
    });
    await Promise.all(updates);
  } catch {}
}

export async function updateChatMessageReactionInFirestore(
  sessionId: string,
  messageId: string,
  reactions: Record<string, number>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  try {
    await updateDoc(doc(db, 'chatSessions', sessionId, 'messages', messageId), {
      reactions,
    });
  } catch (e) {
    console.warn('Could not persist message reaction:', e);
  }
}

// --- Community Circles ---
export async function ensureOfficialCirclesLoaded(currentUid?: string): Promise<{
  circles: CircleCommunity[];
  joinedCircleIds: string[];
}> {
  if (!auth.currentUser || isFirestoreOffline()) {
    return { circles: [], joinedCircleIds: [] };
  }

  const snap = await getDocs(query(collection(db, 'circles'), limit(50))).catch(() => null);
  const existingCircles: CircleCommunity[] = [];
  snap?.forEach((d) => {
    existingCircles.push({ ...(d.data() as CircleCommunity), id: d.id });
  });

  // Seed official circles if collection is empty
  if (existingCircles.length === 0 && !auth.currentUser.isAnonymous) {
    const now = Date.now();
    for (const [idx, rule] of Object.values(VIBE_CIRCLE_RULES).entries()) {
      const id = `circle_${rule.groupChatId}`;
      const seeded: CircleCommunity = {
        id,
        name: rule.name,
        tagline: rule.tagline,
        description: rule.description,
        category: 'Kenyan Vibe Circle',
        photoUrl: '',
        ownerId: auth.currentUser.uid,
        moderatorIds: [auth.currentUser.uid],
        minAge: rule.minAge,
        minTrustScore: rule.minTrustScore,
        memberCount: 1,
        isOfficial: true,
        createdAt: now + idx,
      };
      await setDoc(doc(db, 'circles', id), seeded).catch(() => {});
      existingCircles.push(seeded);
    }
  }

  const joinedCircleIds: string[] = [];
  if (currentUid && !auth.currentUser.isAnonymous) {
    await Promise.all(
      existingCircles.map(async (c) => {
        const memberSnap = await getDoc(doc(db, 'circles', c.id, 'members', currentUid)).catch(() => null);
        if (memberSnap?.exists()) joinedCircleIds.push(c.id);
      })
    );
  }

  return { circles: existingCircles, joinedCircleIds };
}

export async function createCircleCommunityInFirestore(params: {
  ownerUid: string;
  ownerName: string;
  ownerPhoto: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
}): Promise<CircleCommunity> {
  const now = Date.now();
  const id = `circle_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const circle: CircleCommunity = {
    id,
    name: params.name.trim().slice(0, 80),
    tagline: params.tagline.trim().slice(0, 160),
    description: params.description.trim().slice(0, 1200),
    category: params.category.trim().slice(0, 64) || 'Interest Circle',
    photoUrl: '',
    ownerId: params.ownerUid,
    moderatorIds: [params.ownerUid],
    minAge: 18,
    minTrustScore: 0,
    memberCount: 1,
    isOfficial: false,
    createdAt: now,
  };

  if (auth.currentUser && !auth.currentUser.isAnonymous && !isFirestoreOffline()) {
    await setDoc(doc(db, 'circles', id), circle);
    const membership: CircleMembership = {
      circleId: id,
      userId: params.ownerUid,
      userName: params.ownerName.slice(0, 80),
      userPhoto: params.ownerPhoto.slice(0, 2048),
      role: 'OWNER',
      joinedAt: now,
    };
    await setDoc(doc(db, 'circles', id, 'members', params.ownerUid), membership);
  }
  return circle;
}

export async function joinCircleInFirestore(params: {
  circleId: string;
  userId: string;
  userName: string;
  userPhoto: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  const now = Date.now();
  const memberRef = doc(db, 'circles', params.circleId, 'members', params.userId);
  const snap = await getDoc(memberRef);
  if (snap.exists()) return;
  await setDoc(memberRef, {
    circleId: params.circleId,
    userId: params.userId,
    userName: params.userName.slice(0, 80),
    userPhoto: params.userPhoto.slice(0, 2048),
    role: 'MEMBER',
    joinedAt: now,
  });
  await updateDoc(doc(db, 'circles', params.circleId), { memberCount: increment(1) }).catch(() => {});
}

export async function leaveCircleInFirestore(circleId: string, userId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  await deleteDoc(doc(db, 'circles', circleId, 'members', userId));
  await updateDoc(doc(db, 'circles', circleId), { memberCount: increment(-1) }).catch(() => {});
}

export async function listCircleMembersFromFirestore(circleId: string): Promise<CircleMembership[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(query(collection(db, 'circles', circleId, 'members'), limit(100))).catch(() => null);
  const members: CircleMembership[] = [];
  snap?.forEach((d) => members.push(d.data() as CircleMembership));
  return members;
}

export async function removeCircleMemberInFirestore(circleId: string, targetUserId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  await deleteDoc(doc(db, 'circles', circleId, 'members', targetUserId));
  await updateDoc(doc(db, 'circles', circleId), { memberCount: increment(-1) }).catch(() => {});
}

export async function listCirclePostsFromFirestore(circleId: string): Promise<CirclePost[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(
    query(collection(db, 'circles', circleId, 'posts'), orderBy('createdAt', 'desc'), limit(40))
  ).catch(() => null);
  const posts: CirclePost[] = [];
  snap?.forEach((d) => {
    const data = d.data() as CirclePost;
    if (!data.removed) posts.push({ ...data, id: d.id });
  });
  return posts;
}

export async function createCirclePostInFirestore(params: {
  circleId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  authorVerified?: boolean;
  content: string;
}): Promise<CirclePost> {
  const now = Date.now();
  const id = `post_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const post: CirclePost = {
    id,
    circleId: params.circleId,
    authorId: params.authorId,
    authorName: params.authorName.slice(0, 80),
    authorPhoto: params.authorPhoto.slice(0, 2048),
    authorVerified: Boolean(params.authorVerified),
    content: params.content.trim().slice(0, 1500),
    likesCount: 0,
    commentsCount: 0,
    createdAt: now,
  };
  if (auth.currentUser && !auth.currentUser.isAnonymous && !isFirestoreOffline()) {
    await setDoc(doc(db, 'circles', params.circleId, 'posts', id), post);
  }
  return post;
}

export async function toggleCirclePostLikeInFirestore(circleId: string, postId: string, uid: string): Promise<boolean> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return false;
  const likeRef = doc(db, 'circles', circleId, 'posts', postId, 'likes', uid);
  const snap = await getDoc(likeRef);
  if (snap.exists()) {
    await deleteDoc(likeRef);
    await updateDoc(doc(db, 'circles', circleId, 'posts', postId), { likesCount: increment(-1) }).catch(() => {});
    return false;
  }
  await setDoc(likeRef, { userId: uid, createdAt: Date.now() });
  await updateDoc(doc(db, 'circles', circleId, 'posts', postId), { likesCount: increment(1) }).catch(() => {});
  return true;
}

export async function deleteCirclePostInFirestore(circleId: string, postId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  await deleteDoc(doc(db, 'circles', circleId, 'posts', postId));
}

export async function listCircleCommentsFromFirestore(circleId: string, postId: string): Promise<CircleComment[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(
    query(collection(db, 'circles', circleId, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'), limit(40))
  ).catch(() => null);
  const comments: CircleComment[] = [];
  snap?.forEach((d) => comments.push({ ...(d.data() as CircleComment), id: d.id }));
  return comments;
}

export async function addCircleCommentInFirestore(params: {
  circleId: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  content: string;
}): Promise<CircleComment> {
  const now = Date.now();
  const id = `cmt_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const comment: CircleComment = {
    id,
    circleId: params.circleId,
    postId: params.postId,
    authorId: params.authorId,
    authorName: params.authorName.slice(0, 80),
    authorPhoto: params.authorPhoto.slice(0, 2048),
    content: params.content.trim().slice(0, 600),
    createdAt: now,
  };
  if (auth.currentUser && !auth.currentUser.isAnonymous && !isFirestoreOffline()) {
    await setDoc(doc(db, 'circles', params.circleId, 'posts', params.postId, 'comments', id), comment);
    await updateDoc(doc(db, 'circles', params.circleId, 'posts', params.postId), {
      commentsCount: increment(1),
    }).catch(() => {});
  }
  return comment;
}

// --- Pendo Ngao Verification Queue (NEVER auto-approves on client) ---
export async function submitNgaoVerificationRequest(params: {
  uid: string;
  userName: string;
  method: 'LIVE_SELFIE' | 'IDENTITY_DOCUMENT';
  selfieDataUrl: string;
  aiLivenessPassed: boolean;
  aiLivenessNote: string;
}): Promise<VerificationRequest> {
  const now = Date.now();
  const reqId = `vr_${params.uid.slice(0, 18)}_${now}`;
  const uploaded = await uploadVerificationPhotoToStorage(params.uid, params.selfieDataUrl);

  const reqRecord: VerificationRequest = {
    id: reqId,
    userId: params.uid,
    userName: params.userName.slice(0, 80),
    method: params.method,
    ...(uploaded.storagePath ? { selfieStoragePath: uploaded.storagePath } : {}),
    selfiePreviewUrl: uploaded.previewDataUrl,
    aiLivenessPassed: params.aiLivenessPassed,
    aiLivenessNote: params.aiLivenessNote.slice(0, 500),
    status: 'PENDING',
    submittedAt: now,
    retentionExpiresAt: now + 90 * 24 * 60 * 60 * 1000, // 90 days retention notice
  };

  if (auth.currentUser && !auth.currentUser.isAnonymous && !isFirestoreOffline()) {
    await setDoc(doc(db, 'verificationRequests', reqId), reqRecord);
    const histId = `vh_${now}`;
    const hist: VerificationHistoryEntry = {
      id: histId,
      userId: params.uid,
      action: 'SUBMITTED',
      actorId: params.uid,
      note: `Verification submitted via ${params.method}. Pending admin review.`,
      createdAt: now,
    };
    await setDoc(doc(db, 'verificationHistory', params.uid, 'events', histId), hist);
    await setDoc(
      doc(db, 'users', params.uid),
      {
        verificationStatus: 'PENDING',
        verificationMethod: params.method,
        verificationSubmittedAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
  }

  return reqRecord;
}

export async function fetchUserVerificationStatus(uid: string): Promise<{
  latestRequest: VerificationRequest | null;
  history: VerificationHistoryEntry[];
}> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return { latestRequest: null, history: [] };
  }
  const [reqSnap, histSnap] = await Promise.all([
    getDocs(query(collection(db, 'verificationRequests'), where('userId', '==', uid), orderBy('submittedAt', 'desc'), limit(5))).catch(() => null),
    getDocs(query(collection(db, 'verificationHistory', uid, 'events'), orderBy('createdAt', 'desc'), limit(20))).catch(() => null),
  ]);

  let latestRequest: VerificationRequest | null = null;
  if (reqSnap && !reqSnap.empty) {
    const first = reqSnap.docs[0];
    latestRequest = { ...(first.data() as VerificationRequest), id: first.id };
  }

  const history: VerificationHistoryEntry[] = [];
  histSnap?.forEach((d) => history.push({ ...(d.data() as VerificationHistoryEntry), id: d.id }));
  return { latestRequest, history };
}

export async function reviewNgaoVerificationRequest(params: {
  requestId: string;
  targetUserId: string;
  decision: 'APPROVED' | 'REJECTED';
  reason: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  const now = Date.now();
  const isApproved = params.decision === 'APPROVED';

  await updateDoc(doc(db, 'verificationRequests', params.requestId), {
    status: params.decision,
    reviewedAt: now,
    reviewedBy: params.adminUid,
    reviewerReason: params.reason.slice(0, 500),
  });

  await setDoc(
    doc(db, 'users', params.targetUserId),
    {
      isVerified: isApproved,
      verificationStatus: params.decision,
      verificationNote: params.reason.slice(0, 500),
      verificationReviewedAt: now,
      updatedAt: now,
    },
    { merge: true }
  );

  const histId = `vh_${now}`;
  await setDoc(doc(db, 'verificationHistory', params.targetUserId, 'events', histId), {
    id: histId,
    userId: params.targetUserId,
    action: params.decision,
    actorId: params.adminUid,
    note: params.reason || (isApproved ? 'Verified by Pendo Admin.' : 'Verification rejected.'),
    createdAt: now,
  });

  await sendNotificationWithDedupe({
    recipientUid: params.targetUserId,
    senderId: params.adminUid,
    type: 'VERIFICATION',
    title: isApproved ? 'Pendo Ngao Verified Badge Approved' : 'Verification Review Update',
    body: isApproved
      ? 'Your identity review is approved! The Verified badge is now active on your profile.'
      : `Verification not approved: ${params.reason || 'Please submit a clearer selfie photo.'}`,
    dedupeKey: `verif_${params.requestId}_${params.decision}`,
    targetId: params.targetUserId,
  });

  await logAdminAuditAction({
    adminUid: params.adminUid,
    adminEmail: params.adminEmail,
    action: `VERIFICATION_${params.decision}`,
    targetId: params.targetUserId,
    targetType: 'VERIFICATION',
    details: params.reason || params.decision,
  });
}

// --- Notifications, Preferences, Deduplication & Optional FCM ---
const DEFAULT_PREFS = (userId: string): NotificationPreferences => ({
  userId,
  matches: true,
  messages: true,
  likes: true,
  circles: true,
  verification: true,
  account: true,
  fcmEnabled: false,
  updatedAt: Date.now(),
});

export async function getNotificationPreferences(uid: string): Promise<NotificationPreferences> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return DEFAULT_PREFS(uid);
  }
  try {
    const snap = await getDoc(doc(db, 'notificationPreferences', uid));
    if (snap.exists()) {
      return { ...DEFAULT_PREFS(uid), ...(snap.data() as Partial<NotificationPreferences>), userId: uid };
    }
  } catch {}
  return DEFAULT_PREFS(uid);
}

export async function saveNotificationPreferences(
  uid: string,
  prefs: Partial<NotificationPreferences>
): Promise<NotificationPreferences> {
  const merged: NotificationPreferences = {
    ...DEFAULT_PREFS(uid),
    ...prefs,
    userId: uid,
    updatedAt: Date.now(),
  };
  if (auth.currentUser && !auth.currentUser.isAnonymous && !isFirestoreOffline()) {
    await setDoc(doc(db, 'notificationPreferences', uid), merged, { merge: true }).catch(() => {});
  }
  return merged;
}

export async function requestAndRegisterFcmToken(uid: string): Promise<{
  supported: boolean;
  token?: string;
  reason?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, reason: 'Browser does not support push notifications.' };
  }
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) {
    return {
      supported: false,
      reason: 'VITE_FIREBASE_VAPID_KEY is not configured in environment yet; using in-app real-time notifications.',
    };
  }
  try {
    const messagingSupported = await isMessagingSupported();
    if (!messagingSupported) {
      return { supported: false, reason: 'Firebase Cloud Messaging is unsupported in this browser.' };
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      return { supported: false, reason: 'Notification permission was not granted.' };
    }
    const messaging = getMessaging(firebaseApp);
    const token = await getToken(messaging, { vapidKey });
    if (token) {
      await saveNotificationPreferences(uid, { fcmEnabled: true, fcmToken: token });
      return { supported: true, token };
    }
    return { supported: false, reason: 'No FCM token issued.' };
  } catch (err: any) {
    return { supported: false, reason: err?.message || 'Push registration unavailable.' };
  }
}

export async function sendNotificationWithDedupe(params: {
  recipientUid: string;
  senderId: string;
  type: AppNotification['type'];
  title: string;
  body: string;
  dedupeKey: string;
  targetId?: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;

  const itemId = params.dedupeKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const ref = doc(db, 'notifications', params.recipientUid, 'items', itemId);
  const existing = await getDoc(ref).catch(() => null);
  if (existing?.exists()) return; // Suppress duplicate events

  await setDoc(ref, {
    id: itemId,
    userId: params.recipientUid,
    senderId: params.senderId,
    type: params.type,
    title: params.title.slice(0, 160),
    body: params.body.slice(0, 500),
    read: false,
    dedupeKey: itemId,
    ...(params.targetId ? { targetId: params.targetId.slice(0, 128) } : {}),
    createdAt: Date.now(),
  });
}

// --- Virtual Zawadi & Boost Transaction Ledgers ---
export async function recordFreeZawadiTransaction(params: {
  senderUid: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  giftId: string;
  giftName: string;
  idempotencyKey?: string;
}): Promise<ZawadiTransaction> {
  const now = Date.now();
  const key = params.idempotencyKey || `zaw_${params.senderUid}_${params.recipientUid}_${params.giftId}_${Math.floor(now / 3000)}`;
  const txId = key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);

  const tx: ZawadiTransaction = {
    id: txId,
    senderId: params.senderUid,
    senderName: params.senderName.slice(0, 80),
    recipientId: params.recipientUid,
    recipientName: params.recipientName.slice(0, 80),
    giftId: params.giftId,
    giftName: params.giftName,
    amountKes: 0,
    currency: 'KES',
    status: 'CONFIRMED_FREE',
    idempotencyKey: txId,
    createdAt: now,
  };

  if (auth.currentUser && !auth.currentUser.isAnonymous && !isFirestoreOffline()) {
    const ref = doc(db, 'zawadiTransactions', txId);
    const snap = await getDoc(ref).catch(() => null);
    if (snap?.exists()) {
      return snap.data() as ZawadiTransaction;
    }
    await setDoc(ref, tx);
    await updateDoc(doc(db, 'users', params.senderUid), { giftsSent: increment(1) }).catch(() => {});
    await sendNotificationWithDedupe({
      recipientUid: params.recipientUid,
      senderId: params.senderUid,
      type: 'ZAWADI',
      title: `Free Virtual Zawadi from ${params.senderName}`,
      body: `${params.senderName} sent you a ${params.giftName} (KES 0 Free Community Gift).`,
      dedupeKey: txId,
      targetId: getDeterministicPairId(params.senderUid, params.recipientUid),
    }).catch(() => {});
  }
  return tx;
}

export async function recordFreeBoostTransaction(params: {
  uid: string;
  planId: string;
  planName: string;
  durationMs: number;
  idempotencyKey?: string;
}): Promise<BoostTransaction> {
  const now = Date.now();
  const key = params.idempotencyKey || `bst_${params.uid}_${params.planId}_${Math.floor(now / 5000)}`;
  const txId = key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const expiresAt = now + params.durationMs;

  const tx: BoostTransaction = {
    id: txId,
    userId: params.uid,
    planId: params.planId,
    planName: params.planName,
    paymentMethod: 'FREE_COMMUNITY',
    amountKes: 0,
    currency: 'KES',
    status: 'CONFIRMED_FREE',
    expiresAt,
    idempotencyKey: txId,
    createdAt: now,
  };

  if (auth.currentUser && !auth.currentUser.isAnonymous && !isFirestoreOffline()) {
    const ref = doc(db, 'boostTransactions', txId);
    const snap = await getDoc(ref).catch(() => null);
    if (snap?.exists()) {
      return snap.data() as BoostTransaction;
    }
    await setDoc(ref, tx);
    await setDoc(doc(db, 'users', params.uid), { boostExpiresAt: expiresAt, updatedAt: now }, { merge: true });
  }
  return tx;
}

export async function fetchUserTransactionHistory(uid: string): Promise<{
  zawadiSent: ZawadiTransaction[];
  boosts: BoostTransaction[];
}> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return { zawadiSent: [], boosts: [] };
  }
  const [zawSnap, bstSnap] = await Promise.all([
    getDocs(query(collection(db, 'zawadiTransactions'), where('senderId', '==', uid), orderBy('createdAt', 'desc'), limit(25))).catch(() => null),
    getDocs(query(collection(db, 'boostTransactions'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(25))).catch(() => null),
  ]);
  const zawadiSent: ZawadiTransaction[] = [];
  const boosts: BoostTransaction[] = [];
  zawSnap?.forEach((d) => zawadiSent.push(d.data() as ZawadiTransaction));
  bstSnap?.forEach((d) => boosts.push(d.data() as BoostTransaction));
  return { zawadiSent, boosts };
}

// --- Admin Management, Analytics, Audit Logs & System Errors ---
export async function logAdminAuditAction(params: {
  adminUid: string;
  adminEmail: string;
  action: string;
  targetId: string;
  targetType: AdminAuditLog['targetType'];
  details: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  const now = Date.now();
  const id = `aud_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const entry: AdminAuditLog = {
    id,
    adminUid: params.adminUid,
    adminEmail: params.adminEmail,
    action: params.action,
    targetId: params.targetId,
    targetType: params.targetType,
    details: params.details.slice(0, 400),
    createdAt: now,
  };
  await setDoc(doc(db, 'adminAuditLogs', id), entry).catch(() => {});
}

export async function adminSetUserSuspended(params: {
  targetUid: string;
  suspended: boolean;
  reason: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) return;
  await setDoc(
    doc(db, 'users', params.targetUid),
    {
      suspended: params.suspended,
      isDiscoverable: !params.suspended,
      updatedAt: Date.now(),
    },
    { merge: true }
  );
  await logAdminAuditAction({
    adminUid: params.adminUid,
    adminEmail: params.adminEmail,
    action: params.suspended ? 'USER_SUSPENDED' : 'USER_UNSUSPENDED',
    targetId: params.targetUid,
    targetType: 'USER',
    details: params.reason || (params.suspended ? 'Account suspended by admin.' : 'Account restored by admin.'),
  });
  await sendNotificationWithDedupe({
    recipientUid: params.targetUid,
    senderId: params.adminUid,
    type: 'ACCOUNT',
    title: params.suspended ? 'Account Suspended' : 'Account Restored',
    body: params.suspended
      ? `Your Pendo account was suspended: ${params.reason || 'Policy violation'}`
      : 'Your Pendo account access has been restored.',
    dedupeKey: `acct_susp_${params.targetUid}_${params.suspended}_${Date.now()}`,
  }).catch(() => {});
}

export async function fetchAdminControlCenterData(): Promise<{
  users: (UserProfile & { uid: string })[];
  verificationRequests: VerificationRequest[];
  circles: CircleCommunity[];
  auditLogs: AdminAuditLog[];
  systemErrors: SystemErrorLog[];
  counts: {
    totalUsers: number;
    verifiedUsers: number;
    suspendedUsers: number;
    activeMatches: number;
    totalCircles: number;
    pendingVerifications: number;
  };
}> {
  if (!auth.currentUser || auth.currentUser.isAnonymous || isFirestoreOffline()) {
    return {
      users: [],
      verificationRequests: [],
      circles: [],
      auditLogs: [],
      systemErrors: [],
      counts: {
        totalUsers: 0,
        verifiedUsers: 0,
        suspendedUsers: 0,
        activeMatches: 0,
        totalCircles: 0,
        pendingVerifications: 0,
      },
    };
  }

  const [usersSnap, verifSnap, circlesSnap, auditSnap, errSnap, matchCountSnap, userCountSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(100))).catch(() => null),
    getDocs(query(collection(db, 'verificationRequests'), orderBy('submittedAt', 'desc'), limit(60))).catch(() => null),
    getDocs(query(collection(db, 'circles'), limit(50))).catch(() => null),
    getDocs(query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(50))).catch(() => null),
    getDocs(query(collection(db, 'systemErrors'), orderBy('createdAt', 'desc'), limit(50))).catch(() => null),
    getCountFromServer(collection(db, 'matches')).catch(() => null),
    getCountFromServer(collection(db, 'users')).catch(() => null),
  ]);

  const users: (UserProfile & { uid: string })[] = [];
  let verifiedUsers = 0;
  let suspendedUsers = 0;
  usersSnap?.forEach((d) => {
    const data = d.data() as UserProfile;
    if (data.isVerified) verifiedUsers += 1;
    if (data.suspended) suspendedUsers += 1;
    users.push({ ...data, uid: d.id });
  });

  const verificationRequests: VerificationRequest[] = [];
  let pendingVerifications = 0;
  verifSnap?.forEach((d) => {
    const req = { ...(d.data() as VerificationRequest), id: d.id };
    if (req.status === 'PENDING') pendingVerifications += 1;
    verificationRequests.push(req);
  });

  const circles: CircleCommunity[] = [];
  circlesSnap?.forEach((d) => circles.push({ ...(d.data() as CircleCommunity), id: d.id }));

  const auditLogs: AdminAuditLog[] = [];
  auditSnap?.forEach((d) => auditLogs.push({ ...(d.data() as AdminAuditLog), id: d.id }));

  const systemErrors: SystemErrorLog[] = [];
  errSnap?.forEach((d) => systemErrors.push({ ...(d.data() as SystemErrorLog), id: d.id }));

  return {
    users,
    verificationRequests,
    circles,
    auditLogs,
    systemErrors,
    counts: {
      totalUsers: userCountSnap?.data().count ?? users.length,
      verifiedUsers,
      suspendedUsers,
      activeMatches: matchCountSnap?.data().count || 0,
      totalCircles: circles.length,
      pendingVerifications,
    },
  };
}
