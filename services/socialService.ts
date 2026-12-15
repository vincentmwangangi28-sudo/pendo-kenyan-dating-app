import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  increment,
  runTransaction,
  onSnapshot,
  arrayUnion,
  arrayRemove,
  type QueryDocumentSnapshot,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  auth,
  isFirestoreOffline,
  handleFirestoreError,
  OperationType,
  deleteStorageFileByUrl,
  recordUserStorageDelta,
} from './firebase';
import {
  getDeterministicPairId,
  sendNotificationWithDedupe,
  logAdminAuditAction,
} from './pendoDataService';
import {
  extractHashtags,
  isStoryExpired,
  STORY_TTL_MS,
  filterSearchAcrossEntities,
  calculateTrendingHashtagsFromPosts,
} from '../src/lib/socialHelpers';
import type {
  AlbumPhoto,
  AlbumVisibility,
  CircleAnnouncement,
  CircleCommunity,
  CircleJoinRequest,
  CirclePhoto,
  ConnectionRequestRecord,
  EventInviteRecord,
  EventRsvpRecord,
  EventVisibility,
  FollowRelation,
  GlobalSearchResults,
  HashtagRecord,
  MatchProfile,
  MuteRecord,
  PendoStory,
  PhotoAlbum,
  PostMediaItem,
  PostVisibility,
  ReportReason,
  SocialComment,
  SocialEvent,
  SocialFeedCategory,
  SocialPost,
  SocialReport,
  SocialReportTargetType,
  StoryViewer,
  StoryVisibility,
  UserProfile,
} from '../types';

function canUseLiveFirestore(): boolean {
  return Boolean(auth.currentUser && !auth.currentUser.isAnonymous && !isFirestoreOffline());
}

// ============================================================================
// MODULE 1 & 5: GLOBAL SOCIAL FEED, LIKES, THREADED COMMENTS, SHARES, BOOKMARKS
// ============================================================================

export async function fetchFeedPostsPage(params: {
  category: SocialFeedCategory;
  currentUid?: string;
  followingIds?: string[];
  connectionIds?: string[];
  joinedCircleIds?: string[];
  hashtagFilter?: string;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  pageSize?: number;
}): Promise<{
  posts: SocialPost[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  if (!auth.currentUser || isFirestoreOffline()) {
    return { posts: [], lastDoc: null, hasMore: false };
  }

  const pageSize = params.pageSize ?? 12;
  const tagFilter = params.hashtagFilter?.replace(/^#/, '').toLowerCase().trim();

  try {
    let q;
    if (tagFilter) {
      q = query(
        collection(db, 'posts'),
        where('visibility', '==', 'PUBLIC'),
        where('hashtags', 'array-contains', tagFilter),
        orderBy('createdAt', 'desc'),
        limit(pageSize),
        ...(params.cursor ? [startAfter(params.cursor)] : [])
      );
    } else if (params.category === 'COMMUNITIES') {
      q = query(
        collection(db, 'posts'),
        where('visibility', '==', 'COMMUNITY'),
        orderBy('createdAt', 'desc'),
        limit(pageSize),
        ...(params.cursor ? [startAfter(params.cursor)] : [])
      );
    } else {
      q = query(
        collection(db, 'posts'),
        where('visibility', '==', 'PUBLIC'),
        orderBy('createdAt', 'desc'),
        limit(pageSize),
        ...(params.cursor ? [startAfter(params.cursor)] : [])
      );
    }

    const snap = await getDocs(q);
    const posts: SocialPost[] = [];
    snap.forEach((d) => {
      const data = d.data() as SocialPost;
      if (data.removed) return;
      posts.push({ ...data, id: d.id });
    });

    // Also pull user's own or connection-scoped posts on first page of FOLLOWING / FOR_YOU
    if (!params.cursor && !tagFilter && params.currentUid && (params.category === 'FOLLOWING' || params.category === 'FOR_YOU')) {
      const connSnap = await getDocs(
        query(
          collection(db, 'posts'),
          where('allowedViewerIds', 'array-contains', params.currentUid),
          orderBy('createdAt', 'desc'),
          limit(15)
        )
      ).catch(() => null);
      const seen = new Set(posts.map((p) => p.id));
      connSnap?.forEach((d) => {
        const data = d.data() as SocialPost;
        if (!data.removed && !seen.has(d.id)) {
          posts.push({ ...data, id: d.id });
          seen.add(d.id);
        }
      });

      const ownSnap = await getDocs(
        query(collection(db, 'posts'), where('authorId', '==', params.currentUid), orderBy('createdAt', 'desc'), limit(10))
      ).catch(() => null);
      ownSnap?.forEach((d) => {
        const data = d.data() as SocialPost;
        if (!data.removed && !seen.has(d.id)) {
          posts.push({ ...data, id: d.id });
          seen.add(d.id);
        }
      });
    }

    if (params.category === 'FOLLOWING') {
      const allowedAuthors = new Set([
        ...(params.followingIds || []),
        ...(params.connectionIds || []),
        ...(params.currentUid ? [params.currentUid] : []),
      ]);
      const filtered = posts.filter((p) => allowedAuthors.has(p.authorId));
      const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      return { posts: filtered, lastDoc, hasMore: snap.docs.length === pageSize };
    }

    if (params.category === 'COMMUNITIES' && params.joinedCircleIds && params.joinedCircleIds.length > 0) {
      const joined = new Set(params.joinedCircleIds);
      posts.sort((a, b) => {
        const aJoined = a.circleId && joined.has(a.circleId) ? 1 : 0;
        const bJoined = b.circleId && joined.has(b.circleId) ? 1 : 0;
        if (aJoined !== bJoined) return bJoined - aJoined;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
    }

    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return { posts, lastDoc, hasMore: snap.docs.length === pageSize };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'posts');
    return { posts: [], lastDoc: null, hasMore: false };
  }
}

export function subscribeRecentPublicPosts(
  onPosts: (posts: SocialPost[]) => void,
  maxItems = 25
): Unsubscribe {
  if (!auth.currentUser || isFirestoreOffline()) {
    onPosts([]);
    return () => {};
  }
  const q = query(
    collection(db, 'posts'),
    where('visibility', '==', 'PUBLIC'),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SocialPost[] = [];
      snap.forEach((d) => {
        const data = d.data() as SocialPost;
        if (!data.removed) items.push({ ...data, id: d.id });
      });
      onPosts(items);
    },
    () => onPosts([])
  );
}

export async function createSocialPost(params: {
  author: UserProfile;
  authorId: string;
  content: string;
  media?: PostMediaItem[];
  visibility: PostVisibility;
  circleId?: string;
  circleName?: string;
  mentionedUserIds?: string[];
  taggedUserIds?: string[];
  connectionIds?: string[];
  sharedPost?: SocialPost;
}): Promise<SocialPost> {
  const now = Date.now();
  const postId = `spost_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanContent = params.content.trim().slice(0, 3000);
  const hashtags = extractHashtags(cleanContent);
  const allowedViewerIds =
    params.visibility === 'CONNECTIONS'
      ? Array.from(new Set([params.authorId, ...(params.connectionIds || [])])).slice(0, 250)
      : undefined;

  const post: SocialPost & { allowedViewerIds?: string[] } = {
    id: postId,
    authorId: params.authorId,
    authorName: (params.author.name || 'Pendo Member').slice(0, 80),
    authorPhoto: (params.author.photoUrl || '').slice(0, 2048),
    authorVerified: Boolean(params.author.isVerified),
    authorLocation: (params.author.location || '').slice(0, 64),
    authorCountry: (params.author.country || '').slice(0, 64),
    content: cleanContent,
    ...(params.media && params.media.length > 0 ? { media: params.media.slice(0, 4) } : {}),
    visibility: params.visibility,
    ...(allowedViewerIds ? { allowedViewerIds } : {}),
    ...(params.circleId ? { circleId: params.circleId, circleName: (params.circleName || '').slice(0, 80) } : {}),
    hashtags,
    ...(params.mentionedUserIds?.length ? { mentionedUserIds: params.mentionedUserIds.slice(0, 15) } : {}),
    ...(params.taggedUserIds?.length ? { taggedUserIds: params.taggedUserIds.slice(0, 15) } : {}),
    ...(params.sharedPost
      ? {
          sharedPostId: params.sharedPost.id,
          sharedPostAuthorName: params.sharedPost.authorName.slice(0, 80),
          sharedPostExcerpt: params.sharedPost.content.slice(0, 400),
        }
      : {}),
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    isEdited: false,
    removed: false,
    createdAt: now,
    updatedAt: now,
  };

  if (canUseLiveFirestore()) {
    try {
      await setDoc(doc(db, 'posts', postId), post);
      // Update hashtag index records for public posts
      if (params.visibility === 'PUBLIC') {
        await Promise.all(
          hashtags.map(async (tag) => {
            const tagRef = doc(db, 'hashtags', tag);
            const snap = await getDoc(tagRef).catch(() => null);
            const nextCount = Number(snap?.data()?.postsCount || 0) + 1;
            await setDoc(
              tagRef,
              { tag, displayTag: `#${tag}`, postsCount: nextCount, lastUsedAt: now },
              { merge: true }
            ).catch(() => {});
          })
        );
      }

      // Increment share count if this is a public repost
      if (params.sharedPost?.id) {
        await updateDoc(doc(db, 'posts', params.sharedPost.id), {
          sharesCount: increment(1),
        }).catch(() => {});
      }

      // Notify tagged/mentioned members (non-blocking)
      const notifyTargets = new Set([...(params.taggedUserIds || []), ...(params.mentionedUserIds || [])]);
      for (const targetUid of notifyTargets) {
        if (!targetUid || targetUid === params.authorId) continue;
        const isTagged = params.taggedUserIds?.includes(targetUid);
        await sendNotificationWithDedupe({
          recipientUid: targetUid,
          senderId: params.authorId,
          type: isTagged ? 'TAG' : 'MENTION',
          title: isTagged
            ? `${params.author.name} tagged you in a post`
            : `${params.author.name} mentioned you`,
          body: cleanContent.slice(0, 140) || 'View the post on Pendo Social Feed.',
          dedupeKey: `${isTagged ? 'tag' : 'mention'}_${postId}_${targetUid}`,
          targetId: postId,
        }).catch(() => {});
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `posts/${postId}`);
    }
  }

  return post;
}

