import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  Edit3,
  EyeOff,
  Flag,
  Heart,
  Hash,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Repeat2,
  Send,
  ShieldCheck,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CircleCommunity,
  ConnectionRequestRecord,
  PendoStory,
  PostMediaItem,
  PostVisibility,
  ReportReason,
  SocialComment,
  SocialFeedCategory,
  SocialPost,
  UserProfile,
} from '../types';
import { SafeAvatar } from './ui/SafeAvatar';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { StoriesBar } from './StoriesBar';
import { processPhotoUploadWithThumbnail } from '../services/mediaUtils';
import { uploadSocialMediaToStorage, USER_STORAGE_QUOTA_BYTES } from '../services/firebase';
import {
  addPostComment,
  createSocialPost,
  deletePostComment,
  deleteSocialPost,
  editSocialPost,
  fetchBookmarkedPostIds,
  fetchFeedPostsPage,
  fetchUserLikedPostIds,
  listPostComments,
  muteUser,
  submitSocialReport,
  subscribeRecentPublicPosts,
  toggleCommentLike,
  togglePostBookmark,
  togglePostLike,
} from '../services/socialService';
import { screenPublicContentAdvisory } from '../services/stage3Service';
import {
  checkStorageQuota,
  extractHashtags,
  MAX_HASHTAGS_PER_POST,
  rankSocialFeedPosts,
} from '../src/lib/socialHelpers';
import { formatLocaleDate, formatLocaleTime } from '../src/lib/i18n';
import { useLanguage } from '../src/contexts/LanguageContext';

interface SocialFeedProps {
  currentUser: UserProfile;
  currentUid: string;
  isGuest: boolean;
  stories: PendoStory[];
  circles: CircleCommunity[];
  joinedCircleIds: string[];
  followingIds: string[];
  followerIds: string[];
  connections: ConnectionRequestRecord[];
  blockedUserIds: string[];
  mutedUserIds: string[];
  followedHashtags: string[];
  activeHashtag: string | null;
  localFeedPosts: SocialPost[];
  onLocalFeedPostsChange: React.Dispatch<React.SetStateAction<SocialPost[]>>;
  onStoryCreated: (story: PendoStory) => void;
  onStoryDeleted: (storyId: string) => void;
  onSelectHashtag: (tag: string | null) => void;
  onMuteUserLocal: (targetUid: string) => void;
  onOpenPublicProfile: (uid: string) => void;
  onOpenSearch?: () => void;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const SocialFeed: React.FC<SocialFeedProps> = ({
  currentUser,
  currentUid,
  isGuest,
  stories,
  circles,
  joinedCircleIds,
  followingIds,
  followerIds,
  connections,
  blockedUserIds,
  mutedUserIds,
  followedHashtags,
  activeHashtag,
  localFeedPosts,
  onLocalFeedPostsChange,
  onStoryCreated,
  onStoryDeleted,
  onSelectHashtag,
  onMuteUserLocal,
  onOpenPublicProfile,
  onOpenSearch,
  onNotify,
}) => {
  const { language } = useLanguage();
  const [category, setCategory] = useState<SocialFeedCategory>('FOR_YOU');
  const [savedOnly, setSavedOnly] = useState(false);

  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [cursor, setCursor] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());

