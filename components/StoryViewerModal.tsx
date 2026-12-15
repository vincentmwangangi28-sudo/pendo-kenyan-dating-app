import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Flag,
  Heart,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { PendoStory, ReportReason, StoryViewer, UserProfile } from '../types';
import { SafeAvatar } from './ui/SafeAvatar';
import {
  deletePendoStory,
  fetchStoryViewers,
  recordStoryViewAndTrack,
  submitSocialReport,
  toggleStoryLike,
} from '../services/socialService';

interface StoryViewerModalProps {
  stories: PendoStory[];
  initialIndex: number;
  currentUser: UserProfile;
  currentUid: string;
  onClose: () => void;
  onDeleted: (storyId: string) => void;
  onLikedChanged?: (storyId: string, liked: boolean) => void;
  onOpenPublicProfile?: (uid: string) => void;
}

function formatExpiryRemaining(expiresAt: number): string {
  const diffMs = Math.max(0, expiresAt - Date.now());
  const hours = Math.floor(diffMs / 3_600_000);
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  if (hours > 0) return `Expires in ${hours}h ${mins}m`;
  if (mins > 0) return `Expires in ${mins}m`;
  return 'Expiring soon';
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialIndex,
  currentUser,
  currentUid,
  onClose,
  onDeleted,
  onLikedChanged,
  onOpenPublicProfile,
}) => {
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), Math.max(0, stories.length - 1)));
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [viewers, setViewers] = useState<StoryViewer[]>([]);
  const [showViewers, setShowViewers] = useState(false);
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('INAPPROPRIATE_CONTENT');
  const [reportDetails, setReportDetails] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const story = stories[index];
  const isOwner = story?.authorId === currentUid;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < stories.length - 1) setIndex((i) => i + 1);
      if (e.key === 'ArrowLeft' && index > 0) setIndex((i) => i - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [index, stories.length, onClose]);

  useEffect(() => {
    if (!story) return;
    setShowViewers(false);
    setShowReportBox(false);
    setStatusNote(null);

    if (story.authorId !== currentUid) {
      recordStoryViewAndTrack({
        story,
        viewerId: currentUid,
        viewerName: currentUser.name || 'Pendo Member',
        viewerPhoto: currentUser.photoUrl,
      }).catch(() => {});
    } else {
      fetchStoryViewers(story.id)
        .then((rows) => setViewers(rows))
        .catch(() => setViewers([]));
    }
  }, [story?.id, currentUid]);

  if (!story) return null;

  const handleLikeToggle = async () => {
    const currentlyLiked = Boolean(likedMap[story.id]);
    const nextLiked = !currentlyLiked;
    setLikedMap((prev) => ({ ...prev, [story.id]: nextLiked }));
    onLikedChanged?.(story.id, nextLiked);
    await toggleStoryLike(story, currentUid).catch(() => {});
  };

  const handleDelete = async () => {
    setIsBusy(true);
    try {
      await deletePendoStory(story);
      onDeleted(story.id);
      if (stories.length <= 1) {
        onClose();
      } else {
        setIndex((prev) => Math.max(0, Math.min(prev, stories.length - 2)));
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      await submitSocialReport({
        reporterId: currentUid,
        reporterName: currentUser.name || 'Pendo Member',
        targetType: 'STORY',
        targetId: story.id,
        targetOwnerId: story.authorId,
        targetExcerpt: story.caption || story.textOverlay || 'Story media',
        reason: reportReason,
        details: reportDetails.trim() || 'Reported from story viewer',
      });
      setShowReportBox(false);
      setReportDetails('');
      setStatusNote('Story report submitted for safety review.');
    } finally {
      setIsBusy(false);
    }
  };

  const liked = Boolean(likedMap[story.id]);
  const displayLikes = (story.likesCount || 0) + (liked ? 1 : 0);

  return (
    <div
      className="fixed inset-0 z-[180] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Story by ${story.authorName}`}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-800 text-white flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top progress strips */}
        <div className="px-4 pt-3 pb-2 flex items-center gap-1">
          {stories.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`View story ${idx + 1}`}
              onClick={() => setIndex(idx)}
              className={`h-1 flex-1 rounded-full transition cursor-pointer ${
                idx <= index ? 'bg-rose-500' : 'bg-white/25'
              }`}
            />
          ))}
        </div>

        {/* Author Header */}
        <div className="px-4 pb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPublicProfile?.(story.authorId);
            }}
            className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full overflow-hidden border border-white/20 shrink-0">
              <SafeAvatar src={story.authorPhoto} name={story.authorName} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold truncate">{story.authorName}</span>
                {story.authorVerified && <ShieldCheck size={14} className="text-emerald-400 shrink-0" />}
              </div>
              <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                <span>{formatExpiryRemaining(story.expiresAt)}</span>
                <span aria-hidden="true">·</span>
                <span>{story.visibility === 'PUBLIC' ? 'Public' : story.visibility === 'CONNECTIONS' ? 'Connections' : 'Followers'}</span>
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {isOwner && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleDelete}
                aria-label="Delete story"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-rose-300 hover:bg-white/10 transition cursor-pointer"
              >
                <Trash2 size={18} />
              </button>
            )}
            {!isOwner && (
              <button
                type="button"
                onClick={() => setShowReportBox((v) => !v)}
                aria-label="Report story"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-200 hover:bg-white/10 transition cursor-pointer"
              >
                <Flag size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close story viewer"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-200 hover:bg-white/10 transition cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Story Media Frame */}
        <div className="relative bg-black flex-1 min-h-[340px] max-h-[60vh] flex items-center justify-center overflow-hidden">
          {story.mediaType === 'VIDEO' ? (
            <video
              key={story.id}
              src={story.mediaUrl}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain"
            />
          ) : (
            <img
              src={story.mediaUrl}
              alt={story.caption || `${story.authorName} story`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          )}

          {(story.textOverlay || story.caption) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5 pt-14 space-y-1">
              {story.textOverlay && (
                <p className="text-base font-bold text-white text-center">{story.textOverlay}</p>
              )}
              {story.caption && (
                <p className="text-xs text-slate-200 text-center">{story.caption}</p>
              )}
            </div>
          )}

          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              aria-label="Previous story"
              className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center transition cursor-pointer"
            >
              <ChevronLeft size={20} />
            </button>
          )}
          {index < stories.length - 1 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.min(stories.length - 1, i + 1))}
              aria-label="Next story"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center transition cursor-pointer"
            >
              <ChevronRight size={20} />
            </button>
          )}
        </div>

        {/* Status or Report inline box */}
        {statusNote && (
          <div className="px-4 py-2 bg-emerald-950 text-emerald-200 text-xs font-semibold">
            {statusNote}
          </div>
        )}

        {showReportBox && !isOwner && (
          <form onSubmit={handleSubmitReport} className="p-4 bg-slate-800 border-t border-slate-700 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Report Story</span>
              <button
                type="button"
                onClick={() => setShowReportBox(false)}
                className="text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as ReportReason)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="INAPPROPRIATE_CONTENT">Inappropriate Content</option>
              <option value="HARASSMENT">Harassment or Abuse</option>
              <option value="SCAM_OR_SOLICITATION">Scam or Solicitation</option>
              <option value="FAKE_PROFILE">Impersonation or Misleading</option>
              <option value="OTHER">Other Concern</option>
            </select>
            <input
              type="text"
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional details for human moderators..."
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              disabled={isBusy}
              className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white cursor-pointer"
            >
              Submit Report
            </button>
          </form>
        )}

        {/* Footer Engagement Bar */}
        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLikeToggle}
              className={`min-h-[44px] px-3.5 rounded-xl flex items-center gap-1.5 text-xs font-bold transition cursor-pointer ${
                liked ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Heart size={15} className={liked ? 'fill-current' : ''} />
              <span className="tabular-nums">{displayLikes}</span>
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => setShowViewers((v) => !v)}
                className="min-h-[44px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5 text-xs font-bold transition cursor-pointer"
              >
                <Eye size={15} />
                <span className="tabular-nums">
                  {Math.max(story.viewersCount || 0, viewers.length)} views
                </span>
              </button>
            )}
          </div>

          <span className="text-xs text-slate-400 tabular-nums">
            {index + 1} / {stories.length}
          </span>
        </div>

        {/* Owner Viewer Stats Drawer */}
        {isOwner && showViewers && (
          <div className="max-h-40 overflow-y-auto px-4 py-3 bg-slate-950 border-t border-slate-800 space-y-2">
            <p className="text-xs font-bold text-slate-300">Story Viewers</p>
            {viewers.length === 0 ? (
              <p className="text-xs text-slate-500">No viewers recorded yet.</p>
            ) : (
              viewers.map((v) => (
                <div key={v.viewerId} className="flex items-center gap-2 text-xs text-slate-200">
                  <div className="w-6 h-6 rounded-full overflow-hidden shrink-0">
                    <SafeAvatar src={v.viewerPhoto} name={v.viewerName} />
                  </div>
                  <span className="truncate font-medium">{v.viewerName}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