export async function editSocialPost(params: {
  postId: string;
  content: string;
  visibility: PostVisibility;
  connectionIds?: string[];
  authorId: string;
}): Promise<void> {
  const cleanContent = params.content.trim().slice(0, 3000);
  const hashtags = extractHashtags(cleanContent);
  const allowedViewerIds =
    params.visibility === 'CONNECTIONS'
      ? Array.from(new Set([params.authorId, ...(params.connectionIds || [])])).slice(0, 250)
      : [];

  if (!canUseLiveFirestore()) return;
  try {
    await updateDoc(doc(db, 'posts', params.postId), {
      content: cleanContent,
      visibility: params.visibility,
      allowedViewerIds,
      hashtags,
      isEdited: true,
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${params.postId}`);
  }
}

export async function deleteSocialPost(post: SocialPost): Promise<void> {
  if (!canUseLiveFirestore()) return;
  try {
    await deleteDoc(doc(db, 'posts', post.id));
    if (Array.isArray(post.media)) {
      let freedBytes = 0;
      for (const item of post.media) {
        if (item.storagePath) {
          await deleteStorageFileByUrl(item.storagePath);
          freedBytes += Number(item.sizeBytes || 0);
        }
      }
      if (freedBytes > 0 && auth.currentUser?.uid === post.authorId) {
        await recordUserStorageDelta(post.authorId, -freedBytes, -post.media.length).catch(() => {});
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}`);
  }
}

export async function togglePostLike(params: {
  post: SocialPost;
  uid: string;
  userName: string;
}): Promise<boolean> {
  if (!canUseLiveFirestore()) return true;
  const likeRef = doc(db, 'posts', params.post.id, 'likes', params.uid);
  try {
    const existing = await getDoc(likeRef);
    if (existing.exists()) {
      await deleteDoc(likeRef);
      await updateDoc(doc(db, 'posts', params.post.id), { likesCount: increment(-1) }).catch(() => {});
      return false;
    }
    await setDoc(likeRef, { userId: params.uid, userName: params.userName.slice(0, 80), createdAt: Date.now() });
    await updateDoc(doc(db, 'posts', params.post.id), { likesCount: increment(1) }).catch(() => {});

    if (params.post.authorId !== params.uid) {
      await sendNotificationWithDedupe({
        recipientUid: params.post.authorId,
        senderId: params.uid,
        type: 'POST_LIKE',
        title: `${params.userName} liked your post`,
        body: params.post.content.slice(0, 120) || 'Check your post activity on Pendo.',
        dedupeKey: `plike_${params.post.id}_${params.uid}`,
        targetId: params.post.id,
      }).catch(() => {});
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `posts/${params.post.id}/likes/${params.uid}`);
    return false;
  }
}

export async function fetchUserLikedPostIds(posts: SocialPost[], uid: string): Promise<string[]> {
  if (!canUseLiveFirestore() || posts.length === 0) return [];
  const liked: string[] = [];
  await Promise.all(
    posts.slice(0, 25).map(async (post) => {
      const snap = await getDoc(doc(db, 'posts', post.id, 'likes', uid)).catch(() => null);
      if (snap?.exists()) liked.push(post.id);
    })
  );
  return liked;
}

export async function togglePostBookmark(postId: string, uid: string): Promise<boolean> {
  if (!canUseLiveFirestore()) return true;
  const ref = doc(db, 'bookmarks', uid, 'items', postId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
      return false;
    }
    await setDoc(ref, { postId, userId: uid, createdAt: Date.now() });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bookmarks/${uid}/items/${postId}`);
    return false;
  }
}

export async function fetchBookmarkedPostIds(uid: string): Promise<string[]> {
  if (!canUseLiveFirestore()) return [];
  const snap = await getDocs(query(collection(db, 'bookmarks', uid, 'items'), limit(100))).catch(() => null);
  return snap ? snap.docs.map((d) => d.id) : [];
}

export async function listPostComments(postId: string): Promise<SocialComment[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(
    query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'), limit(60))
  ).catch(() => null);
  if (!snap) return [];
  return snap.docs
    .map((d) => ({ ...(d.data() as SocialComment), id: d.id }))
    .filter((c) => !c.removed);
}

export async function addPostComment(params: {
  post: SocialPost;
  author: UserProfile;
  authorId: string;
  content: string;
  parentCommentId?: string;
}): Promise<SocialComment> {
  const now = Date.now();
  const id = `scmt_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const comment: SocialComment = {
    id,
    postId: params.post.id,
    ...(params.parentCommentId ? { parentCommentId: params.parentCommentId } : {}),
    authorId: params.authorId,
    authorName: (params.author.name || 'Pendo Member').slice(0, 80),
    authorPhoto: (params.author.photoUrl || '').slice(0, 2048),
    authorVerified: Boolean(params.author.isVerified),
    content: params.content.trim().slice(0, 1000),
    likesCount: 0,
    createdAt: now,
  };

  if (canUseLiveFirestore()) {
    try {
      await setDoc(doc(db, 'posts', params.post.id, 'comments', id), comment);
      await updateDoc(doc(db, 'posts', params.post.id), { commentsCount: increment(1) }).catch(() => {});

      if (params.post.authorId !== params.authorId) {
        await sendNotificationWithDedupe({
          recipientUid: params.post.authorId,
          senderId: params.authorId,
          type: 'POST_COMMENT',
          title: `${params.author.name} commented on your post`,
          body: comment.content.slice(0, 140),
          dedupeKey: `pcmt_${id}`,
          targetId: params.post.id,
        }).catch(() => {});
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `posts/${params.post.id}/comments/${id}`);
    }
  }
  return comment;
}

export async function toggleCommentLike(postId: string, commentId: string, uid: string): Promise<boolean> {
  if (!canUseLiveFirestore()) return true;
  const ref = doc(db, 'posts', postId, 'comments', commentId, 'likes', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await deleteDoc(ref);
    await updateDoc(doc(db, 'posts', postId, 'comments', commentId), { likesCount: increment(-1) }).catch(() => {});
    return false;
  }
  await setDoc(ref, { userId: uid, createdAt: Date.now() });
  await updateDoc(doc(db, 'posts', postId, 'comments', commentId), { likesCount: increment(1) }).catch(() => {});
  return true;
}

export async function deletePostComment(postId: string, commentId: string): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await deleteDoc(doc(db, 'posts', postId, 'comments', commentId));
  await updateDoc(doc(db, 'posts', postId), { commentsCount: increment(-1) }).catch(() => {});
}

