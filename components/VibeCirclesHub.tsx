import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  ShieldCheck,
  Lock,
  Calendar,
  MapPin,
  Users,
  MessageCircle,
  CheckCircle2,
  ArrowRight,
  Compass,
  Loader2,
  Shield,
  Plus,
  Heart,
  Trash2,
  Send,
  X,
  UserMinus,
  LogOut,
  Search,
  TrendingUp,
  Megaphone,
  Image as ImageIcon,
  Flag,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';
import {
  CircleAnnouncement,
  CircleComment,
  CircleCommunity,
  CircleJoinRequest,
  CircleMembership,
  CirclePhoto,
  CirclePost,
  CommunityFeedFilter,
  ReportReason,
  SocialEvent,
  UserProfile,
  VibeMeetupEvent,
} from '../types';
import {
  VIBE_CIRCLE_RULES,
  VIBE_COMPATIBILITY_QUIZ,
  scoreVibeCompatibilityQuiz,
} from '../src/lib/vibeCirclesData';
import { calculateTrustScore } from '../src/lib/trustScore';
import {
  addCircleCommentInFirestore,
  createCirclePostInFirestore,
  deleteCirclePostInFirestore,
  joinCircleInFirestore,
  leaveCircleInFirestore,
  listCircleCommentsFromFirestore,
  listCircleMembersFromFirestore,
  listCirclePostsFromFirestore,
  removeCircleMemberInFirestore,
  toggleCirclePostLikeInFirestore,
} from '../services/pendoDataService';
import {
  addCirclePhoto,
  createCircleAnnouncement,
  deleteCirclePhoto,
  fetchEventsPage,
  listCircleAnnouncements,
  listCircleJoinRequests,
  listCirclePhotos,
  requestToJoinCircle,
  reviewCircleJoinRequest,
  submitSocialReport,
  updateCircleMemberRole,
} from '../services/socialService';
import { processPhotoUploadWithThumbnail } from '../services/mediaUtils';
import { uploadSocialMediaToStorage } from '../services/firebase';
import { SafeAvatar } from './ui/SafeAvatar';
import { useToast } from './ui/ToastProvider';
import { rankCommunitiesWithExplanations } from '../src/lib/smartRecommendations';
import { screenPublicContentAdvisory } from '../services/stage3Service';

interface VibeCirclesHubProps {
  userProfile: UserProfile;
  isGuestUser?: boolean;
  circles?: CircleCommunity[];
  joinedCircleIds?: string[];
  lastMeetupUpdate?: VibeMeetupEvent | null;
  onSaveQuizResult: (result: { recommendedCircle: string; vibeCircle: string }) => void;
  onEnterCircleChat: (groupChatId: string) => void;
  onExploreCircleProfiles: (circleName: string) => void;
  onOpenVerification: () => void;
  onOpenSafetyCheckin: (venueName: string) => void;
  onOpenCreateCircle?: () => void;
  onOpenEvents?: () => void;
  onCircleMembershipChanged?: (circleId: string, joined: boolean) => void;
}

