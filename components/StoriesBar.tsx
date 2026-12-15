import React, { useMemo, useState } from 'react';
import { Plus, Play } from 'lucide-react';
import { PendoStory, UserProfile } from '../types';
import { SafeAvatar } from './ui/SafeAvatar';
import { StoryComposerModal } from './StoryComposerModal';
import { StoryViewerModal } from './StoryViewerModal';
import { isStoryExpired } from '../src/lib/socialHelpers';

interface StoriesBarProps {
  stories: PendoStory[];
  currentUser: UserProfile;
  currentUid: string;
  connectionIds: string[];
  followerIds: string[];
  blockedUserIds: string[];
  mutedUserIds: string[];
  onStoryCreated: (story: PendoStory) => void;
  onStoryDeleted: (storyId: string) => void;
  onOpenPublicProfile?: (uid: string) => void;
}

export const StoriesBar: React.FC<StoriesBarProps> = ({
  stories,
  currentUser,
  currentUid,
  connectionIds,
  followerIds,
  blockedUserIds,
  mutedUserIds,
  onStoryCreated,
  onStoryDeleted,
  onOpenPublicProfile,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [viewerStartIndex, setViewerStartIndex] = useState<number | null>(null);

  const visibleStories = useMemo(() => {
    const blocked = new Set(blockedUserIds);
    const muted = new Set(mutedUserIds);
    const now = Date.now();
    return stories.filter(
      (s) => !s.removed && !isStoryExpired(s, now) && !blocked.has(s.authorId) && !muted.has(s.authorId)
    );
  }, [stories, blockedUserIds, mutedUserIds]);

  const groupedAuthors = useMemo(() => {
    const seen = new Map<string, { story: PendoStory; index: number; count: number }>();
    visibleStories.forEach((story, idx) => {
      const existing = seen.get(story.authorId);
      if (existing) {
        existing.count += 1;
      } else {
        seen.set(story.authorId, { story, index: idx, count: 1 });
      }
    });
    return Array.from(seen.values());
  }, [visibleStories]);

  return (
    <section aria-label="24-Hour Pendo Stories" className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <h2 className="text-sm font-extrabold text-slate-900">Pendo Stories</h2>
          <span aria-hidden="true">·</span>
          <span>Expires in 24h</span>
        </div>
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="min-h-[36px] px-3 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer whitespace-nowrap"
        >
          + Add Story
        </button>
      </div>

      <div className="flex items-start gap-3 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="flex flex-col items-center gap-1.5 shrink-0 w-18 group cursor-pointer"
        >
          <div className="w-14 h-14 rounded-full border-2 border-dashed border-rose-300 bg-rose-50/70 group-hover:border-rose-500 flex items-center justify-center relative transition">
            <div className="w-11 h-11 rounded-full overflow-hidden opacity-85">
              <SafeAvatar src={currentUser.photoUrl} name={currentUser.name || 'You'} />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow">
              <Plus size={13} />
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-700 truncate max-w-[70px]">Your Story</span>
        </button>

        {groupedAuthors.length === 0 ? (
          <div className="flex items-center py-3 px-2 text-xs text-slate-500">
            No active stories right now. Share a 24-hour photo or video story to kick things off.
          </div>
        ) : (
          groupedAuthors.map(({ story, index, count }) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setViewerStartIndex(index)}
              className="flex flex-col items-center gap-1.5 shrink-0 w-18 group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr from-rose-600 via-amber-500 to-rose-400 relative">
                <div className="w-full h-full rounded-full overflow-hidden border-2 border-white bg-slate-100">
                  <SafeAvatar
                    src={story.thumbnailUrl || (story.mediaType === 'PHOTO' ? story.mediaUrl : story.authorPhoto)}
                    name={story.authorName}
                  />
                </div>
                {story.mediaType === 'VIDEO' && (
                  <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center border border-white">
                    <Play size={9} className="fill-current" />
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold text-slate-800 truncate max-w-[72px]">
                {story.authorName}
                {count > 1 ? ` (${count})` : ''}
              </span>
            </button>
          ))
        )}
      </div>

      <StoryComposerModal
        open={composerOpen}
        currentUser={currentUser}
        currentUid={currentUid}
        connectionIds={connectionIds}
        followerIds={followerIds}
        onClose={() => setComposerOpen(false)}
        onCreated={(story) => {
          onStoryCreated(story);
        }}
      />

      {viewerStartIndex !== null && visibleStories.length > 0 && (
        <StoryViewerModal
          stories={visibleStories}
          initialIndex={viewerStartIndex}
          currentUser={currentUser}
          currentUid={currentUid}
          onClose={() => setViewerStartIndex(null)}
          onDeleted={onStoryDeleted}
          onOpenPublicProfile={onOpenPublicProfile}
        />
      )}
    </section>
  );
};