// ============================================================================
// MODULE 2: PENDO STORIES (24H TTL + VIEWERS + REACTIONS)
// ============================================================================

export function subscribeActiveStories(
  params: { currentUid?: string },
  onStories: (stories: PendoStory[]) => void
): Unsubscribe {
  if (!auth.currentUser || isFirestoreOffline()) {
    onStories([]);
    return () => {};
  }

  const now = Date.now();
  const q = query(
    collection(db, 'stories'),
    where('visibility', '==', 'PUBLIC'),
    where('expiresAt', '>', now),
    orderBy('expiresAt', 'desc'),
    limit(40)
  );

  return onSnapshot(
    q,
    async (snap) => {
      const list: PendoStory[] = [];
      const seen = new Set<string>();
      const checkNow = Date.now();
      snap.forEach((d) => {
        const data = d.data() as PendoStory;
        if (!data.removed && !isStoryExpired(data, checkNow)) {
          list.push({ ...data, id: d.id });
          seen.add(d.id);
        }
      });

      if (params.currentUid && !auth.currentUser?.isAnonymous) {
        const ownSnap = await getDocs(
          query(
            collection(db, 'stories'),
            where('authorId', '==', params.currentUid),
            where('expiresAt', '>', checkNow),
            orderBy('expiresAt', 'desc'),
            limit(10)
          )
        ).catch(() => null);
        ownSnap?.forEach((d) => {
          const data = d.data() as PendoStory;
          if (!data.removed && !seen.has(d.id) && !isStoryExpired(data, checkNow)) {
            list.push({ ...data, id: d.id });
            seen.add(d.id);
          }
        });
      }

      list.sort((a, b) => b.createdAt - a.createdAt);
      onStories(list);
    },
    () => onStories([])
  );
}

export async function createPendoStory(params: {
  author: UserProfile;
  authorId: string;
  mediaType: 'PHOTO' | 'VIDEO';
  mediaUrl: string;
  thumbnailUrl?: string;
  storagePath?: string;
  textOverlay?: string;
  caption?: string;
  visibility: StoryVisibility;
  allowedViewerIds?: string[];
}): Promise<PendoStory> {
  const now = Date.now();
  const storyId = `story_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const allowedList =
    params.visibility !== 'PUBLIC'
      ? Array.from(new Set([params.authorId, ...(params.allowedViewerIds || [])])).slice(0, 250)
      : undefined;

  const story: PendoStory & { allowedViewerIds?: string[] } = {
    id: storyId,
    authorId: params.authorId,
    authorName: (params.author.name || 'Pendo Member').slice(0, 80),
    authorPhoto: (params.author.photoUrl || '').slice(0, 2048),
    authorVerified: Boolean(params.author.isVerified),
    mediaType: params.mediaType,
    mediaUrl: params.mediaUrl.slice(0, 2048),
    ...(params.thumbnailUrl ? { thumbnailUrl: params.thumbnailUrl.slice(0, 2048) } : {}),
    ...(params.storagePath ? { storagePath: params.storagePath } : {}),
    ...(params.textOverlay ? { textOverlay: params.textOverlay.trim().slice(0, 240) } : {}),
    ...(params.caption ? { caption: params.caption.trim().slice(0, 500) } : {}),
    visibility: params.visibility,
    ...(allowedList ? { allowedViewerIds: allowedList } : {}),
    viewersCount: 0,
    likesCount: 0,
    removed: false,
    expiresAt: now + STORY_TTL_MS,
    createdAt: now,
  };

  if (canUseLiveFirestore()) {
    try {
      await setDoc(doc(db, 'stories', storyId), story);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stories/${storyId}`);
    }
  }
  return story;
}

export async function deletePendoStory(story: PendoStory): Promise<void> {
  if (!canUseLiveFirestore()) return;
  try {
    await deleteDoc(doc(db, 'stories', story.id));
    if (story.storagePath) {
      await deleteStorageFileByUrl(story.storagePath);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `stories/${story.id}`);
  }
}

export async function recordStoryViewAndTrack(params: {
  story: PendoStory;
  viewerId: string;
  viewerName: string;
  viewerPhoto?: string;
}): Promise<boolean> {
  if (!canUseLiveFirestore()) return false;
  if (params.story.authorId === params.viewerId) return false;
  const viewRef = doc(db, 'stories', params.story.id, 'views', params.viewerId);
  const existing = await getDoc(viewRef).catch(() => null);
  if (existing?.exists()) return false;
  await setDoc(viewRef, {
    viewerId: params.viewerId,
    viewerName: params.viewerName.slice(0, 80),
    viewerPhoto: (params.viewerPhoto || '').slice(0, 2048),
    viewedAt: Date.now(),
  });
  await updateDoc(doc(db, 'stories', params.story.id), { viewersCount: increment(1) }).catch(() => {});
  return true;
}

export async function toggleStoryLike(story: PendoStory, uid: string): Promise<boolean> {
  if (!canUseLiveFirestore()) return true;
  const likeRef = doc(db, 'stories', story.id, 'likes', uid);
  const snap = await getDoc(likeRef);
  if (snap.exists()) {
    await deleteDoc(likeRef);
    await updateDoc(doc(db, 'stories', story.id), { likesCount: increment(-1) }).catch(() => {});
    return false;
  }
  await setDoc(likeRef, { userId: uid, createdAt: Date.now() });
  await updateDoc(doc(db, 'stories', story.id), { likesCount: increment(1) }).catch(() => {});
  return true;
}

export async function fetchStoryViewers(storyId: string): Promise<StoryViewer[]> {
  if (!canUseLiveFirestore()) return [];
  const snap = await getDocs(query(collection(db, 'stories', storyId, 'views'), limit(50))).catch(() => null);
  return snap ? snap.docs.map((d) => d.data() as StoryViewer) : [];
}

// ============================================================================
// MODULE 3: PHOTO ALBUMS & MEDIA GALLERY
// ============================================================================

export async function fetchUserAlbums(ownerId: string, viewerId?: string, isConnected = false): Promise<PhotoAlbum[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'albums'), where('ownerId', '==', ownerId), orderBy('updatedAt', 'desc'), limit(25))
    );
    const out: PhotoAlbum[] = [];
    snap.forEach((d) => {
      const album = { ...(d.data() as PhotoAlbum), id: d.id };
      if (album.removed) return;
      if (ownerId === viewerId || album.visibility === 'PUBLIC' || (album.visibility === 'CONNECTIONS' && isConnected)) {
        out.push(album);
      }
    });
    return out;
  } catch {
    return [];
  }
}