export const VibeCirclesHub: React.FC<VibeCirclesHubProps> = ({
  userProfile,
  isGuestUser = false,
  circles: remoteCircles = [],
  joinedCircleIds = [],
  lastMeetupUpdate,
  onSaveQuizResult,
  onEnterCircleChat,
  onExploreCircleProfiles,
  onOpenVerification,
  onOpenSafetyCheckin,
  onOpenCreateCircle,
  onOpenEvents,
  onCircleMembershipChanged,
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'CIRCLES' | 'MEETUPS' | 'QUIZ'>('CIRCLES');
  const [meetups, setMeetups] = useState<VibeMeetupEvent[]>([]);
  const [loadingMeetups, setLoadingMeetups] = useState(true);
  const [rsvpPendingId, setRsvpPendingId] = useState<string | null>(null);
  const [rsvpFeedback, setRsvpFeedback] = useState<{ eventId: string; type: 'ok' | 'err'; msg: string } | null>(null);

  // Community Circle Feed & Members Modal State
  const [activeCircle, setActiveCircle] = useState<CircleCommunity | null>(null);
  const [circleFeedTab, setCircleFeedTab] = useState<
    'POSTS' | 'ANNOUNCEMENTS' | 'EVENTS' | 'PHOTOS' | 'MEMBERS' | 'GUIDELINES'
  >('POSTS');
  const [posts, setPosts] = useState<CirclePost[]>([]);
  const [members, setMembers] = useState<CircleMembership[]>([]);
  const [announcements, setAnnouncements] = useState<CircleAnnouncement[]>([]);
  const [circleEvents, setCircleEvents] = useState<SocialEvent[]>([]);
  const [circlePhotos, setCirclePhotos] = useState<CirclePhoto[]>([]);
  const [joinRequests, setJoinRequests] = useState<CircleJoinRequest[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [uploadingCirclePhoto, setUploadingCirclePhoto] = useState(false);
  const [circleReportReason, setCircleReportReason] = useState<ReportReason>('SPAM');
  const [circleReportDetails, setCircleReportDetails] = useState('');
  const [joinRequestNote, setJoinRequestNote] = useState('');
  const [joinRequestSent, setJoinRequestSent] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [newPostText, setNewPostText] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [joiningCircleId, setJoiningCircleId] = useState<string | null>(null);
  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CircleComment[]>>({});
  const [commentText, setCommentText] = useState('');
  const [communityFilter, setCommunityFilter] = useState<CommunityFeedFilter>('ALL');
  const [communitySearch, setCommunitySearch] = useState('');

  // 4-Question Vibe Compatibility Quiz state
  const [quizStep, setQuizStep] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizOutcome, setQuizOutcome] = useState<ReturnType<typeof scoreVibeCompatibilityQuiz> | null>(
    userProfile.vibeQuizCompleted && userProfile.recommendedVibeCircle
      ? {
          recommendedCircle: userProfile.recommendedVibeCircle,
          compatibilityPercent: 94,
          runnerUpCircle: 'Soft Life',
          sheshSummary: VIBE_CIRCLE_RULES[userProfile.recommendedVibeCircle]?.tagline || 'Verified Kenyan community match.',
        }
      : null
  );

  const userId = userProfile.uid || 'guest_user';
  const trustScore = userProfile.trustScore || calculateTrustScore(userProfile).total;
  const userAge = userProfile.age || 18;

  useEffect(() => {
    if (!activeCircle) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCircle(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCircle]);

  useEffect(() => {
    let cancelled = false;
    setLoadingMeetups(true);
    fetch(`/api/vibes/meetups?userId=${encodeURIComponent(userId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.meetups) {
          setMeetups(data.meetups);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingMeetups(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!lastMeetupUpdate) return;
    setMeetups((prev) =>
      prev.map((m) => (m.id === lastMeetupUpdate.id ? { ...m, rsvpCount: lastMeetupUpdate.rsvpCount } : m))
    );
  }, [lastMeetupUpdate]);

  const openCircleDiscussion = async (circle: CircleCommunity) => {
    setActiveCircle(circle);
    setCircleFeedTab('POSTS');
    setJoinRequestSent(false);
    setLoadingFeed(true);
    try {
      const [loadedPosts, loadedMembers, loadedAnn, loadedEvents, loadedPhotos, loadedReqs] =
        await Promise.all([
          listCirclePostsFromFirestore(circle.id),
          listCircleMembersFromFirestore(circle.id),
          listCircleAnnouncements(circle.id),
          fetchEventsPage({ circleId: circle.id, currentUid: userId }),
          listCirclePhotos(circle.id),
          circle.ownerId === userId || circle.moderatorIds?.includes(userId)
            ? listCircleJoinRequests(circle.id)
            : Promise.resolve([]),
        ]);
      setPosts(loadedPosts);
      setMembers(loadedMembers);
      setAnnouncements(loadedAnn);
      setCircleEvents(loadedEvents);
      setCirclePhotos(loadedPhotos);
      setJoinRequests(loadedReqs);
    } catch {
      setPosts([]);
      setMembers([]);
      setAnnouncements([]);
      setCircleEvents([]);
      setCirclePhotos([]);
      setJoinRequests([]);
    } finally {
      setLoadingFeed(false);
    }
  };

  const handleToggleCircleMembership = async (circle: CircleCommunity, isMember: boolean) => {
    if (isGuestUser) {
      toast.info('Sign in with Google or Email to join persistent community circles.');
      return;
    }
    setJoiningCircleId(circle.id);
    try {
      if (isMember) {
        await leaveCircleInFirestore(circle.id, userId);
        onCircleMembershipChanged?.(circle.id, false);
        toast.info(`Left ${circle.name}.`);
      } else {
        await joinCircleInFirestore({
          circleId: circle.id,
          userId,
          userName: userProfile.name || 'Pendo Member',
          userPhoto: userProfile.photoUrl || '',
        });
        onCircleMembershipChanged?.(circle.id, true);
        toast.success(`Joined ${circle.name}!`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Could not update circle membership.');
    } finally {
      setJoiningCircleId(null);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !newPostText.trim() || isPosting) return;
    if (isGuestUser) {
      toast.info('Sign in with an account to publish community posts.');
      return;
    }
    setIsPosting(true);
    try {
      const created = await createCirclePostInFirestore({
        circleId: activeCircle.id,
        authorId: userId,
        authorName: userProfile.name || 'Pendo Member',
        authorPhoto: userProfile.photoUrl || '',
        authorVerified: Boolean(userProfile.isVerified),
        content: newPostText,
      });
      setPosts((prev) => [created, ...prev]);
      const submittedText = newPostText;
      setNewPostText('');
      toast.success('Post shared in circle.');
      // Non-blocking AI advisory screening (public content only; never auto-bans)
      void screenPublicContentAdvisory({
        sourceType: 'CIRCLE_POST',
        sourceId: created.id,
        authorId: userId,
        authorName: userProfile.name || 'Pendo Member',
        text: submittedText,
      });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to publish post.');
    } finally {
      setIsPosting(false);
    }
  };

  const handleToggleLikePost = async (post: CirclePost) => {
    if (!activeCircle || isGuestUser) return;
    try {
      const liked = await toggleCirclePostLikeInFirestore(activeCircle.id, post.id, userId);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, likesCount: Math.max(0, p.likesCount + (liked ? 1 : -1)) }
            : p
        )
      );
    } catch {}
  };

  const handleDeletePost = async (post: CirclePost) => {
    if (!activeCircle || isGuestUser) return;
    try {
      await deleteCirclePostInFirestore(activeCircle.id, post.id);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      toast.info('Post removed.');
    } catch {
      toast.error('Only the author or circle moderator can delete this post.');
    }
  };

  const handleOpenComments = async (postId: string) => {
    if (activeCommentsPostId === postId) {
      setActiveCommentsPostId(null);
      return;
    }
    setActiveCommentsPostId(postId);
    if (!activeCircle) return;
    const loaded = await listCircleCommentsFromFirestore(activeCircle.id, postId);
    setCommentsByPost((prev) => ({ ...prev, [postId]: loaded }));
  };

  const handleAddComment = async (postId: string) => {
    if (!activeCircle || !commentText.trim() || isGuestUser) return;
    try {
      const cmt = await addCircleCommentInFirestore({
        circleId: activeCircle.id,
        postId,
        authorId: userId,
        authorName: userProfile.name || 'Pendo Member',
        authorPhoto: userProfile.photoUrl || '',
        content: commentText,
      });
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), cmt],
      }));
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p))
      );
      const submittedComment = commentText;
      setCommentText('');
      void screenPublicContentAdvisory({
        sourceType: 'CIRCLE_COMMENT',
        sourceId: cmt.id,
        authorId: userId,
        authorName: userProfile.name || 'Pendo Member',
        text: submittedComment,
      });
    } catch {
      toast.error('Could not add comment.');
    }
  };

  const handleRemoveMember = async (member: CircleMembership) => {
    if (!activeCircle || isGuestUser) return;
    try {
      await removeCircleMemberInFirestore(activeCircle.id, member.userId);
      setMembers((prev) => prev.filter((m) => m.userId !== member.userId));
      toast.info(`${member.userName} removed from circle.`);
    } catch {
      toast.error('Only circle owners/moderators can remove members.');
    }
  };

  const handleAnswerQuiz = (questionId: string, optionId: string) => {
    const nextAnswers = { ...quizAnswers, [questionId]: optionId };
    setQuizAnswers(nextAnswers);

    if (quizStep + 1 < VIBE_COMPATIBILITY_QUIZ.length) {
      setQuizStep(quizStep + 1);
    } else {
      const outcome = scoreVibeCompatibilityQuiz(nextAnswers);
      setQuizOutcome(outcome);
      onSaveQuizResult({
        recommendedCircle: outcome.recommendedCircle,
        vibeCircle: outcome.recommendedCircle,
      });
    }
  };

  const handleToggleRsvp = async (event: VibeMeetupEvent) => {
    setRsvpPendingId(event.id);
    setRsvpFeedback(null);
    try {
      const { auth } = await import('../services/firebase');
      if (isGuestUser || !auth.currentUser || auth.currentUser.isAnonymous) {
        setRsvpFeedback({
          eventId: event.id,
          type: 'err',
          msg: `${event.vibeCircle} requires verified members (Trust Score ${event.minTrustScore}%+) — sign in and complete Live Selfie Verification to RSVP.`,
        });
        return;
      }
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/vibes/rsvp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          eventId: event.id,
          userName: userProfile.name || 'Pendo Member',
          userAge,
          userTrustScore: trustScore,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setRsvpFeedback({
          eventId: event.id,
          type: 'err',
          msg: data?.error || 'Unable to RSVP for this meetup right now.',
        });
        return;
      }
      if (data?.event) {
        setMeetups((prev) => prev.map((m) => (m.id === data.event.id ? data.event : m)));
        setRsvpFeedback({
          eventId: event.id,
          type: 'ok',
          msg:
            data.action === 'JOINED'
              ? 'RSVP confirmed! Activate Date Safety Check-In before heading out.'
              : 'RSVP cancelled.',
        });
      }
    } catch {
      setRsvpFeedback({
        eventId: event.id,
        type: 'err',
        msg: 'Network error confirming meetup RSVP.',
      });
    } finally {
      setRsvpPendingId(null);
    }
  };

  const officialRules = Object.values(VIBE_CIRCLE_RULES);
  const normalizedOfficialCircles: CircleCommunity[] = officialRules.map((rule) => {
    const remote = remoteCircles.find((rc) => rc.id === `circle_${rule.groupChatId}`);
    return (
      remote || {
        id: `circle_${rule.groupChatId}`,
        name: rule.name,
        category: 'Official Kenyan Vibe',
        tagline: rule.tagline,
        description: rule.description,
        photoUrl: '',
        ownerId: 'system',
        moderatorIds: [],
        isOfficial: true,
        minAge: rule.minAge,
        minTrustScore: rule.minTrustScore,
        groupChatId: rule.groupChatId,
        memberCount: 0,
        createdAt: 0,
      }
    );
  });
  const customCircles = remoteCircles.filter((rc) => !rc.isOfficial);
  const allCommunitiesCombined = [...normalizedOfficialCircles, ...customCircles];
  const activityByCircle: Record<string, { recentPosts: number; lastActivityAt: number }> = {};
  if (activeCircle) {
    activityByCircle[activeCircle.id] = {
      recentPosts: posts.length,
      lastActivityAt: posts[0]?.createdAt || activeCircle.createdAt || 0,
    };
  }
  const normalizedSearch = communitySearch.trim().toLowerCase();
  const rankedCommunities = rankCommunitiesWithExplanations(
    allCommunitiesCombined,
    userProfile,
    activityByCircle
  )
    .filter((item) => {
      if (!normalizedSearch) return true;
      const c = item.circle;
      return `${c.name} ${c.tagline} ${c.description} ${c.category}`
        .toLowerCase()
        .includes(normalizedSearch);
    })
    .sort((a, b) => {
      if (communityFilter === 'RECOMMENDED') return b.recommendationScore - a.recommendationScore;
      if (communityFilter === 'TRENDING') return b.trendingScore - a.trendingScore;
      if (communityFilter === 'RECENTLY_ACTIVE') return b.lastActivityAt - a.lastActivityAt;
      return 0;
    });
  const officialByName = new Map(officialRules.map((r) => [r.name, r]));

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-slate-900 pb-24">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-4 pt-4 pb-3 sticky top-0 z-10">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              Kenyan Vibe Circles
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Age {userAge}+ · Ngao Trust{' '}
              <span className="font-mono font-bold tabular-nums text-emerald-700">{trustScore}%</span>
              {userProfile.recommendedVibeCircle ? ` · Match: ${userProfile.recommendedVibeCircle}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenCreateCircle && (
              <button
                type="button"
                onClick={onOpenCreateCircle}
                className="min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus size={15} aria-hidden="true" />
                <span>Create</span>
              </button>
            )}
            {trustScore < 70 && (
              <button
                type="button"
                onClick={onOpenVerification}
                className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <ShieldCheck size={15} />
                <span>Verify 70%+</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
          {[
            { id: 'CIRCLES', label: 'Circle Lounges' },
            { id: 'MEETUPS', label: `Meetups (${meetups.length})` },
            { id: 'QUIZ', label: quizOutcome ? 'Quiz Result' : 'Vibe Quiz' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`min-h-[40px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4">
        {/* TAB 1: GATED KENYAN VIBE CIRCLES & COMMUNITY FEEDS */}
        {activeTab === 'CIRCLES' && (
          <div className="space-y-3">
            {!quizOutcome && (
              <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-amber-300 flex items-center gap-1">
                    <Sparkles size={14} /> 30-Second Kenyan Vibe Quiz
                  </p>
                  <p className="text-xs text-slate-200 mt-0.5">
                    Find out whether you belong in Kilimani Mums, Mama wa Harrier, Ben 10, or Wababa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('QUIZ')}
                  className="min-h-[44px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Take Quiz
                </button>
              </div>
            )}

            {/* Stage 3 Module 3: Intelligent Community Filters & Search */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="text"
                  value={communitySearch}
                  onChange={(e) => setCommunitySearch(e.target.value)}
                  placeholder="Search Kenyan circles by topic, city, or vibe..."
                  aria-label="Search Kenyan Vibe Circles"
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:border-rose-500 outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'ALL', label: 'All Circles' },
                    { id: 'RECOMMENDED', label: 'Recommended' },
                    { id: 'TRENDING', label: 'Trending' },
                    { id: 'RECENTLY_ACTIVE', label: 'Recently Active' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setCommunityFilter(chip.id)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      communityFilter === chip.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {rankedCommunities.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
                <p className="text-sm font-bold text-slate-800">No circles match &ldquo;{communitySearch}&rdquo;</p>
                <button
                  type="button"
                  onClick={() => {
                    setCommunitySearch('');
                    setCommunityFilter('ALL');
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Clear Filter
                </button>
              </div>
            ) : (
              rankedCommunities.map((insight) => {
                const circle = insight.circle;
                const officialRule = officialByName.get(circle.name);
                const minAge = officialRule?.minAge ?? circle.minAge ?? 18;
                const minTrust = officialRule?.minTrustScore ?? circle.minTrustScore ?? 0;
                const meetsAge = userAge >= minAge;
                const meetsTrust = trustScore >= minTrust;
                const unlocked = meetsAge && meetsTrust;
                const isRecommended = userProfile.recommendedVibeCircle === circle.name;
                const matchingRemote = remoteCircles.find((rc) => rc.id === circle.id);
                const isJoined = joinedCircleIds.includes(circle.id);

                return (
                  <article
                    key={circle.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-extrabold text-slate-900">{circle.name}</h2>
                          {isRecommended && (
                            <span className="text-[11px] font-bold text-rose-600">· Top Quiz Fit</span>
                          )}
                          {insight.trendingScore >= 10 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                              <TrendingUp size={11} aria-hidden="true" /> Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-slate-600 mt-0.5">
                          {circle.tagline || circle.category}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                          unlocked ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {unlocked ? (
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck size={14} /> Open
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Lock size={13} /> {minAge}+ · {minTrust}%
                          </span>
                        )}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{circle.description}</p>

                    <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-700 flex items-center justify-between gap-2">
                      <span>
                        <strong className="text-indigo-700">Why recommended:</strong> {insight.reason}
                      </span>
                      <span className="font-mono font-bold text-slate-500 shrink-0">
                        Fit {insight.recommendationScore}%
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 font-medium flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Entry Gate: <span className="font-mono tabular-nums">{minAge}+ yrs</span> · Trust{' '}
                        <span className="font-mono tabular-nums">{minTrust}%+</span> · Free Access
                      </span>
                      <span className="font-mono font-bold text-slate-700">
                        {circle.memberCount || 0} members{insight.recentActivityCount > 0 ? ` · ${insight.recentActivityCount} posts` : ''}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {unlocked ? (
                        <>
                          {circle.groupChatId && (
                            <button
                              type="button"
                              onClick={() => onEnterCircleChat(circle.groupChatId!)}
                              className="flex-1 min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <MessageCircle size={15} />
                              <span>Enter Lounge</span>
                            </button>
                          )}
                          {officialRule && (
                            <button
                              type="button"
                              onClick={() => onExploreCircleProfiles(circle.name)}
                              className="flex-1 min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Compass size={15} />
                              <span>Browse Singles</span>
                            </button>
                          )}
                          {matchingRemote && (
                            <>
                              <button
                                type="button"
                                onClick={() => openCircleDiscussion(matchingRemote)}
                                className="min-h-[44px] px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer"
                              >
                                {officialRule ? 'Feed' : 'Open Discussion Feed'}
                              </button>
                              <button
                                type="button"
                                disabled={joiningCircleId === matchingRemote.id}
                                onClick={() => handleToggleCircleMembership(matchingRemote, isJoined)}
                                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                                  isJoined
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                                }`}
                              >
                                {isJoined ? 'Joined' : 'Join'}
                              </button>
                            </>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={onOpenVerification}
                          className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck size={15} />
                          <span>
                            {!meetsAge
                              ? `Requires Age ${minAge}+ in Profile`
                              : `Verify Selfie to Unlock (${trustScore}% / ${minTrust}%)`}
                          </span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: VIBE CIRCLE EVENT MEETUPS & RSVPS */}
        {activeTab === 'MEETUPS' && (
          <div className="space-y-3">
            {loadingMeetups ? (
              <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
                <Loader2 size={24} className="animate-spin text-rose-600" />
                <span className="text-xs font-medium">Loading Kenyan Vibe Meetups...</span>
              </div>
            ) : (
              meetups.map((event) => {
                const isPending = rsvpPendingId === event.id;
                const feedback = rsvpFeedback?.eventId === event.id ? rsvpFeedback : null;
                return (
                  <article
                    key={event.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold text-rose-600">
                          {event.vibeCircle} · {event.city}
                        </p>
                        <h2 className="text-base font-extrabold text-slate-900 mt-0.5">{event.title}</h2>
                      </div>
                      <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 shrink-0">
                        Free Entry
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{event.description}</p>

                    <div className="text-xs text-slate-700 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <MapPin size={14} className="text-rose-600 shrink-0" />
                        <span className="font-semibold">{event.venueName}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={13} /> {event.dateLabel}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-slate-700">
                          <Users size={13} /> {event.rsvpCount}/{event.maxCapacity} going
                        </span>
                        <span>·</span>
                        <span>Host: {event.safeHostName}</span>
                      </div>
                    </div>

                    {feedback && (
                      <div
                        className={`p-2.5 rounded-xl text-xs font-semibold ${
                          feedback.type === 'ok'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {feedback.msg}
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleRsvp(event)}
                        className={`flex-1 min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          event.hasRsvped
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-rose-600 hover:bg-rose-700 text-white'
                        } disabled:opacity-60`}
                      >
                        {isPending ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : event.hasRsvped ? (
                          <>
                            <CheckCircle2 size={15} />
                            <span>Going · Tap to Cancel</span>
                          </>
                        ) : (
                          <span>RSVP to Meetup</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSafetyCheckin(event.venueName)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        title="Activate Date Safety Check-In for this venue"
                      >
                        <Shield size={15} className="text-emerald-600" />
                        <span>Safety Check-In</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: VIBE COMPATIBILITY QUIZ */}
        {activeTab === 'QUIZ' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            {quizOutcome ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-600">
                    Your Kenyan Vibe Circle Match
                  </span>
                  <span className="font-mono font-extrabold text-sm tabular-nums text-emerald-700">
                    {quizOutcome.compatibilityPercent}% Match
                  </span>
                </div>
                <h2 className="text-2xl font-black text-slate-900">{quizOutcome.recommendedCircle}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{quizOutcome.sheshSummary}</p>
                <p className="text-xs text-slate-500">
                  Runner-up circle: <span className="font-bold text-slate-800">{quizOutcome.runnerUpCircle}</span>
                </p>

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onExploreCircleProfiles(quizOutcome.recommendedCircle)}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Meet {quizOutcome.recommendedCircle} Singles</span>
                    <ArrowRight size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuizOutcome(null);
                      setQuizAnswers({});
                      setQuizStep(0);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Retake Quiz
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-bold text-rose-600">Vibe Compatibility Quiz</span>
                  <span className="font-mono tabular-nums font-bold">
                    {quizStep + 1} / {VIBE_COMPATIBILITY_QUIZ.length}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {VIBE_COMPATIBILITY_QUIZ[quizStep].prompt}
                </h2>
                <div className="space-y-2.5">
                  {VIBE_COMPATIBILITY_QUIZ[quizStep].options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid="vibe-quiz-option"
                      onClick={() => handleAnswerQuiz(VIBE_COMPATIBILITY_QUIZ[quizStep].id, opt.id)}
                      className="w-full min-h-[48px] p-3.5 rounded-xl border border-slate-200 hover:border-rose-500 hover:bg-rose-50/40 text-left text-xs font-bold text-slate-800 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span>{opt.label}</span>
                      <ArrowRight size={15} className="text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Circle Discussion Feed & Members Modal */}
      {activeCircle && (
        <div
          className="fixed inset-0 z-[75] bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeCircle.name} Community Feed`}
        >
          <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-black text-slate-900 truncate">{activeCircle.name}</h3>
                <p className="text-xs text-slate-500 truncate">{activeCircle.tagline || activeCircle.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveCircle(null)}
                aria-label="Close Circle Feed"
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex overflow-x-auto gap-1.5 p-2 bg-slate-100 no-scrollbar" role="tablist" aria-label="Circle sections">
              {(
                [
                  { id: 'POSTS', label: `Posts (${posts.length})` },
                  { id: 'ANNOUNCEMENTS', label: `Notices (${announcements.length})` },
                  { id: 'EVENTS', label: `Events (${circleEvents.length})` },
                  { id: 'PHOTOS', label: `Gallery (${circlePhotos.length})` },
                  { id: 'MEMBERS', label: `Members (${members.length})` },
                  { id: 'GUIDELINES', label: 'Rules & Safety' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={circleFeedTab === tab.id}
                  onClick={() => setCircleFeedTab(tab.id)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    circleFeedTab === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {loadingFeed ? (
                <div className="py-12 flex items-center justify-center text-slate-500 gap-2">
                  <Loader2 size={20} className="animate-spin text-rose-600" />
                  <span className="text-xs font-semibold">Loading circle hub...</span>
                </div>
              ) : circleFeedTab === 'ANNOUNCEMENTS' ? (
                <div className="space-y-3">
                  {(activeCircle.ownerId === userId || activeCircle.moderatorIds?.includes(userId)) && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!annTitle.trim() || !annBody.trim()) return;
                        const created = await createCircleAnnouncement({
                          circleId: activeCircle.id,
                          authorId: userId,
                          authorName: userProfile.name || 'Moderator',
                          title: annTitle,
                          body: annBody,
                          pinned: true,
                        });
                        setAnnouncements((prev) => [created, ...prev]);
                        setAnnTitle('');
                        setAnnBody('');
                        toast.success('Announcement published.');
                      }}
                      className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3 space-y-2"
                    >
                      <p className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                        <Megaphone size={14} aria-hidden="true" /> Post Moderator Announcement
                      </p>
                      <input
                        type="text"
                        value={annTitle}
                        onChange={(e) => setAnnTitle(e.target.value)}
                        placeholder="Announcement title"
                        className="w-full min-h-[38px] px-3 rounded-xl border border-amber-200 bg-white text-xs"
                      />
                      <textarea
                        rows={2}
                        value={annBody}
                        onChange={(e) => setAnnBody(e.target.value)}
                        placeholder="Share important circle news or guidelines..."
                        className="w-full p-2.5 rounded-xl border border-amber-200 bg-white text-xs"
                      />
                      <button
                        type="submit"
                        disabled={!annTitle.trim() || !annBody.trim()}
                        className="min-h-[36px] px-4 rounded-xl bg-amber-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Publish Notice
                      </button>
                    </form>
                  )}

                  {announcements.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-8">No announcements in {activeCircle.name} yet.</p>
                  ) : (
                    announcements.map((ann) => (
                      <div key={ann.id} className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-extrabold text-slate-900">{ann.title}</h4>
                          <span className="text-[10px] text-slate-500">{new Date(ann.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">{ann.body}</p>
                        <p className="text-[10px] font-semibold text-slate-500">By {ann.authorName}</p>
                      </div>
                    ))
                  )}
                </div>
              ) : circleFeedTab === 'EVENTS' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-700">Upcoming Events in {activeCircle.name}</p>
                    {onOpenEvents && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCircle(null);
                          onOpenEvents();
                        }}
                        className="min-h-[36px] px-3 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Open Events Hub
                      </button>
                    )}
                  </div>
                  {circleEvents.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-8">No upcoming circle events scheduled yet.</p>
                  ) : (
                    circleEvents.map((ev) => (
                      <div key={ev.id} className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5">
                        <h4 className="text-xs font-extrabold text-slate-900">{ev.title}</h4>
                        <p className="text-[11px] text-slate-600">{ev.description}</p>
                        <p className="text-[11px] font-semibold text-slate-700">
                          {ev.city}, {ev.country} · {new Date(ev.startsAt).toLocaleString()} · {ev.attendeeCount} going
                        </p>
                      </div>
                    ))
                  )}
                </div>
              ) : circleFeedTab === 'PHOTOS' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-700">Community Photo Gallery</p>
                    {!isGuestUser && joinedCircleIds.includes(activeCircle.id) && (
                      <label className="min-h-[38px] px-3 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        {uploadingCirclePhoto ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={14} />}
                        <span>{uploadingCirclePhoto ? 'Uploading...' : 'Add Photo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={uploadingCirclePhoto}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setUploadingCirclePhoto(true);
                            try {
                              const processed = await processPhotoUploadWithThumbnail(file);
                              const uploaded = await uploadSocialMediaToStorage(
                                processed.mainBlob,
                                userId,
                                'circles',
                                file.name
                              );
                              const added = await addCirclePhoto({
                                circleId: activeCircle.id,
                                authorId: userId,
                                authorName: userProfile.name || 'Member',
                                url: uploaded.downloadUrl,
                                storagePath: uploaded.storagePath,
                              });
                              setCirclePhotos((prev) => [added, ...prev]);
                              toast.success('Photo added to circle gallery.');
                            } catch (err: any) {
                              toast.error(err?.message || 'Could not upload community photo.');
                            } finally {
                              setUploadingCirclePhoto(false);
                            }
                          }}
                        />
                      </label>
                    )}
                  </div>
                  {circlePhotos.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-8">No community photos shared yet.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {circlePhotos.map((cp) => {
                        const canDeletePhoto =
                          cp.authorId === userId ||
                          activeCircle.ownerId === userId ||
                          activeCircle.moderatorIds?.includes(userId);
                        return (
                          <div key={cp.id} className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                            <img src={cp.url} alt={cp.caption || `Shared by ${cp.authorName}`} loading="lazy" className="w-full h-full object-cover" />
                            {canDeletePhoto && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteCirclePhoto(activeCircle.id, cp);
                                  setCirclePhotos((prev) => prev.filter((item) => item.id !== cp.id));
                                  toast.info('Photo removed.');
                                }}
                                aria-label="Delete community photo"
                                className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-black/65 text-white hover:bg-rose-600 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : circleFeedTab === 'GUIDELINES' ? (
                <div className="space-y-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      <ShieldAlert size={14} className="text-rose-600" aria-hidden="true" />
                      Community Guidelines
                    </h4>
                    <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-4">
                      <li>Verified 18+ adults only. Treat all members with respect and consent.</li>
                      <li>No solicitation, commercial promotion, hate speech, or harassment.</li>
                      <li>Never share private phone numbers, home addresses, or other members&apos; photos.</li>
                    </ul>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (isGuestUser) {
                        toast.info('Sign in to report a community issue.');
                        return;
                      }
                      await submitSocialReport({
                        reporterId: userId,
                        reporterName: userProfile.name || 'Member',
                        targetType: 'COMMUNITY',
                        targetId: activeCircle.id,
                        targetOwnerId: activeCircle.ownerId,
                        targetExcerpt: activeCircle.name,
                        reason: circleReportReason,
                        details: circleReportDetails,
                      });
                      setCircleReportDetails('');
                      toast.success('Community report submitted to moderators.');
                    }}
                    className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5"
                  >
                    <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      <Flag size={14} className="text-rose-600" aria-hidden="true" />
                      Report Community Issue
                    </h4>
                    <select
                      value={circleReportReason}
                      onChange={(e) => setCircleReportReason(e.target.value as ReportReason)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    >
                      <option value="SPAM">Spam or Solicitation</option>
                      <option value="HARASSMENT">Harassment or Bullying</option>
                      <option value="INAPPROPRIATE">Inappropriate Content</option>
                      <option value="SCAM">Scam / Suspicious Behavior</option>
                      <option value="SAFETY">Safety Concern</option>
                    </select>
                    <textarea
                      rows={2}
                      value={circleReportDetails}
                      onChange={(e) => setCircleReportDetails(e.target.value)}
                      placeholder="Describe the issue for Pendo safety moderators..."
                      className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Submit Report
                    </button>
                  </form>
                </div>
              ) : circleFeedTab === 'POSTS' ? (
                <>
                  <form onSubmit={handleCreatePost} className="space-y-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                    <textarea
                      value={newPostText}
                      onChange={(e) => setNewPostText(e.target.value)}
                      rows={2}
                      maxLength={1500}
                      placeholder={
                        isGuestUser
                          ? 'Sign in with Google or Email to post in this circle...'
                          : `Share something respectful with ${activeCircle.name}...`
                      }
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs outline-none focus:border-rose-500"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={!newPostText.trim() || isPosting}
                        className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {isPosting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                        <span>Post</span>
                      </button>
                    </div>
                  </form>

                  {posts.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-500">
                      No posts yet. Start the conversation in {activeCircle.name}!
                    </div>
                  ) : (
                    posts.map((post) => {
                      const canDelete =
                        post.authorId === userId ||
                        activeCircle.ownerId === userId ||
                        activeCircle.moderatorIds?.includes(userId);
                      const postComments = commentsByPost[post.id] || [];
                      return (
                        <div key={post.id} className="border border-slate-200 rounded-2xl p-3.5 space-y-2.5 bg-white">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <SafeAvatar
                                src={post.authorPhoto}
                                name={post.authorName}
                                className="w-8 h-8 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-slate-900 truncate flex items-center gap-1">
                                  <span>{post.authorName}</span>
                                  {post.authorVerified && <ShieldCheck size={12} className="text-emerald-600" />}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {new Date(post.createdAt).toLocaleString()}
                                </p>
                              </div>
                            </div>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeletePost(post)}
                                aria-label="Delete post"
                                className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>

                          <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {post.content}
                          </p>

                          <div className="flex items-center gap-3 pt-1 text-xs text-slate-600">
                            <button
                              type="button"
                              onClick={() => handleToggleLikePost(post)}
                              className="inline-flex items-center gap-1 hover:text-rose-600 font-semibold cursor-pointer"
                            >
                              <Heart size={14} />
                              <span>{post.likesCount}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenComments(post.id)}
                              className="inline-flex items-center gap-1 hover:text-slate-900 font-semibold cursor-pointer"
                            >
                              <MessageCircle size={14} />
                              <span>{post.commentsCount} Comments</span>
                            </button>
                          </div>

                          {activeCommentsPostId === post.id && (
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                              {postComments.map((c) => (
                                <div key={c.id} className="bg-slate-50 rounded-xl p-2 text-[11px]">
                                  <span className="font-bold text-slate-900">{c.authorName}: </span>
                                  <span className="text-slate-700">{c.content}</span>
                                </div>
                              ))}
                              {!isGuestUser && (
                                <div className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={commentText}
                                    onChange={(e) => setCommentText(e.target.value)}
                                    placeholder="Write a reply..."
                                    className="flex-1 bg-slate-100 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAddComment(post.id)}
                                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                                  >
                                    Reply
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  {/* Pending Join Requests for Owner / Moderators */}
                  {(activeCircle.ownerId === userId || activeCircle.moderatorIds?.includes(userId)) &&
                    joinRequests.length > 0 && (
                      <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3 space-y-2">
                        <p className="text-xs font-extrabold text-indigo-950">
                          Pending Join Requests ({joinRequests.length})
                        </p>
                        {joinRequests.map((req) => (
                          <div key={req.id} className="flex items-center justify-between gap-2 bg-white p-2 rounded-xl border border-indigo-100">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">{req.userName}</p>
                              {req.note && <p className="text-[11px] text-slate-600 truncate">{req.note}</p>}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  await reviewCircleJoinRequest({ request: req, reviewerId: userId, approve: true });
                                  setJoinRequests((prev) => prev.filter((r) => r.id !== req.id));
                                  setMembers((prev) => [
                                    ...prev,
                                    {
                                      circleId: req.circleId,
                                      userId: req.userId,
                                      userName: req.userName,
                                      userPhoto: req.userPhoto,
                                      role: 'MEMBER',
                                      joinedAt: Date.now(),
                                    },
                                  ]);
                                  toast.success(`Approved ${req.userName}.`);
                                }}
                                className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await reviewCircleJoinRequest({ request: req, reviewerId: userId, approve: false });
                                  setJoinRequests((prev) => prev.filter((r) => r.id !== req.id));
                                  toast.info('Request declined.');
                                }}
                                className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                  {/* Request to Join (optional approval workflow for non-members) */}
                  {!isGuestUser && !joinedCircleIds.includes(activeCircle.id) && (
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                      <p className="text-xs font-bold text-slate-800">Send an optional introduction note to circle hosts</p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={joinRequestNote}
                          onChange={(e) => setJoinRequestNote(e.target.value)}
                          placeholder="Why I'd love to join..."
                          className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                        />
                        <button
                          type="button"
                          disabled={joinRequestSent}
                          onClick={async () => {
                            await requestToJoinCircle({
                              circle: activeCircle,
                              userId,
                              userName: userProfile.name || 'Member',
                              userPhoto: userProfile.photoUrl || '',
                              note: joinRequestNote,
                            });
                            setJoinRequestSent(true);
                            setJoinRequestNote('');
                            toast.success('Join request sent to circle hosts!');
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-slate-900 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          {joinRequestSent ? 'Requested' : 'Request Join'}
                        </button>
                      </div>
                    </div>
                  )}

                  {members.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-6">
                      No members recorded yet. Join to become the first active member!
                    </p>
                  ) : (
                    members.map((m) => {
                      const canModerate =
                        (activeCircle.ownerId === userId || activeCircle.moderatorIds?.includes(userId)) &&
                        m.userId !== userId;
                      const isOwner = activeCircle.ownerId === userId;
                      return (
                        <div
                          key={m.userId}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <SafeAvatar src={m.userPhoto} name={m.userName} className="w-9 h-9 rounded-full object-cover" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">{m.userName}</p>
                              <p className="text-[10px] text-slate-500">{m.role}</p>
                            </div>
                          </div>
                          {canModerate && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isOwner && m.role !== 'OWNER' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextRole = m.role === 'MODERATOR' ? 'MEMBER' : 'MODERATOR';
                                    await updateCircleMemberRole({
                                      circleId: activeCircle.id,
                                      targetUserId: m.userId,
                                      role: nextRole,
                                    });
                                    setMembers((prev) =>
                                      prev.map((item) =>
                                        item.userId === m.userId ? { ...item, role: nextRole } : item
                                      )
                                    );
                                    toast.info(`${m.userName} is now ${nextRole}.`);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <UserCheck size={12} /> {m.role === 'MODERATOR' ? 'Demote' : 'Make Mod'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(m)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <UserMinus size={12} /> Remove
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {!isGuestUser && (
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
                <span className="text-[11px] text-slate-500">
                  {joinedCircleIds.includes(activeCircle.id) ? 'You are a member' : 'Not joined yet'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleToggleCircleMembership(activeCircle, joinedCircleIds.includes(activeCircle.id))
                  }
                  className="text-xs font-bold text-rose-600 flex items-center gap-1 cursor-pointer"
                >
                  <LogOut size={13} />
                  <span>{joinedCircleIds.includes(activeCircle.id) ? 'Leave Circle' : 'Join Circle'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
