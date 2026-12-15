import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  EyeOff,
  Flag,
  Loader2,
  MapPin,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CircleCommunity,
  ConnectionRequestRecord,
  FollowRelation,
  MatchProfile,
  PendoStory,
  ReportReason,
  SocialEvent,
  SocialPost,
  UserProfile,
} from '../types';
import { SafeAvatar } from './ui/SafeAvatar';
import { PhotoAlbumsGallery } from './PhotoAlbumsGallery';
import {
  fetchFollowersAndFollowing,
  fetchPostsByAuthor,
  fetchUserPublicProfileById,
  followUser,
  muteUser,
  removeConnection,
  respondConnectionRequest,
  sendConnectionRequest,
  submitSocialReport,
  unfollowUser,
  unmuteUser,
} from '../services/socialService';
import { blockUserInFirestore } from '../services/firebase';
import { formatLocaleDate } from '../src/lib/i18n';
import { useLanguage } from '../src/contexts/LanguageContext';

interface PublicProfileViewProps {
  targetUid: string;
  currentUser: UserProfile;
  currentUid: string;
  knownMatchProfiles: MatchProfile[];
  circles: CircleCommunity[];
  activeStories: PendoStory[];
  followingIds: string[];
  connections: ConnectionRequestRecord[];
  mutedUserIds: string[];
  blockedUserIds: string[];
  localFeedPosts: SocialPost[];
  localEvents: SocialEvent[];
  onBack: () => void;
  onSocialGraphUpdated: () => void;
  onMuteToggleLocal: (uid: string, muted: boolean) => void;
  onBlockLocal: (uid: string) => void;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const PublicProfileView: React.FC<PublicProfileViewProps> = ({
  targetUid,
  currentUser,
  currentUid,
  knownMatchProfiles,
  circles,
  activeStories,
  followingIds,
  connections,
  mutedUserIds,
  blockedUserIds,
  localFeedPosts,
  localEvents,
  onBack,
  onSocialGraphUpdated,
  onMuteToggleLocal,
  onBlockLocal,
  onNotify,
}) => {
  const { language } = useLanguage();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'POSTS' | 'ALBUMS' | 'COMMUNITIES' | 'EVENTS'>('POSTS');
  const [authorPosts, setAuthorPosts] = useState<SocialPost[]>([]);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('HARASSMENT');
  const [reportDetails, setReportDetails] = useState('');

  const isSelf = targetUid === currentUid;
  const isFollowing = followingIds.includes(targetUid);
  const isMuted = mutedUserIds.includes(targetUid);
  const isBlocked = blockedUserIds.includes(targetUid);
  const connectionRecord = connections.find(
    (c) => c.participants.includes(targetUid) && c.participants.includes(currentUid)
  );
  const isConnected = connectionRecord?.status === 'ACCEPTED';

  useEffect(() => {
    let active = true;
    setLoading(true);
    const load = async () => {
      try {
        const remote = await fetchUserPublicProfileById(targetUid);
        if (!active) return;

        if (remote) {
          setProfile(remote);
        } else if (targetUid === currentUid) {
          setProfile(currentUser);
        } else {
          const fallback = knownMatchProfiles.find((m) => m.id === targetUid);
          if (fallback) {
            setProfile({
              uid: fallback.id,
              name: fallback.name,
              age: fallback.age,
              country: fallback.country || 'Kenya',
              location: fallback.location,
              bio: fallback.bio,
              interests: fallback.interests,
              languages: fallback.languages,
              gender: fallback.gender || '',
              lookingFor: fallback.lookingFor || '',
              photoUrl: fallback.photoUrl,
              isVerified: fallback.isVerified,
              vibeCircle: fallback.vibeCircle,
            });
          } else {
            setProfile(null);
          }
        }

        const [posts, graph] = await Promise.all([
          fetchPostsByAuthor(targetUid, currentUid, isConnected),
          fetchFollowersAndFollowing(targetUid),
        ]);
        if (!active) return;

        const mergedLocal = localFeedPosts.filter(
          (p) => p.authorId === targetUid && !posts.some((rp) => rp.id === p.id)
        );
        setAuthorPosts([...mergedLocal, ...posts]);
        setFollowerCount(graph.followers.length);
        setFollowingCount(graph.following.length);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [targetUid, currentUid, isConnected]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto p-10 text-center">
        <Loader2 size={24} className="animate-spin text-rose-600 mx-auto mb-2" />
        <p className="text-xs text-slate-500">Loading profile...</p>
      </div>
    );
  }

  if (!profile || isBlocked || profile.suspended || profile.accountStatus === 'DEACTIVATED') {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10 text-center space-y-3">
        <p className="text-base font-extrabold text-slate-900">Profile unavailable</p>
        <p className="text-xs text-slate-500">
          This account is deactivated, blocked, or no longer publicly visible.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          Go Back
        </button>
      </div>
    );
  }

  const authorStories = activeStories.filter((s) => s.authorId === targetUid);
  const memberCommunities = circles.filter((c) => c.name === profile.vibeCircle || c.ownerId === targetUid);
  const hostedEvents = localEvents.filter((e) => e.hostId === targetUid && !e.removed);

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
      >
        <ArrowLeft size={15} />
        <span>Back</span>
      </button>

      {/* Profile Header Card — STRICTLY NO PRIVATE PII */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-rose-200 shrink-0">
              <SafeAvatar src={profile.photoUrl} name={profile.name} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-slate-900">
                  {profile.name}
                  {profile.age ? `, ${profile.age}` : ''}
                </h1>
                {profile.isVerified && (
                  <ShieldCheck size={18} className="text-emerald-600" aria-label="Ngao Verified 18+" />
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin size={13} />
                  {profile.location}
                  {profile.country ? `, ${profile.country}` : ''}
                </span>
                {profile.vibeCircle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{profile.vibeCircle}</span>
                  </>
                )}
                {authorStories.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-bold text-rose-600">
                      {authorStories.length} active {authorStories.length === 1 ? 'story' : 'stories'}
                    </span>
                  </>
                )}
              </p>
              <div className="text-xs text-slate-700 font-semibold mt-2 flex items-center gap-3 tabular-nums">
                <span>{Math.max(followerCount, profile.followersCount || 0)} followers</span>
                <span aria-hidden="true">·</span>
                <span>{Math.max(followingCount, profile.followingCount || 0)} following</span>
                <span aria-hidden="true">·</span>
                <span>{authorPosts.length} posts</span>
              </div>
            </div>
          </div>

          {!isSelf && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (isFollowing) {
                    await unfollowUser(currentUid, targetUid);
                    onNotify?.(`Unfollowed ${profile.name}.`, 'info');
                  } else {
                    await followUser({
                      currentUser,
                      followerId: currentUid,
                      targetUser: { id: targetUid, name: profile.name, photoUrl: profile.photoUrl },
                    });
                    onNotify?.(`Now following ${profile.name}.`, 'success');
                  }
                  onSocialGraphUpdated();
                }}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  isFollowing
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-900'
                    : 'bg-rose-600 hover:bg-rose-700 text-white'
                }`}
              >
                {isFollowing ? <UserCheck size={15} /> : <UserPlus size={15} />}
                <span>{isFollowing ? 'Following' : 'Follow'}</span>
              </button>

              {!connectionRecord || connectionRecord.status === 'REJECTED' ? (
                <button
                  type="button"
                  onClick={async () => {
                    await sendConnectionRequest({
                      currentUser,
                      requesterId: currentUid,
                      targetUser: { id: targetUid, name: profile.name, photoUrl: profile.photoUrl },
                    });
                    onSocialGraphUpdated();
                    onNotify?.(`Connection request sent to ${profile.name}.`, 'success');
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  Connect
                </button>
              ) : connectionRecord.status === 'PENDING' ? (
                connectionRecord.recipientId === currentUid ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await respondConnectionRequest({
                        connection: connectionRecord,
                        responderId: currentUid,
                        responderName: currentUser.name || 'Member',
                        accept: true,
                      });
                      onSocialGraphUpdated();
                      onNotify?.(`Connected with ${profile.name}.`, 'success');
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Check size={14} /> Accept Request
                  </button>
                ) : (
                  <span className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-xs font-bold text-slate-600 inline-flex items-center">
                    Request Sent
                  </span>
                )
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await removeConnection(connectionRecord.id);
                    onSocialGraphUpdated();
                    onNotify?.(`Removed connection with ${profile.name}.`, 'info');
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
                >
                  Connected
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  if (isMuted) {
                    await unmuteUser(currentUid, targetUid);
                    onMuteToggleLocal(targetUid, false);
                    onNotify?.(`Unmuted ${profile.name}.`, 'info');
                  } else {
                    await muteUser(currentUid, { id: targetUid, name: profile.name });
                    onMuteToggleLocal(targetUid, true);
                    onNotify?.(`Muted ${profile.name}.`, 'info');
                  }
                }}
                aria-label={isMuted ? 'Unmute user' : 'Mute user'}
                className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                title={isMuted ? 'Unmute' : 'Mute posts'}
              >
                <EyeOff size={16} />
              </button>

              <button
                type="button"
                onClick={() => setReportOpen(true)}
                aria-label="Report user"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                title="Report user"
              >
                <Flag size={16} />
              </button>

              <button
                type="button"
                onClick={async () => {
                  await blockUserInFirestore(currentUid, targetUid, profile.name);
                  onBlockLocal(targetUid);
                  onNotify?.(`Blocked ${profile.name}.`, 'info');
                  onBack();
                }}
                aria-label="Block user"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 flex items-center justify-center text-rose-600 hover:bg-rose-50 cursor-pointer"
                title="Block user"
              >
                <Ban size={16} />
              </button>
            </div>
          )}
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">{profile.bio}</p>

        {(profile.interests?.length > 0 || profile.languages?.length > 0) && (
          <div className="text-xs text-slate-600 space-y-1">
            {profile.interests?.length > 0 && (
              <p>
                <span className="font-bold text-slate-900">Interests:</span> {profile.interests.join(' · ')}
              </p>
            )}
            {profile.languages?.length > 0 && (
              <p>
                <span className="font-bold text-slate-900">Languages:</span> {profile.languages.join(' · ')}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
        {(
          [
            { id: 'POSTS', label: `Posts (${authorPosts.length})` },
            { id: 'ALBUMS', label: 'Albums' },
            { id: 'COMMUNITIES', label: `Circles (${memberCommunities.length})` },
            { id: 'EVENTS', label: `Events (${hostedEvents.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[40px] rounded-lg text-xs font-bold transition cursor-pointer ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'POSTS' && (
        <div className="space-y-3">
          {authorPosts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No visible posts from {profile.name} yet.
            </div>
          ) : (
            authorPosts.map((p) => (
              <article key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <p className="text-[11px] text-slate-500">
                  {formatLocaleDate(p.createdAt, language)} · {p.visibility}
                </p>
                <p className="text-sm text-slate-800 whitespace-pre-wrap">{p.content}</p>
                {p.media && p.media.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    {p.media.map((m, idx) => (
                      <img
                        key={idx}
                        src={m.url}
                        alt={`Post media ${idx + 1}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="rounded-xl object-cover max-h-56 w-full border border-slate-200"
                      />
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {tab === 'ALBUMS' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <PhotoAlbumsGallery
            ownerId={targetUid}
            ownerName={profile.name}
            viewerId={currentUid}
            viewerName={currentUser.name || 'Pendo Member'}
            isOwner={isSelf}
            isConnected={isConnected}
            onNotify={onNotify}
          />
        </div>
      )}

      {tab === 'COMMUNITIES' && (
        <div className="space-y-2.5">
          {memberCommunities.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No public circles listed.
            </div>
          ) : (
            memberCommunities.map((c) => (
              <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-4">
                <h3 className="text-sm font-extrabold text-slate-900">{c.name}</h3>
                <p className="text-xs text-slate-600 mt-1">{c.tagline || c.description}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'EVENTS' && (
        <div className="space-y-2.5">
          {hostedEvents.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No upcoming hosted events.
            </div>
          ) : (
            hostedEvents.map((ev) => (
              <div key={ev.id} className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-bold text-rose-600">{formatLocaleDate(ev.startsAt, language)}</p>
                <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">{ev.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{ev.city}, {ev.country}</p>
              </div>
            ))
          )}
        </div>
      )}

      {reportOpen && (
        <div
          className="fixed inset-0 z-[180] bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-profile-title"
          onClick={() => setReportOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await submitSocialReport({
                reporterId: currentUid,
                reporterName: currentUser.name || 'Pendo Member',
                targetType: 'USER',
                targetId: targetUid,
                targetOwnerId: targetUid,
                targetExcerpt: profile.name,
                reason: reportReason,
                details: reportDetails.trim() || reportReason,
              });
              setReportOpen(false);
              setReportDetails('');
              onNotify?.('User report submitted to safety team.', 'success');
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <h2 id="report-profile-title" className="text-base font-extrabold text-slate-900">
              Report {profile.name}
            </h2>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as ReportReason)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-semibold"
            >
              <option value="HARASSMENT">Harassment or Abuse</option>
              <option value="FAKE_PROFILE">Fake Profile / Impersonation</option>
              <option value="UNDERAGE_SUSPECTED">Underage Suspected</option>
              <option value="SCAM_OR_SOLICITATION">Scam or Solicitation</option>
              <option value="OTHER">Other Concern</option>
            </select>
            <textarea
              rows={3}
              maxLength={600}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Provide context for human moderators..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