export async function createPhotoAlbum(params: {
  ownerId: string;
  ownerName: string;
  title: string;
  description?: string;
  visibility: AlbumVisibility;
  connectionIds?: string[];
}): Promise<PhotoAlbum> {
  const now = Date.now();
  const id = `alb_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const allowedViewerIds =
    params.visibility === 'CONNECTIONS'
      ? Array.from(new Set([params.ownerId, ...(params.connectionIds || [])])).slice(0, 250)
      : undefined;

  const album: PhotoAlbum & { allowedViewerIds?: string[] } = {
    id,
    ownerId: params.ownerId,
    ownerName: params.ownerName.slice(0, 80),
    title: params.title.trim().slice(0, 80),
    ...(params.description ? { description: params.description.trim().slice(0, 500) } : {}),
    visibility: params.visibility,
    ...(allowedViewerIds ? { allowedViewerIds } : {}),
    photosCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  if (canUseLiveFirestore()) {
    await setDoc(doc(db, 'albums', id), album);
  }
  return album;
}

export async function updatePhotoAlbum(params: {
  albumId: string;
  ownerId: string;
  title?: string;
  visibility?: AlbumVisibility;
  coverUrl?: string;
  connectionIds?: string[];
}): Promise<void> {
  if (!canUseLiveFirestore()) return;
  const patch: Record<string, any> = { updatedAt: Date.now() };
  if (params.title) patch.title = params.title.trim().slice(0, 80);
  if (params.visibility) {
    patch.visibility = params.visibility;
    patch.allowedViewerIds =
      params.visibility === 'CONNECTIONS'
        ? Array.from(new Set([params.ownerId, ...(params.connectionIds || [])])).slice(0, 250)
        : [];
  }
  if (params.coverUrl) patch.coverUrl = params.coverUrl.slice(0, 2048);
  await updateDoc(doc(db, 'albums', params.albumId), patch);
}

export async function deletePhotoAlbum(albumId: string): Promise<void> {
  if (!canUseLiveFirestore()) return;
  const photosSnap = await getDocs(query(collection(db, 'albums', albumId, 'photos'), limit(100))).catch(() => null);
  if (photosSnap) {
    for (const p of photosSnap.docs) {
      const pData = p.data() as AlbumPhoto;
      if (pData.storagePath) await deleteStorageFileByUrl(pData.storagePath);
      await deleteDoc(p.ref).catch(() => {});
    }
  }
  await deleteDoc(doc(db, 'albums', albumId));
}

export async function fetchAlbumPhotos(albumId: string): Promise<AlbumPhoto[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(
    query(collection(db, 'albums', albumId, 'photos'), orderBy('orderIndex', 'asc'), limit(80))
  ).catch(() => null);
  if (!snap) return [];
  return snap.docs.map((d) => ({ ...(d.data() as AlbumPhoto), id: d.id })).filter((p) => !p.removed);
}

export async function addAlbumPhoto(params: {
  albumId: string;
  ownerId: string;
  url: string;
  thumbnailUrl: string;
  storagePath?: string;
  caption?: string;
  orderIndex: number;
  sizeBytes?: number;
}): Promise<AlbumPhoto> {
  const now = Date.now();
  const id = `aph_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const photo: AlbumPhoto = {
    id,
    albumId: params.albumId,
    ownerId: params.ownerId,
    url: params.url.slice(0, 2048),
    thumbnailUrl: params.thumbnailUrl.slice(0, 2048),
    ...(params.storagePath ? { storagePath: params.storagePath } : {}),
    ...(params.caption ? { caption: params.caption.trim().slice(0, 300) } : {}),
    orderIndex: params.orderIndex,
    ...(typeof params.sizeBytes === 'number' ? { sizeBytes: params.sizeBytes } : {}),
    createdAt: now,
  };

  if (canUseLiveFirestore()) {
    await setDoc(doc(db, 'albums', params.albumId, 'photos', id), photo);
    await updateDoc(doc(db, 'albums', params.albumId), {
      photosCount: increment(1),
      ...(params.orderIndex === 0 ? { coverUrl: photo.thumbnailUrl } : {}),
      updatedAt: now,
    }).catch(() => {});
  }
  return photo;
}

export async function reorderAlbumPhotos(albumId: string, orderedPhotos: AlbumPhoto[]): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await Promise.all(
    orderedPhotos.map((p, idx) =>
      updateDoc(doc(db, 'albums', albumId, 'photos', p.id), { orderIndex: idx }).catch(() => {})
    )
  );
}

export async function deleteAlbumPhoto(albumId: string, photo: AlbumPhoto): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await deleteDoc(doc(db, 'albums', albumId, 'photos', photo.id));
  await updateDoc(doc(db, 'albums', albumId), { photosCount: increment(-1), updatedAt: Date.now() }).catch(() => {});
  if (photo.storagePath) {
    await deleteStorageFileByUrl(photo.storagePath);
    if (photo.sizeBytes) {
      await recordUserStorageDelta(photo.ownerId, -photo.sizeBytes, -1).catch(() => {});
    }
  }
}

// ============================================================================
// MODULE 4: FOLLOWING GRAPH, FRIEND CONNECTIONS & MUTING
// ============================================================================

export async function followUser(params: {
  currentUser: UserProfile;
  followerId: string;
  targetUser: { id: string; name: string; photoUrl?: string };
}): Promise<void> {
  if (!canUseLiveFirestore() || params.followerId === params.targetUser.id) return;
  const followId = `${params.followerId}_${params.targetUser.id}`;
  const relation: FollowRelation = {
    id: followId,
    followerId: params.followerId,
    followingId: params.targetUser.id,
    followerName: (params.currentUser.name || 'Member').slice(0, 80),
    followerPhoto: (params.currentUser.photoUrl || '').slice(0, 2048),
    followingName: (params.targetUser.name || 'Member').slice(0, 80),
    followingPhoto: (params.targetUser.photoUrl || '').slice(0, 2048),
    createdAt: Date.now(),
  };

  await setDoc(doc(db, 'follows', followId), relation);
  await updateDoc(doc(db, 'users', params.followerId), { followingCount: increment(1) }).catch(() => {});
  await sendNotificationWithDedupe({
    recipientUid: params.targetUser.id,
    senderId: params.followerId,
    type: 'FOLLOW',
    title: `${params.currentUser.name} started following you`,
    body: 'View their public profile and posts on Pendo.',
    dedupeKey: `follow_${followId}`,
    targetId: params.followerId,
  }).catch(() => {});
}

export async function unfollowUser(followerId: string, followingId: string): Promise<void> {
  if (!canUseLiveFirestore()) return;
  const followId = `${followerId}_${followingId}`;
  await deleteDoc(doc(db, 'follows', followId));
  await updateDoc(doc(db, 'users', followerId), { followingCount: increment(-1) }).catch(() => {});
}

export async function fetchFollowersAndFollowing(uid: string): Promise<{
  followers: FollowRelation[];
  following: FollowRelation[];
}> {
  if (!canUseLiveFirestore()) return { followers: [], following: [] };
  const [followersSnap, followingSnap] = await Promise.all([
    getDocs(query(collection(db, 'follows'), where('followingId', '==', uid), limit(100))).catch(() => null),
    getDocs(query(collection(db, 'follows'), where('followerId', '==', uid), limit(100))).catch(() => null),
  ]);
  return {
    followers: followersSnap ? followersSnap.docs.map((d) => d.data() as FollowRelation) : [],
    following: followingSnap ? followingSnap.docs.map((d) => d.data() as FollowRelation) : [],
  };
}