  // Composer state
  const [composerText, setComposerText] = useState('');
  const [composerVisibility, setComposerVisibility] = useState<PostVisibility>(
    currentUser.profilePostVisibility || 'PUBLIC'
  );
  const [composerCircleId, setComposerCircleId] = useState<string>(joinedCircleIds[0] || '');
  const [composerFiles, setComposerFiles] = useState<Array<{ file: File; previewUrl: string }>>([]);
  const [taggedConnectionIds, setTaggedConnectionIds] = useState<string[]>([]);
  const [showTagPicker, setShowTagPicker] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [isPublishing, setIsPublishing] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Per-post interactive states
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editVisibility, setEditVisibility] = useState<PostVisibility>('PUBLIC');
  const [deleteTarget, setDeleteTarget] = useState<SocialPost | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Comments drawer per post
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, SocialComment[]>>({});
  const [loadingCommentsPostId, setLoadingCommentsPostId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyTargetByPost, setReplyTargetByPost] = useState<Record<string, SocialComment | null>>({});
  const [likedComments, setLikedComments] = useState<Set<string>>(new Set());

  // Repost & Report & Lightbox
  const [repostTarget, setRepostTarget] = useState<SocialPost | null>(null);
  const [repostNote, setRepostNote] = useState('');
  const [reportTarget, setReportTarget] = useState<{
    type: 'POST' | 'COMMENT';
    id: string;
    parentId?: string;
    ownerId?: string;
    excerpt?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('INAPPROPRIATE_CONTENT');
  const [reportDetails, setReportDetails] = useState('');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const acceptedConnections = useMemo(() => {
    return connections
      .filter((c) => c.status === 'ACCEPTED')
      .map((c) => {
        const otherId = c.requesterId === currentUid ? c.recipientId : c.requesterId;
        const otherName = c.requesterId === currentUid ? c.recipientName : c.requesterName;
        const otherPhoto = c.requesterId === currentUid ? c.recipientPhoto : c.requesterPhoto;
        return { id: otherId, name: otherName, photo: otherPhoto };
      });
  }, [connections, currentUid]);

  const connectionIds = useMemo(() => acceptedConnections.map((c) => c.id), [acceptedConnections]);

  const previewHashtags = useMemo(() => extractHashtags(composerText), [composerText]);
  const rawHashCount = useMemo(
    () => (composerText.match(/#[a-zA-Z0-9_]{2,36}/g) || []).length,
    [composerText]
  );

  // Initial load + category / hashtag switch
  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      setIsLoadingFeed(true);
      try {
        const [page, saved] = await Promise.all([
          fetchFeedPostsPage({
            category,
            currentUid,
            followingIds,
            connectionIds,
            joinedCircleIds,
            hashtagFilter: activeHashtag || undefined,
            pageSize: 12,
          }),
          fetchBookmarkedPostIds(currentUid),
        ]);
        if (!active) return;

        // Merge locally created guest/offline posts so immediate writes never vanish
        const merged = [...page.posts];
        const seenIds = new Set(merged.map((p) => p.id));
        for (const lp of localFeedPosts) {
          if (!seenIds.has(lp.id)) {
            if (activeHashtag && !lp.hashtags.includes(activeHashtag.toLowerCase())) continue;
            merged.unshift(lp);
            seenIds.add(lp.id);
          }
        }

        setPosts(merged);
        setCursor(page.lastDoc);
        setHasMore(page.hasMore);
        setBookmarkedIds(new Set(saved));

        const liked = await fetchUserLikedPostIds(merged, currentUid);
        if (active) setLikedIds(new Set(liked));
      } finally {
        if (active) setIsLoadingFeed(false);
      }
    };

    loadInitial();
    return () => {
      active = false;
    };
  }, [category, activeHashtag, currentUid, followingIds.join(','), connectionIds.join(','), joinedCircleIds.join(',')]);

  // Real-time public updates listener on RECENT or FOR_YOU without hashtag override
  useEffect(() => {
    if (isGuest || activeHashtag || (category !== 'RECENT' && category !== 'FOR_YOU')) return;
    const unsub = subscribeRecentPublicPosts((livePublic) => {
      if (livePublic.length === 0) return;
      setPosts((prev) => {
        const byId = new Map<string, SocialPost>();
        prev.forEach((p) => byId.set(p.id, p));
        livePublic.forEach((lp) => {
          const existing = byId.get(lp.id);
          byId.set(lp.id, existing ? { ...existing, ...lp } : lp);
        });
        return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
      });
    }, 20);
    return () => unsub();
  }, [isGuest, category, activeHashtag]);

  // Escape handler for modals/lightbox
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxImage) setLightboxImage(null);
        else if (repostTarget) setRepostTarget(null);
        else if (reportTarget) setReportTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxImage, repostTarget, reportTarget]);

  const displayedPosts = useMemo(() => {
    const blocked = new Set(blockedUserIds);
    const muted = new Set(mutedUserIds);

    let filtered = posts.filter((p) => {
      if (p.removed) return false;
      if (blocked.has(p.authorId) || muted.has(p.authorId)) return false;
      if (savedOnly && !bookmarkedIds.has(p.id)) return false;
      if (activeHashtag && !(p.hashtags || []).includes(activeHashtag.toLowerCase())) return false;
      if (category === 'FOLLOWING') {
        const allowed = new Set([...followingIds, ...connectionIds, currentUid]);
        if (!allowed.has(p.authorId)) return false;
      }
      if (category === 'COMMUNITIES' && p.visibility !== 'COMMUNITY') {
        return false;
      }
      return true;
    });

    if (category === 'FOR_YOU' && !activeHashtag && !savedOnly) {
      filtered = rankSocialFeedPosts(filtered, currentUser, {
        followingIds,
        connectionIds,
        joinedCircleIds,
        followedHashtags,
        mutedUserIds,
        blockedUserIds,
      });
    } else {
      filtered.sort((a, b) => b.createdAt - a.createdAt);
    }

    return filtered;
  }, [
    posts,
    blockedUserIds,
    mutedUserIds,
    savedOnly,
    bookmarkedIds,
    activeHashtag,
    category,
    followingIds,
    connectionIds,
    joinedCircleIds,
    followedHashtags,
    currentUser,
    currentUid,
  ]);

  const handleLoadMore = async () => {
    if (!cursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const next = await fetchFeedPostsPage({
        category,
        currentUid,
        followingIds,
        connectionIds,
        joinedCircleIds,
        hashtagFilter: activeHashtag || undefined,
        cursor,
        pageSize: 12,
      });
      setPosts((prev) => {
        const ids = new Set(prev.map((p) => p.id));
        const additions = next.posts.filter((p) => !ids.has(p.id));
        return [...prev, ...additions];
      });
      setCursor(next.lastDoc);
      setHasMore(next.hasMore);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleAddComposerPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;
    setComposerError(null);

    const remaining = 4 - composerFiles.length;
    if (remaining <= 0) {
      setComposerError('You can attach up to 4 photos per post.');
      return;
    }

    const totalIncomingBytes = picked.slice(0, remaining).reduce((acc, f) => acc + f.size, 0);
    const quota = checkStorageQuota(
      currentUser.storageUsedBytes || 0,
      totalIncomingBytes,
      USER_STORAGE_QUOTA_BYTES
    );
    if (!quota.allowed) {
      setComposerError('Not enough remaining storage quota (250MB limit).');
      return;
    }

    const nextItems = picked.slice(0, remaining).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setComposerFiles((prev) => [...prev, ...nextItems]);
    e.target.value = '';
  };

  const removeComposerPhoto = (idx: number) => {
    setComposerFiles((prev) => {
      const target = prev[idx];
      if (target?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = composerText.trim();
    if (!cleanText && composerFiles.length === 0) {
      setComposerError('Write a message or attach a photo before posting.');
      return;
    }
    if (composerVisibility === 'COMMUNITY' && !composerCircleId && circles.length > 0) {
      setComposerError('Choose a community circle for this community post.');
      return;
    }

    setComposerError(null);
    setIsPublishing(true);
    setUploadPercent(0);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const mediaItems: PostMediaItem[] = [];
      for (let i = 0; i < composerFiles.length; i++) {
        const entry = composerFiles[i];
        const processed = await processPhotoUploadWithThumbnail(entry.file, {
          maxDimension: 1280,
          thumbDimension: 360,
        });
        const uploaded = await uploadSocialMediaToStorage({
          uid: currentUid,
          folder: 'posts',
          fileOrBlob: processed.mainBlob,
          contentType: 'image/jpeg',
          extension: 'jpg',
          fallbackDataUrl: processed.mainDataUrl,
          onProgress: (pct) => {
            const overall = Math.round(((i + pct / 100) / composerFiles.length) * 100);
            setUploadPercent(overall);
          },
          signal: controller.signal,
        });
        mediaItems.push({
          url: uploaded.url,
          thumbnailUrl: processed.thumbDataUrl,
          storagePath: uploaded.storagePath,
          width: processed.width,
          height: processed.height,
          sizeBytes: uploaded.sizeBytes,
        });
      }

      const selectedCircle = circles.find((c) => c.id === composerCircleId);
      const created = await createSocialPost({
        author: currentUser,
        authorId: currentUid,
        content: cleanText,
        media: mediaItems,
        visibility: composerVisibility,
        circleId: composerVisibility === 'COMMUNITY' ? selectedCircle?.id : undefined,
        circleName: composerVisibility === 'COMMUNITY' ? selectedCircle?.name : undefined,
        taggedUserIds: taggedConnectionIds,
        connectionIds,
      });

      if (composerVisibility === 'PUBLIC' && cleanText && !isGuest) {
        screenPublicContentAdvisory({
          sourceType: 'SOCIAL_POST',
          sourceId: created.id,
          authorId: currentUid,
          authorName: currentUser.name || 'Member',
          text: cleanText,
        }).catch(() => {});
      }

      setPosts((prev) => [created, ...prev]);
      onLocalFeedPostsChange((prev) => [created, ...prev]);
      composerFiles.forEach((f) => {
        if (f.previewUrl.startsWith('blob:')) URL.revokeObjectURL(f.previewUrl);
      });
      setComposerText('');
      setComposerFiles([]);
      setTaggedConnectionIds([]);
      setShowTagPicker(false);
      setUploadPercent(0);
      onNotify?.('Post published to feed.', 'success');
    } catch (err: any) {
      if (err?.message !== 'Upload cancelled.') {
        setComposerError(err?.message || 'Could not publish your post.');
      }
    } finally {
      setIsPublishing(false);
      abortControllerRef.current = null;
    }
  };

  const handleToggleLike = async (post: SocialPost) => {
    const wasLiked = likedIds.has(post.id);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, likesCount: Math.max(0, (p.likesCount || 0) + (wasLiked ? -1 : 1)) }
          : p
      )
    );
    await togglePostLike({
      post,
      uid: currentUid,
      userName: currentUser.name || 'Pendo Member',
    }).catch(() => {});
  };

  const handleToggleBookmark = async (postId: string) => {
    const wasSaved = bookmarkedIds.has(postId);
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(postId);
      else next.add(postId);
      return next;
    });
    await togglePostBookmark(postId, currentUid).catch(() => {});
    onNotify?.(wasSaved ? 'Removed from bookmarks.' : 'Post bookmarked.', 'info');
  };

  const handleSaveEdit = async (post: SocialPost) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    await editSocialPost({
      postId: post.id,
      content: trimmed,
      visibility: editVisibility,
      connectionIds,
      authorId: currentUid,
    });
    const nextTags = extractHashtags(trimmed);
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, content: trimmed, visibility: editVisibility, hashtags: nextTags, isEdited: true, updatedAt: Date.now() }
          : p
      )
    );
    setEditingPostId(null);
    onNotify?.('Post updated.', 'success');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteSocialPost(deleteTarget);
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      onLocalFeedPostsChange((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
      onNotify?.('Post deleted.', 'info');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenComments = async (postId: string) => {
    if (openCommentsPostId === postId) {
      setOpenCommentsPostId(null);
      return;
    }
    setOpenCommentsPostId(postId);
    if (!commentsByPost[postId]) {
      setLoadingCommentsPostId(postId);
      try {
        const list = await listPostComments(postId);
        setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
      } finally {
        setLoadingCommentsPostId(null);
      }
    }
  };

  const handleSubmitComment = async (post: SocialPost) => {
    const text = (commentDrafts[post.id] || '').trim();
    if (!text) return;
    const replyTo = replyTargetByPost[post.id] || undefined;

    const added = await addPostComment({
      post,
      author: currentUser,
      authorId: currentUid,
      content: text,
      parentCommentId: replyTo?.id,
    });

    if (!isGuest) {
      screenPublicContentAdvisory({
        sourceType: 'SOCIAL_COMMENT',
        sourceId: added.id,
        authorId: currentUid,
        authorName: currentUser.name || 'Member',
        text,
      }).catch(() => {});
    }

    setCommentsByPost((prev) => ({
      ...prev,
      [post.id]: [...(prev[post.id] || []), added],
    }));
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, commentsCount: (p.commentsCount || 0) + 1 } : p))
    );
    setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
    setReplyTargetByPost((prev) => ({ ...prev, [post.id]: null }));
  };

  const handleToggleCommentLike = async (postId: string, commentId: string) => {
    const key = `${postId}_${commentId}`;
    const wasLiked = likedComments.has(key);
    setLikedComments((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(key);
      else next.add(key);
      return next;
    });
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: (prev[postId] || []).map((c) =>
        c.id === commentId ? { ...c, likesCount: Math.max(0, (c.likesCount || 0) + (wasLiked ? -1 : 1)) } : c
      ),
    }));
    await toggleCommentLike(postId, commentId, currentUid).catch(() => {});
  };

  const handleRepost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repostTarget) return;
    const shared = await createSocialPost({
      author: currentUser,
      authorId: currentUid,
      content: repostNote.trim() || `Shared a post from ${repostTarget.authorName}`,
      visibility: 'PUBLIC',
      sharedPost: repostTarget,
    });
    setPosts((prev) => [
      shared,
      ...prev.map((p) => (p.id === repostTarget.id ? { ...p, sharesCount: (p.sharesCount || 0) + 1 } : p)),
    ]);
    setRepostTarget(null);
    setRepostNote('');
    onNotify?.('Shared to your public feed.', 'success');
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    await submitSocialReport({
      reporterId: currentUid,
      reporterName: currentUser.name || 'Pendo Member',
      targetType: reportTarget.type,
      targetId: reportTarget.id,
      parentId: reportTarget.parentId,
      targetOwnerId: reportTarget.ownerId,
      targetExcerpt: reportTarget.excerpt,
      reason: reportReason,
      details: reportDetails.trim() || reportReason,
    });
    setReportTarget(null);
    setReportDetails('');
    onNotify?.('Thank you. Your report has been queued for human safety review.', 'success');
  };

  const renderPostContent = (text: string) => {
    const parts = text.split(/(#[a-zA-Z0-9_]{2,36})/g);
    return parts.map((part, idx) => {
      if (part.startsWith('#') && part.length > 2) {
        const cleanTag = part.slice(1).toLowerCase();
        return (
          <button
            key={`${part}-${idx}`}
            type="button"
            onClick={() => onSelectHashtag(cleanTag)}
            className="text-rose-600 font-semibold hover:underline cursor-pointer"
          >
            {part}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      {/* Header & Search link */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Social Feed</h1>
          <p className="text-xs text-slate-500">
            Verified 18+ updates, community conversations, and 24h stories
          </p>
        </div>
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2 transition cursor-pointer"
          >
            <Hash size={15} className="text-rose-600" />
            <span>Explore Trends & Search</span>
          </button>
        )}
      </div>

      {/* Stories Strip */}
      <StoriesBar
        stories={stories}
        currentUser={currentUser}
        currentUid={currentUid}
        connectionIds={connectionIds}
        followerIds={followerIds}
        blockedUserIds={blockedUserIds}
        mutedUserIds={mutedUserIds}
        onStoryCreated={onStoryCreated}
        onStoryDeleted={onStoryDeleted}
        onOpenPublicProfile={onOpenPublicProfile}
      />

      {/* Post Composer */}
      <form onSubmit={handlePublishPost} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-slate-200">
            <SafeAvatar src={currentUser.photoUrl} name={currentUser.name || 'You'} />
          </div>
          <div className="flex-1 min-w-0 space-y-2">
            <textarea
              rows={3}
              maxLength={3000}
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              placeholder="Share a moment, community update, or #hashtag..."
              aria-label="Create a social post"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-500 focus:outline-none resize-y"
            />
            {rawHashCount > MAX_HASHTAGS_PER_POST && (
              <p className="text-xs font-semibold text-amber-700">
                Maximum {MAX_HASHTAGS_PER_POST} hashtags will be indexed per post to prevent spam.
              </p>
            )}
            {previewHashtags.length > 0 && (
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                <span>Indexed tags:</span>
                {previewHashtags.map((t) => (
                  <span key={t} className="font-semibold text-rose-600">#{t}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Multi-photo previews */}
        {composerFiles.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {composerFiles.map((entry, idx) => (
              <div key={entry.previewUrl} className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                <img
                  src={entry.previewUrl}
                  alt={`Attachment ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={() => removeComposerPhoto(idx)}
                  aria-label={`Remove photo ${idx + 1}`}
                  className="absolute top-1.5 right-1.5 min-w-[32px] min-h-[32px] rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Consented Tag Picker */}
        {showTagPicker && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Tag Connected Friends</span>
              <button
                type="button"
                onClick={() => setShowTagPicker(false)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Done
              </button>
            </div>
            {acceptedConnections.length === 0 ? (
              <p className="text-xs text-slate-500">Connect with members first to tag them in posts.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {acceptedConnections.map((conn) => {
                  const selected = taggedConnectionIds.includes(conn.id);
                  return (
                    <button
                      key={conn.id}
                      type="button"
                      onClick={() =>
                        setTaggedConnectionIds((prev) =>
                          selected ? prev.filter((id) => id !== conn.id) : [...prev, conn.id]
                        )
                      }
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                        selected
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {selected && <Check size={12} />}
                      <span>@{conn.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {composerError && (
          <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
            {composerError}
          </div>
        )}

        {isPublishing && composerFiles.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Uploading photos... {uploadPercent}%</span>
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="text-rose-600 hover:underline font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-rose-600 transition-all" style={{ width: `${uploadPercent}%` }} />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <label className="min-h-[44px] px-3 rounded-xl hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer transition">
              <ImageIcon size={16} className="text-rose-600" />
              <span>Photos ({composerFiles.length}/4)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleAddComposerPhotos}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowTagPicker((v) => !v)}
              className="min-h-[44px] px-3 rounded-xl hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer transition"
            >
              <Tag size={15} className="text-slate-600" />
              <span>Tag{taggedConnectionIds.length > 0 ? ` (${taggedConnectionIds.length})` : ''}</span>
            </button>

            <select
              aria-label="Post visibility"
              value={composerVisibility}
              onChange={(e) => setComposerVisibility(e.target.value as PostVisibility)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
            >
              <option value="PUBLIC">Public</option>
              <option value="CONNECTIONS">Connections Only</option>
              <option value="COMMUNITY">Community Circle</option>
            </select>

            {composerVisibility === 'COMMUNITY' && circles.length > 0 && (
              <select
                aria-label="Target community"
                value={composerCircleId}
                onChange={(e) => setComposerCircleId(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 max-w-[180px]"
              >
                {circles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="submit"
            disabled={isPublishing || (!composerText.trim() && composerFiles.length === 0)}
            className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {isPublishing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            <span>Post</span>
          </button>
        </div>
      </form>

      {/* Feed Tabs + Saved Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto" role="tablist" aria-label="Feed Categories">
          {(
            [
              { id: 'FOR_YOU', label: 'For You' },
              { id: 'FOLLOWING', label: 'Following' },
              { id: 'COMMUNITIES', label: 'Communities' },
              { id: 'RECENT', label: 'Recent Activity' },
            ] as Array<{ id: SocialFeedCategory; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={category === tab.id && !savedOnly}
              onClick={() => {
                setSavedOnly(false);
                setCategory(tab.id);
              }}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                category === tab.id && !savedOnly
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setSavedOnly((v) => !v)}
          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
            savedOnly
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Bookmark size={14} className={savedOnly ? 'fill-current' : ''} />
          <span>Bookmarked</span>
        </button>
      </div>

      {/* Active Hashtag Filter Banner */}
      {activeHashtag && (
        <div className="flex items-center justify-between bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 text-xs">
          <span className="font-bold text-rose-900">
            Filtering feed by <span className="text-rose-600">#{activeHashtag}</span>
          </span>
          <button
            type="button"
            onClick={() => onSelectHashtag(null)}
            className="font-bold text-rose-700 hover:underline cursor-pointer"
          >
            Clear filter
          </button>
        </div>
      )}

      {/* Feed List */}
      {isLoadingFeed ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Loader2 size={24} className="animate-spin text-rose-600 mx-auto" />
          <p className="text-xs font-semibold text-slate-500">Loading your social feed...</p>
        </div>
      ) : displayedPosts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Users size={28} className="text-slate-400 mx-auto" />
          <h3 className="text-sm font-extrabold text-slate-900">
            {savedOnly
              ? 'No bookmarked posts yet'
              : activeHashtag
              ? `No public posts found for #${activeHashtag}`
              : category === 'FOLLOWING'
              ? 'No posts from followed members yet'
              : 'No posts in this feed yet'}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {savedOnly
              ? 'Bookmark posts you want to revisit and they will appear here.'
              : 'Create a post above, follow members, or explore public Vibe Circles to build your feed.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedPosts.map((post) => {
            const isAuthor = post.authorId === currentUid;
            const isLiked = likedIds.has(post.id);
            const isSaved = bookmarkedIds.has(post.id);
            const comments = commentsByPost[post.id] || [];
            const commentsOpen = openCommentsPostId === post.id;
            const topLevelComments = comments.filter((c) => !c.parentCommentId);
            const repliesByParent = comments.reduce<Record<string, SocialComment[]>>((acc, c) => {
              if (c.parentCommentId) {
                acc[c.parentCommentId] = acc[c.parentCommentId] || [];
                acc[c.parentCommentId].push(c);
              }
              return acc;
            }, {});

            return (
              <article
                key={post.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenPublicProfile(post.authorId)}
                    className="flex items-center gap-3 text-left min-w-0 cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-full overflow-hidden border border-slate-200 shrink-0">
                      <SafeAvatar src={post.authorPhoto} name={post.authorName} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-slate-900 group-hover:text-rose-600 truncate">
                          {post.authorName}
                        </span>
                        {post.authorVerified && (
                          <ShieldCheck size={14} className="text-emerald-600 shrink-0" aria-label="Verified Adult" />
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span>{formatLocaleDate(post.createdAt, language)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatLocaleTime(post.createdAt, language)}</span>
                        {post.authorLocation && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{post.authorLocation}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {post.visibility === 'PUBLIC'
                            ? 'Public'
                            : post.visibility === 'CONNECTIONS'
                            ? 'Connections'
                            : post.circleName || 'Community'}
                        </span>
                        {post.isEdited && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Edited</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {isAuthor ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPostId(post.id);
                            setEditDraft(post.content);
                            setEditVisibility(post.visibility);
                          }}
                          aria-label="Edit post"
                          className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(post)}
                          aria-label="Delete post"
                          className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await muteUser(currentUid, { id: post.authorId, name: post.authorName });
                            onMuteUserLocal(post.authorId);
                            onNotify?.(`Muted posts from ${post.authorName}.`, 'info');
                          }}
                          aria-label={`Mute ${post.authorName}`}
                          title="Mute posts from this member"
                          className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                        >
                          <EyeOff size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              type: 'POST',
                              id: post.id,
                              ownerId: post.authorId,
                              excerpt: post.content,
                            })
                          }
                          aria-label="Report post"
                          className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                        >
                          <Flag size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Transparent ranking explanation */}
                {post.discoveryReason && category === 'FOR_YOU' && (
                  <p className="text-[11px] text-slate-500">
                    Why this appears · {post.discoveryReason}
                  </p>
                )}

                {/* Content / Edit form */}
                {editingPostId === post.id ? (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      maxLength={3000}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={editVisibility}
                        onChange={(e) => setEditVisibility(e.target.value as PostVisibility)}
                        className="min-h-[36px] rounded-lg border border-slate-200 px-2.5 text-xs font-semibold"
                      >
                        <option value="PUBLIC">Public</option>
                        <option value="CONNECTIONS">Connections</option>
                        <option value="COMMUNITY">Community</option>
                      </select>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPostId(null)}
                          className="min-h-[36px] px-3 rounded-lg bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(post)}
                          className="min-h-[36px] px-3 rounded-lg bg-slate-900 text-xs font-bold text-white cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  post.content && (
                    <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {renderPostContent(post.content)}
                    </p>
                  )
                )}

                {/* Shared Post Quote */}
                {post.sharedPostId && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                    <p className="text-xs font-bold text-slate-700">
                      Shared from {post.sharedPostAuthorName || 'Pendo Member'}
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-3">{post.sharedPostExcerpt}</p>
                  </div>
                )}

                {/* Multi-photo grid */}
                {post.media && post.media.length > 0 && (
                  <div
                    className={`grid gap-2 ${
                      post.media.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {post.media.map((m, idx) => (
                      <button
                        key={`${post.id}-m-${idx}`}
                        type="button"
                        onClick={() => setLightboxImage(m.url)}
                        className="rounded-xl overflow-hidden bg-slate-100 border border-slate-200 max-h-80 cursor-pointer focus:outline-none"
                      >
                        <img
                          src={m.url}
                          alt={`Post photo ${idx + 1} by ${post.authorName}`}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover max-h-80"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Action Bar */}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post)}
                      className={`min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold transition cursor-pointer ${
                        isLiked ? 'text-rose-600 bg-rose-50' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Heart size={16} className={isLiked ? 'fill-current' : ''} />
                      <span className="tabular-nums">{post.likesCount || 0}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenComments(post.id)}
                      className={`min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold transition cursor-pointer ${
                        commentsOpen ? 'text-slate-900 bg-slate-100' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <MessageSquare size={16} />
                      <span className="tabular-nums">{post.commentsCount || 0}</span>
                    </button>

                    {post.visibility === 'PUBLIC' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRepostTarget(post);
                          setRepostNote('');
                        }}
                        className="min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                      >
                        <Repeat2 size={16} />
                        <span className="tabular-nums">{post.sharesCount || 0}</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleBookmark(post.id)}
                    aria-label={isSaved ? 'Remove bookmark' : 'Bookmark post'}
                    className={`min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold transition cursor-pointer ${
                      isSaved ? 'text-slate-900 bg-slate-100' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Bookmark size={16} className={isSaved ? 'fill-current' : ''} />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>
                </div>

                {/* Threaded Comments */}
                {commentsOpen && (
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    {loadingCommentsPostId === post.id ? (
                      <p className="text-xs text-slate-500">Loading comments...</p>
                    ) : topLevelComments.length === 0 ? (
                      <p className="text-xs text-slate-500">No comments yet. Start the conversation.</p>
                    ) : (
                      <div className="space-y-3">
                        {topLevelComments.map((c) => {
                          const cKey = `${post.id}_${c.id}`;
                          const cLiked = likedComments.has(cKey);
                          const replies = repliesByParent[c.id] || [];
                          return (
                            <div key={c.id} className="space-y-2">
                              <div className="flex items-start gap-2.5 bg-slate-50 rounded-xl p-3">
                                <div className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                                  <SafeAvatar src={c.authorPhoto} name={c.authorName} />
                                </div>
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onOpenPublicProfile(c.authorId)}
                                      className="text-xs font-bold text-slate-900 hover:text-rose-600 cursor-pointer"
                                    >
                                      {c.authorName}
                                    </button>
                                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleCommentLike(post.id, c.id)}
                                        className={`hover:text-rose-600 font-semibold cursor-pointer ${
                                          cLiked ? 'text-rose-600' : ''
                                        }`}
                                      >
                                        Like ({c.likesCount || 0})
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReplyTargetByPost((prev) => ({ ...prev, [post.id]: c }))
                                        }
                                        className="hover:text-slate-900 font-semibold cursor-pointer"
                                      >
                                        Reply
                                      </button>
                                      {c.authorId === currentUid ? (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await deletePostComment(post.id, c.id);
                                            setCommentsByPost((prev) => ({
                                              ...prev,
                                              [post.id]: (prev[post.id] || []).filter((x) => x.id !== c.id),
                                            }));
                                          }}
                                          className="text-rose-600 hover:underline cursor-pointer"
                                        >
                                          Delete
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setReportTarget({
                                              type: 'COMMENT',
                                              id: c.id,
                                              parentId: post.id,
                                              ownerId: c.authorId,
                                              excerpt: c.content,
                                            })
                                          }
                                          className="hover:text-rose-600 cursor-pointer"
                                        >
                                          Report
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <p className="text-xs text-slate-800">{c.content}</p>
                                </div>
                              </div>

                              {replies.length > 0 && (
                                <div className="pl-8 space-y-2">
                                  {replies.map((r) => (
                                    <div key={r.id} className="flex items-start gap-2 bg-slate-50/70 rounded-xl p-2.5 border border-slate-100">
                                      <div className="w-7 h-7 rounded-full overflow-hidden shrink-0">
                                        <SafeAvatar src={r.authorPhoto} name={r.authorName} />
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <span className="text-xs font-bold text-slate-900">{r.authorName}</span>
                                        <p className="text-xs text-slate-700 mt-0.5">{r.content}</p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Comment input */}
                    <div className="space-y-1.5">
                      {replyTargetByPost[post.id] && (
                        <div className="flex items-center justify-between text-[11px] text-slate-600 px-1">
                          <span>Replying to {replyTargetByPost[post.id]?.authorName}</span>
                          <button
                            type="button"
                            onClick={() => setReplyTargetByPost((prev) => ({ ...prev, [post.id]: null }))}
                            className="text-rose-600 font-bold cursor-pointer"
                          >
                            Cancel reply
                          </button>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={1000}
                          value={commentDrafts[post.id] || ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder={
                            replyTargetByPost[post.id]
                              ? `Write a reply to ${replyTargetByPost[post.id]?.authorName}...`
                              : 'Write a respectful comment...'
                          }
                          className="flex-1 min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSubmitComment(post)}
                          disabled={!(commentDrafts[post.id] || '').trim()}
                          className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Reply
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}

          {hasMore && (
            <div className="text-center pt-2">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={handleLoadMore}
                className="min-h-[44px] px-6 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer disabled:opacity-50"
              >
                {isLoadingMore ? 'Loading more...' : 'Load More Posts'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Post"
        description="Are you sure you want to permanently remove this post and its attached media?"
        confirmLabel="Delete Post"
        tone="danger"
        isBusy={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Repost Modal */}
      {repostTarget && (
        <div
          className="fixed inset-0 z-[170] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="repost-modal-title"
          onClick={() => setRepostTarget(null)}
        >
          <form
            onSubmit={handleRepost}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="repost-modal-title" className="text-base font-extrabold text-slate-900">
                Share Public Post
              </h2>
              <button
                type="button"
                onClick={() => setRepostTarget(null)}
                aria-label="Close share dialog"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <textarea
              rows={3}
              maxLength={600}
              value={repostNote}
              onChange={(e) => setRepostNote(e.target.value)}
              placeholder="Add your thoughts (optional)..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
              <p className="font-bold text-slate-800">{repostTarget.authorName}</p>
              <p className="mt-1 line-clamp-3">{repostTarget.content}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepostTarget(null)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Share Now
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Content Modal */}
      {reportTarget && (
        <div
          className="fixed inset-0 z-[170] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="social-report-title"
          onClick={() => setReportTarget(null)}
        >
          <form
            onSubmit={handleReportSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="social-report-title" className="text-base font-extrabold text-slate-900">
                Report Inappropriate Content
              </h2>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                aria-label="Close report dialog"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as ReportReason)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-semibold"
            >
              <option value="INAPPROPRIATE_CONTENT">Inappropriate or Explicit Content</option>
              <option value="HARASSMENT">Harassment or Hate Speech</option>
              <option value="SCAM_OR_SOLICITATION">Scam or Financial Solicitation</option>
              <option value="UNDERAGE_SUSPECTED">Underage Safety Concern</option>
              <option value="OTHER">Other Policy Violation</option>
            </select>
            <textarea
              rows={3}
              maxLength={800}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Explain why this violates community safety guidelines..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[190] bg-slate-950/90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Full photo preview"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Close photo preview"
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X size={20} />
          </button>
          <img
            src={lightboxImage}
            alt="Full size post attachment"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