export async function sendConnectionRequest(params: {
  currentUser: UserProfile;
  requesterId: string;
  targetUser: { id: string; name: string; photoUrl?: string };
}): Promise<ConnectionRequestRecord> {
  const pairId = getDeterministicPairId(params.requesterId, params.targetUser.id);
  const now = Date.now();
  const record: ConnectionRequestRecord = {
    id: pairId,
    participants: [params.requesterId, params.targetUser.id].sort(),
    requesterId: params.requesterId,
    recipientId: params.targetUser.id,
    requesterName: (params.currentUser.name || 'Member').slice(0, 80),
    requesterPhoto: (params.currentUser.photoUrl || '').slice(0, 2048),
    recipientName: (params.targetUser.name || 'Member').slice(0, 80),
    recipientPhoto: (params.targetUser.photoUrl || '').slice(0, 2048),
    status: 'PENDING',
    createdAt: now,
    updatedAt: now,
  };

  if (canUseLiveFirestore()) {
    await setDoc(doc(db, 'connections', pairId), record);
    await sendNotificationWithDedupe({
      recipientUid: params.targetUser.id,
      senderId: params.requesterId,
      type: 'CONNECTION_REQUEST',
      title: `${params.currentUser.name} sent you a connection request`,
      body: 'Accept to view connections-only posts, albums, and events.',
      dedupeKey: `conn_req_${pairId}`,
      targetId: params.requesterId,
    }).catch(() => {});
  }
  return record;
}

export async function respondConnectionRequest(params: {
  connection: ConnectionRequestRecord;
  responderId: string;
  responderName: string;
  accept: boolean;
}): Promise<void> {
  if (!canUseLiveFirestore()) return;
  const status = params.accept ? 'ACCEPTED' : 'REJECTED';
  await updateDoc(doc(db, 'connections', params.connection.id), {
    status,
    updatedAt: Date.now(),
  });

  if (params.accept) {
    await sendNotificationWithDedupe({
      recipientUid: params.connection.requesterId,
      senderId: params.responderId,
      type: 'CONNECTION_ACCEPTED',
      title: `${params.responderName} accepted your connection request`,
      body: 'You are now connected on Pendo!',
      dedupeKey: `conn_acc_${params.connection.id}`,
      targetId: params.responderId,
    }).catch(() => {});
  }
}

export async function removeConnection(connectionId: string): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await deleteDoc(doc(db, 'connections', connectionId));
}

export async function fetchUserConnections(uid: string): Promise<ConnectionRequestRecord[]> {
  if (!canUseLiveFirestore()) return [];
  const snap = await getDocs(
    query(collection(db, 'connections'), where('participants', 'array-contains', uid), limit(100))
  ).catch(() => null);
  return snap ? snap.docs.map((d) => ({ ...(d.data() as ConnectionRequestRecord), id: d.id })) : [];
}

export async function muteUser(uid: string, targetUser: { id: string; name?: string }): Promise<void> {
  if (!canUseLiveFirestore() || uid === targetUser.id) return;
  const id = `${uid}_${targetUser.id}`;
  const rec: MuteRecord = {
    id,
    userId: uid,
    mutedUserId: targetUser.id,
    mutedUserName: (targetUser.name || 'Member').slice(0, 80),
    createdAt: Date.now(),
  };
  await setDoc(doc(db, 'mutes', uid, 'users', targetUser.id), rec);
  await updateDoc(doc(db, 'users', uid), { mutedUserIds: arrayUnion(targetUser.id) }).catch(() => {});
}

export async function unmuteUser(uid: string, targetId: string): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await deleteDoc(doc(db, 'mutes', uid, 'users', targetId)).catch(() => {});
  await updateDoc(doc(db, 'users', uid), { mutedUserIds: arrayRemove(targetId) }).catch(() => {});
}

export async function fetchMutedUserIds(uid: string): Promise<string[]> {
  if (!canUseLiveFirestore()) return [];
  const snap = await getDocs(query(collection(db, 'mutes', uid, 'users'), limit(150))).catch(() => null);
  return snap ? snap.docs.map((d) => d.id) : [];
}

// ============================================================================
// MODULE 6: PENDO EVENTS & ACTIVITIES
// ============================================================================

export async function fetchEventsPage(params: {
  visibility?: EventVisibility;
  city?: string;
  circleId?: string;
  currentUid?: string;
}): Promise<SocialEvent[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  try {
    let q;
    if (params.circleId) {
      q = query(
        collection(db, 'events'),
        where('circleId', '==', params.circleId),
        orderBy('startsAt', 'asc'),
        limit(30)
      );
    } else if (params.city && params.city !== 'All') {
      q = query(
        collection(db, 'events'),
        where('visibility', '==', 'PUBLIC'),
        where('city', '==', params.city),
        orderBy('startsAt', 'asc'),
        limit(30)
      );
    } else {
      q = query(
        collection(db, 'events'),
        where('visibility', '==', params.visibility || 'PUBLIC'),
        orderBy('startsAt', 'asc'),
        limit(30)
      );
    }
    const snap = await getDocs(q);
    const out: SocialEvent[] = [];
    const seen = new Set<string>();
    snap.forEach((d) => {
      const ev = { ...(d.data() as SocialEvent), id: d.id };
      if (!ev.removed) {
        out.push(ev);
        seen.add(d.id);
      }
    });

    if (params.currentUid && !auth.currentUser.isAnonymous && !params.circleId) {
      const connEvSnap = await getDocs(
        query(collection(db, 'events'), where('allowedViewerIds', 'array-contains', params.currentUid), limit(15))
      ).catch(() => null);
      connEvSnap?.forEach((d) => {
        const ev = { ...(d.data() as SocialEvent), id: d.id };
        if (!ev.removed && !seen.has(d.id)) {
          out.push(ev);
          seen.add(d.id);
        }
      });
    }

    out.sort((a, b) => a.startsAt - b.startsAt);
    return out;
  } catch {
    return [];
  }
}

export async function createSocialEvent(params: {
  host: UserProfile;
  hostId: string;
  title: string;
  description: string;
  city: string;
  country: string;
  venueLabel?: string;
  startsAt: number;
  endsAt?: number;
  visibility: EventVisibility;
  circleId?: string;
  circleName?: string;
  category?: string;
  coverUrl?: string;
  coverStoragePath?: string;
  maxCapacity?: number;
  connectionIds?: string[];
}): Promise<SocialEvent> {
  const now = Date.now();
  const id = `evt_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const allowedViewerIds =
    params.visibility === 'CONNECTIONS'
      ? Array.from(new Set([params.hostId, ...(params.connectionIds || [])])).slice(0, 250)
      : undefined;

  const event: SocialEvent & { allowedViewerIds?: string[] } = {
    id,
    hostId: params.hostId,
    hostName: (params.host.name || 'Pendo Member').slice(0, 80),
    hostPhoto: (params.host.photoUrl || '').slice(0, 2048),
    hostVerified: Boolean(params.host.isVerified),
    title: params.title.trim().slice(0, 120),
    description: params.description.trim().slice(0, 2000),
    ...(params.coverUrl ? { coverUrl: params.coverUrl.slice(0, 2048) } : {}),
    ...(params.coverStoragePath ? { coverStoragePath: params.coverStoragePath } : {}),
    city: params.city.trim().slice(0, 64),
    country: params.country.trim().slice(0, 64),
    ...(params.venueLabel ? { venueLabel: params.venueLabel.trim().slice(0, 120) } : {}),
    startsAt: params.startsAt,
    ...(params.endsAt ? { endsAt: params.endsAt } : {}),
    visibility: params.visibility,
    ...(allowedViewerIds ? { allowedViewerIds } : {}),
    ...(params.circleId ? { circleId: params.circleId, circleName: (params.circleName || '').slice(0, 80) } : {}),
    ...(params.category ? { category: params.category.slice(0, 64) } : {}),
    attendeeCount: 1,
    interestedCount: 0,
    ...(typeof params.maxCapacity === 'number' ? { maxCapacity: params.maxCapacity } : {}),
    cancelled: false,
    removed: false,
    createdAt: now,
    updatedAt: now,
  };

  if (canUseLiveFirestore()) {
    await setDoc(doc(db, 'events', id), event);
    await setDoc(doc(db, 'events', id, 'rsvps', params.hostId), {
      eventId: id,
      userId: params.hostId,
      userName: event.hostName,
      userPhoto: event.hostPhoto || '',
      status: 'GOING',
      updatedAt: now,
    });
  }
  return event;
}

export async function rsvpToEvent(params: {
  event: SocialEvent;
  userId: string;
  userName: string;
  userPhoto?: string;
  status: EventRsvpRecord['status'];
}): Promise<void> {
  if (!canUseLiveFirestore()) return;
  const eventRef = doc(db, 'events', params.event.id);
  const rsvpRef = doc(db, 'events', params.event.id, 'rsvps', params.userId);

  await runTransaction(db, async (tx) => {
    const [eventSnap, prevSnap] = await Promise.all([tx.get(eventRef), tx.get(rsvpRef)]);
    const prevStatus = prevSnap.exists() ? (prevSnap.data() as EventRsvpRecord).status : 'CANCELLED';

    tx.set(rsvpRef, {
      eventId: params.event.id,
      userId: params.userId,
      userName: params.userName.slice(0, 80),
      userPhoto: (params.userPhoto || '').slice(0, 2048),
      status: params.status,
      updatedAt: Date.now(),
    });

    if (!eventSnap.exists()) return;
    const evData = eventSnap.data() as SocialEvent;
    let goingDelta = 0;
    let interestedDelta = 0;
    if (prevStatus === 'GOING') goingDelta -= 1;
    if (prevStatus === 'INTERESTED') interestedDelta -= 1;
    if (params.status === 'GOING') goingDelta += 1;
    if (params.status === 'INTERESTED') interestedDelta += 1;

    if (goingDelta !== 0 || interestedDelta !== 0) {
      tx.update(eventRef, {
        attendeeCount: Math.max(0, Number(evData.attendeeCount || 0) + goingDelta),
        interestedCount: Math.max(0, Number(evData.interestedCount || 0) + interestedDelta),
      });
    }
  });

  if (params.event.hostId !== params.userId && params.status !== 'CANCELLED') {
    await sendNotificationWithDedupe({
      recipientUid: params.event.hostId,
      senderId: params.userId,
      type: 'EVENT',
      title: `${params.userName} is ${params.status === 'GOING' ? 'going to' : 'interested in'} ${params.event.title}`,
      body: `${params.event.city}, ${params.event.country}`,
      dedupeKey: `rsvp_${params.event.id}_${params.userId}_${params.status}`,
      targetId: params.event.id,
    }).catch(() => {});
  }
}

export async function inviteConnectionToEvent(params: {
  event: SocialEvent;
  inviterId: string;
  inviterName: string;
  inviteeId: string;
}): Promise<void> {
  if (!canUseLiveFirestore()) return;
  const invite: EventInviteRecord = {
    eventId: params.event.id,
    inviterId: params.inviterId,
    inviterName: params.inviterName.slice(0, 80),
    inviteeId: params.inviteeId,
    status: 'PENDING',
    createdAt: Date.now(),
  };
  await setDoc(doc(db, 'events', params.event.id, 'invites', params.inviteeId), invite);
  await sendNotificationWithDedupe({
    recipientUid: params.inviteeId,
    senderId: params.inviterId,
    type: 'EVENT',
    title: `${params.inviterName} invited you to ${params.event.title}`,
    body: `${params.event.city}, ${params.event.country} · Open Events to RSVP.`,
    dedupeKey: `ev_inv_${params.event.id}_${params.inviteeId}`,
    targetId: params.event.id,
  }).catch(() => {});
}

export async function fetchEventAttendees(eventId: string): Promise<EventRsvpRecord[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(query(collection(db, 'events', eventId, 'rsvps'), limit(60))).catch(() => null);
  if (!snap) return [];
  return snap.docs.map((d) => d.data() as EventRsvpRecord).filter((r) => r.status !== 'CANCELLED');
}

export async function cancelSocialEvent(eventId: string): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await updateDoc(doc(db, 'events', eventId), { cancelled: true, updatedAt: Date.now() });
}

// ============================================================================
// MODULE 7: COMMUNITY ENHANCEMENTS (ANNOUNCEMENTS, REQUESTS, PHOTOS, MOD ROLES)
// ============================================================================

export async function listCircleAnnouncements(circleId: string): Promise<CircleAnnouncement[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(
    query(collection(db, 'circles', circleId, 'announcements'), orderBy('createdAt', 'desc'), limit(20))
  ).catch(() => null);
  return snap ? snap.docs.map((d) => ({ ...(d.data() as CircleAnnouncement), id: d.id })) : [];
}

export async function createCircleAnnouncement(params: {
  circleId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  pinned?: boolean;
}): Promise<CircleAnnouncement> {
  const now = Date.now();
  const id = `cann_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const ann: CircleAnnouncement = {
    id,
    circleId: params.circleId,
    authorId: params.authorId,
    authorName: params.authorName.slice(0, 80),
    title: params.title.trim().slice(0, 120),
    body: params.body.trim().slice(0, 1500),
    pinned: Boolean(params.pinned),
    createdAt: now,
  };
  if (canUseLiveFirestore()) {
    await setDoc(doc(db, 'circles', params.circleId, 'announcements', id), ann);
  }
  return ann;
}

export async function requestToJoinCircle(params: {
  circle: CircleCommunity;
  userId: string;
  userName: string;
  userPhoto: string;
  note?: string;
}): Promise<CircleJoinRequest> {
  const now = Date.now();
  const id = `req_${params.userId}`;
  const reqRecord: CircleJoinRequest = {
    id,
    circleId: params.circle.id,
    userId: params.userId,
    userName: params.userName.slice(0, 80),
    userPhoto: params.userPhoto.slice(0, 2048),
    ...(params.note ? { note: params.note.trim().slice(0, 300) } : {}),
    status: 'PENDING',
    createdAt: now,
  };
  if (canUseLiveFirestore()) {
    await setDoc(doc(db, 'circles', params.circle.id, 'joinRequests', id), reqRecord);
    if (params.circle.ownerId && params.circle.ownerId !== params.userId) {
      await sendNotificationWithDedupe({
        recipientUid: params.circle.ownerId,
        senderId: params.userId,
        type: 'COMMUNITY_UPDATE',
        title: `Join request for ${params.circle.name}`,
        body: `${params.userName} requested to join your community.`,
        dedupeKey: `creq_${params.circle.id}_${params.userId}`,
        targetId: params.circle.id,
      }).catch(() => {});
    }
  }
  return reqRecord;
}

export async function listCircleJoinRequests(circleId: string): Promise<CircleJoinRequest[]> {
  if (!canUseLiveFirestore()) return [];
  const snap = await getDocs(
    query(collection(db, 'circles', circleId, 'joinRequests'), limit(40))
  ).catch(() => null);
  return snap
    ? snap.docs
        .map((d) => ({ ...(d.data() as CircleJoinRequest), id: d.id }))
        .filter((r) => r.status === 'PENDING')
    : [];
}

export async function reviewCircleJoinRequest(params: {
  request: CircleJoinRequest;
  reviewerId: string;
  approve: boolean;
}): Promise<void> {
  if (!canUseLiveFirestore()) return;
  const now = Date.now();
  await updateDoc(doc(db, 'circles', params.request.circleId, 'joinRequests', params.request.id), {
    status: params.approve ? 'APPROVED' : 'REJECTED',
    reviewedAt: now,
    reviewedBy: params.reviewerId,
  });
  if (params.approve) {
    await setDoc(doc(db, 'circles', params.request.circleId, 'members', params.request.userId), {
      circleId: params.request.circleId,
      userId: params.request.userId,
      userName: params.request.userName,
      userPhoto: params.request.userPhoto || '',
      role: 'MEMBER',
      joinedAt: now,
    });
    await updateDoc(doc(db, 'circles', params.request.circleId), { memberCount: increment(1) }).catch(() => {});
  }
}

export async function listCirclePhotos(circleId: string): Promise<CirclePhoto[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(
    query(collection(db, 'circles', circleId, 'photos'), orderBy('createdAt', 'desc'), limit(40))
  ).catch(() => null);
  return snap
    ? snap.docs.map((d) => ({ ...(d.data() as CirclePhoto), id: d.id })).filter((p) => !p.removed)
    : [];
}

export async function addCirclePhoto(params: {
  circleId: string;
  authorId: string;
  authorName: string;
  url: string;
  thumbnailUrl?: string;
  storagePath?: string;
  caption?: string;
}): Promise<CirclePhoto> {
  const now = Date.now();
  const id = `cph_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const photo: CirclePhoto = {
    id,
    circleId: params.circleId,
    authorId: params.authorId,
    authorName: params.authorName.slice(0, 80),
    url: params.url.slice(0, 2048),
    ...(params.thumbnailUrl ? { thumbnailUrl: params.thumbnailUrl.slice(0, 2048) } : {}),
    ...(params.storagePath ? { storagePath: params.storagePath } : {}),
    ...(params.caption ? { caption: params.caption.trim().slice(0, 300) } : {}),
    createdAt: now,
  };
  if (canUseLiveFirestore()) {
    await setDoc(doc(db, 'circles', params.circleId, 'photos', id), photo);
  }
  return photo;
}

export async function deleteCirclePhoto(circleId: string, photo: CirclePhoto): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await deleteDoc(doc(db, 'circles', circleId, 'photos', photo.id));
  if (photo.storagePath) await deleteStorageFileByUrl(photo.storagePath);
}

export async function updateCircleMemberRole(params: {
  circleId: string;
  targetUserId: string;
  role: 'MODERATOR' | 'MEMBER';
}): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await updateDoc(doc(db, 'circles', params.circleId, 'members', params.targetUserId), {
    role: params.role,
  });
  await updateDoc(doc(db, 'circles', params.circleId), {
    moderatorIds: params.role === 'MODERATOR' ? arrayUnion(params.targetUserId) : arrayRemove(params.targetUserId),
  }).catch(() => {});
}

// ============================================================================
// MODULE 10 & 11: GLOBAL SEARCH & HASHTAG TRENDING
// ============================================================================

export async function fetchTrendingHashtags(fallbackPosts: SocialPost[] = []): Promise<HashtagRecord[]> {
  if (!auth.currentUser || isFirestoreOffline()) {
    return calculateTrendingHashtagsFromPosts(fallbackPosts, 12);
  }
  try {
    const snap = await getDocs(
      query(collection(db, 'hashtags'), orderBy('postsCount', 'desc'), limit(15))
    );
    const list: HashtagRecord[] = [];
    snap.forEach((d) => list.push(d.data() as HashtagRecord));
    if (list.length > 0) return list;
    return calculateTrendingHashtagsFromPosts(fallbackPosts, 12);
  } catch {
    return calculateTrendingHashtagsFromPosts(fallbackPosts, 12);
  }
}

export async function toggleFollowHashtag(uid: string, tag: string, currentlyFollowing: boolean): Promise<boolean> {
  const clean = tag.toLowerCase().replace(/^#/, '').replace(/[^a-z0-9_]/g, '');
  if (!clean || !canUseLiveFirestore()) return !currentlyFollowing;
  const followRef = doc(db, 'hashtagFollows', uid, 'tags', clean);
  if (currentlyFollowing) {
    await deleteDoc(followRef).catch(() => {});
    await updateDoc(doc(db, 'users', uid), { followedHashtags: arrayRemove(clean) }).catch(() => {});
    return false;
  }
  await setDoc(followRef, { userId: uid, tag: clean, createdAt: Date.now() });
  await updateDoc(doc(db, 'users', uid), { followedHashtags: arrayUnion(clean) }).catch(() => {});
  return true;
}

export async function fetchFollowedHashtags(uid: string): Promise<string[]> {
  if (!canUseLiveFirestore()) return [];
  const snap = await getDocs(query(collection(db, 'hashtagFollows', uid, 'tags'), limit(60))).catch(() => null);
  return snap ? snap.docs.map((d) => d.id) : [];
}

export async function executeGlobalSearch(params: {
  queryText: string;
  localProfiles?: MatchProfile[];
  localCommunities?: CircleCommunity[];
  localPosts?: SocialPost[];
  localEvents?: SocialEvent[];
  localHashtags?: HashtagRecord[];
  blockedIds?: string[];
  mutedIds?: string[];
}): Promise<GlobalSearchResults> {
  if (!auth.currentUser || isFirestoreOffline()) {
    return filterSearchAcrossEntities({
      queryText: params.queryText,
      profiles: params.localProfiles || [],
      communities: params.localCommunities || [],
      posts: params.localPosts || [],
      events: params.localEvents || [],
      hashtags: params.localHashtags || [],
      blockedIds: params.blockedIds,
      mutedIds: params.mutedIds,
    });
  }

  const [usersSnap, circlesSnap, postsSnap, eventsSnap, tagsSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), where('isDiscoverable', '==', true), limit(40))).catch(() => null),
    getDocs(query(collection(db, 'circles'), limit(35))).catch(() => null),
    getDocs(query(collection(db, 'posts'), where('visibility', '==', 'PUBLIC'), orderBy('createdAt', 'desc'), limit(40))).catch(() => null),
    getDocs(query(collection(db, 'events'), where('visibility', '==', 'PUBLIC'), orderBy('startsAt', 'asc'), limit(35))).catch(() => null),
    getDocs(query(collection(db, 'hashtags'), orderBy('postsCount', 'desc'), limit(25))).catch(() => null),
  ]);

  const profiles: MatchProfile[] = [...(params.localProfiles || [])];
  const seenProf = new Set(profiles.map((p) => p.id));
  usersSnap?.forEach((d) => {
    if (seenProf.has(d.id)) return;
    const u = d.data() as UserProfile;
    profiles.push({
      id: d.id,
      name: u.name,
      age: u.age,
      country: u.country,
      location: u.location,
      bio: u.bio,
      interests: u.interests || [],
      languages: u.languages || [],
      photoUrl: u.photoUrl || '',
      distance: 5,
      isVerified: Boolean(u.isVerified),
      trustScore: u.trustScore || 0,
      vibeCircle: u.vibeCircle,
    });
  });

  const communities: CircleCommunity[] = circlesSnap
    ? circlesSnap.docs.map((d) => ({ ...(d.data() as CircleCommunity), id: d.id }))
    : params.localCommunities || [];

  const posts: SocialPost[] = postsSnap
    ? postsSnap.docs.map((d) => ({ ...(d.data() as SocialPost), id: d.id }))
    : params.localPosts || [];

  const events: SocialEvent[] = eventsSnap
    ? eventsSnap.docs.map((d) => ({ ...(d.data() as SocialEvent), id: d.id }))
    : params.localEvents || [];

  const hashtags: HashtagRecord[] = tagsSnap && !tagsSnap.empty
    ? tagsSnap.docs.map((d) => d.data() as HashtagRecord)
    : calculateTrendingHashtagsFromPosts(posts, 15);

  return filterSearchAcrossEntities({
    queryText: params.queryText,
    profiles,
    communities,
    posts,
    events,
    hashtags,
    blockedIds: params.blockedIds,
    mutedIds: params.mutedIds,
  });
}

// ============================================================================
// MODULE 12 & 17: SOCIAL REPORTING & ADMIN SOCIAL MODERATION
// ============================================================================

export async function submitSocialReport(params: {
  reporterId: string;
  reporterName: string;
  targetType: SocialReportTargetType;
  targetId: string;
  parentId?: string;
  targetOwnerId?: string;
  targetExcerpt?: string;
  reason: ReportReason;
  details: string;
}): Promise<SocialReport> {
  const now = Date.now();
  const id = `srep_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const report: SocialReport = {
    id,
    reporterId: params.reporterId,
    reporterName: params.reporterName.slice(0, 80),
    targetType: params.targetType,
    targetId: params.targetId.slice(0, 128),
    ...(params.parentId ? { parentId: params.parentId.slice(0, 128) } : {}),
    ...(params.targetOwnerId ? { targetOwnerId: params.targetOwnerId.slice(0, 128) } : {}),
    ...(params.targetExcerpt ? { targetExcerpt: params.targetExcerpt.slice(0, 400) } : {}),
    reason: params.reason,
    details: params.details.trim().slice(0, 800) || params.reason,
    status: 'OPEN',
    createdAt: now,
  };

  if (canUseLiveFirestore()) {
    try {
      await setDoc(doc(db, 'socialReports', id), report);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `socialReports/${id}`);
    }
  }
  return report;
}

export async function fetchSocialModerationOverview(): Promise<{
  reports: SocialReport[];
  recentPosts: SocialPost[];
  recentStories: PendoStory[];
  recentEvents: SocialEvent[];
  hashtags: HashtagRecord[];
  counts: {
    posts: number;
    stories: number;
    events: number;
    follows: number;
    openReports: number;
  };
}> {
  if (!canUseLiveFirestore()) {
    return {
      reports: [],
      recentPosts: [],
      recentStories: [],
      recentEvents: [],
      hashtags: [],
      counts: { posts: 0, stories: 0, events: 0, follows: 0, openReports: 0 },
    };
  }

  const [reportsSnap, postsSnap, storiesSnap, eventsSnap, tagsSnap, followsSnap] = await Promise.all([
    getDocs(query(collection(db, 'socialReports'), orderBy('createdAt', 'desc'), limit(50))).catch(() => null),
    getDocs(query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(25))).catch(() => null),
    getDocs(query(collection(db, 'stories'), orderBy('createdAt', 'desc'), limit(25))).catch(() => null),
    getDocs(query(collection(db, 'events'), orderBy('createdAt', 'desc'), limit(25))).catch(() => null),
    getDocs(query(collection(db, 'hashtags'), orderBy('postsCount', 'desc'), limit(20))).catch(() => null),
    getDocs(query(collection(db, 'follows'), limit(100))).catch(() => null),
  ]);

  const reports = reportsSnap ? reportsSnap.docs.map((d) => ({ ...(d.data() as SocialReport), id: d.id })) : [];
  const recentPosts = postsSnap ? postsSnap.docs.map((d) => ({ ...(d.data() as SocialPost), id: d.id })) : [];
  const recentStories = storiesSnap ? storiesSnap.docs.map((d) => ({ ...(d.data() as PendoStory), id: d.id })) : [];
  const recentEvents = eventsSnap ? eventsSnap.docs.map((d) => ({ ...(d.data() as SocialEvent), id: d.id })) : [];
  const hashtags = tagsSnap ? tagsSnap.docs.map((d) => d.data() as HashtagRecord) : [];

  return {
    reports,
    recentPosts,
    recentStories,
    recentEvents,
    hashtags,
    counts: {
      posts: recentPosts.length,
      stories: recentStories.filter((s) => !isStoryExpired(s)).length,
      events: recentEvents.length,
      follows: followsSnap ? followsSnap.size : 0,
      openReports: reports.filter((r) => r.status === 'OPEN').length,
    },
  };
}

export async function resolveSocialReportAndModerateTarget(params: {
  report: SocialReport;
  action: 'REMOVE_CONTENT' | 'DISMISS';
  adminUid: string;
  adminEmail: string;
  note: string;
}): Promise<void> {
  if (!canUseLiveFirestore()) return;
  const now = Date.now();
  const nextStatus = params.action === 'REMOVE_CONTENT' ? 'RESOLVED_REMOVED' : 'DISMISSED';

  await updateDoc(doc(db, 'socialReports', params.report.id), {
    status: nextStatus,
    reviewedBy: params.adminEmail,
    reviewedAt: now,
  });

  if (params.action === 'REMOVE_CONTENT') {
    const t = params.report.targetType;
    const id = params.report.targetId;
    if (t === 'POST') {
      await updateDoc(doc(db, 'posts', id), { removed: true, removedReason: params.note.slice(0, 300) }).catch(() => {});
    } else if (t === 'STORY') {
      await updateDoc(doc(db, 'stories', id), { removed: true }).catch(() => {});
    } else if (t === 'EVENT') {
      await updateDoc(doc(db, 'events', id), { removed: true }).catch(() => {});
    } else if (t === 'COMMENT' && params.report.parentId) {
      await updateDoc(doc(db, 'posts', params.report.parentId, 'comments', id), { removed: true }).catch(() => {});
    } else if (t === 'MEDIA' && params.report.parentId) {
      await updateDoc(doc(db, 'albums', params.report.parentId, 'photos', id), { removed: true }).catch(() => {});
    }
  }

  await logAdminAuditAction({
    adminUid: params.adminUid,
    adminEmail: params.adminEmail,
    action: `SOCIAL_REPORT_${nextStatus}`,
    targetId: params.report.targetId,
    targetType:
      params.report.targetType === 'POST' ||
      params.report.targetType === 'STORY' ||
      params.report.targetType === 'EVENT' ||
      params.report.targetType === 'MEDIA'
        ? params.report.targetType
        : 'REPORT',
    details: params.note || nextStatus,
  });
}

export async function adminDeleteHashtag(tag: string, adminUid: string, adminEmail: string): Promise<void> {
  if (!canUseLiveFirestore()) return;
  await deleteDoc(doc(db, 'hashtags', tag));
  await logAdminAuditAction({
    adminUid,
    adminEmail,
    action: 'HASHTAG_REMOVED',
    targetId: tag,
    targetType: 'HASHTAG',
    details: `Removed hashtag #${tag} from trending index.`,
  });
}

export async function fetchUserPublicProfileById(uid: string): Promise<UserProfile | null> {
  if (!auth.currentUser || isFirestoreOffline()) return null;
  const snap = await getDoc(doc(db, 'users', uid)).catch(() => null);
  if (!snap || !snap.exists()) return null;
  return { ...(snap.data() as UserProfile), uid: snap.id };
}

export async function fetchPostsByAuthor(authorId: string, viewerId?: string, isConnected = false): Promise<SocialPost[]> {
  if (!auth.currentUser || isFirestoreOffline()) return [];
  const snap = await getDocs(
    query(collection(db, 'posts'), where('authorId', '==', authorId), orderBy('createdAt', 'desc'), limit(25))
  ).catch(() => null);
  if (!snap) return [];
  const out: SocialPost[] = [];
  snap.forEach((d) => {
    const p = { ...(d.data() as SocialPost), id: d.id };
    if (p.removed) return;
    if (p.authorId === viewerId || p.visibility === 'PUBLIC' || (p.visibility === 'CONNECTIONS' && isConnected)) {
      out.push(p);
    }
  });
  return out;
}
