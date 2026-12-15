import React from 'react';
import {
  Bell,
  Compass,
  Flame,
  Gift,
  Heart,
  LifeBuoy,
  Lock,
  Mail,
  MessageCircle,
  PauseCircle,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Zap,
  ArrowRight,
  CheckCircle2,
  Clock,
  Bot,
  Calendar,
  Newspaper,
  Search,
  Network,
} from 'lucide-react';
import {
  AppNotification,
  AppView,
  BoostTransaction,
  ChatSession,
  CircleCommunity,
  MatchProfile,
  MatchRecord,
  UserProfile,
  ZawadiTransaction,
} from '../types';
import { SafeAvatar } from './ui/SafeAvatar';
import { calculateProfileCompletion, calculateTrustScore } from '../src/lib/trustScore';
import { LanguageSelector, useLanguage } from '../src/contexts/LanguageContext';
import { formatLocaleNumber } from '../src/lib/i18n';

interface DashboardProps {
  userProfile: UserProfile;
  isGuestUser: boolean;
  userEmail?: string;
  emailVerified?: boolean;
  isAdmin: boolean;
  suggestedProfiles: MatchProfile[];
  mutualMatches: MatchRecord[];
  likedIds: string[];
  chats: ChatSession[];
  notifications: AppNotification[];
  circles: CircleCommunity[];
  joinedCircleIds: string[];
  boostHistory: BoostTransaction[];
  zawadiHistory: ZawadiTransaction[];
  onNavigate: (view: AppView) => void;
  onSelectChat: (chatId: string) => void;
  onOpenVerification: () => void;
  onOpenSafetyCheckin: () => void;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenSupport: () => void;
  onActivateFreeBoost: () => void;
  onReactivateAccount: () => void;
  onResendVerificationEmail?: () => Promise<void> | void;
  onRefreshVerificationEmail?: () => Promise<void> | void;
  onOpenAuth?: () => void;
  onOpenPendoAi?: () => void;
  onOpenConnections?: () => void;
  followersCount?: number;
  followingCount?: number;
  connectionsCount?: number;
  wsConnected?: boolean;
}

export const Dashboard: React.FC<DashboardProps> = ({
  userProfile,
  isGuestUser,
  userEmail,
  emailVerified,
  isAdmin,
  suggestedProfiles,
  mutualMatches,
  likedIds,
  chats,
  notifications,
  circles,
  joinedCircleIds,
  boostHistory,
  zawadiHistory,
  onNavigate,
  onSelectChat,
  onOpenVerification,
  onOpenSafetyCheckin,
  onOpenNotifications,
  onOpenSettings,
  onOpenSupport,
  onActivateFreeBoost,
  onReactivateAccount,
  onResendVerificationEmail,
  onRefreshVerificationEmail,
  onOpenAuth,
  onOpenPendoAi,
  onOpenConnections,
  followersCount = 0,
  followingCount = 0,
  connectionsCount = 0,
  wsConnected = false,
}) => {
  const { language, t } = useLanguage();
  const completion = calculateProfileCompletion(userProfile);
  const trust = calculateTrustScore(userProfile);
  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const unreadMessages = chats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
  const isBoostActive = Boolean(userProfile.boostExpiresAt && userProfile.boostExpiresAt > Date.now());
  const verificationStatus = userProfile.isVerified
    ? 'APPROVED'
    : userProfile.verificationStatus || 'UNVERIFIED';

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-slate-900 pb-24">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
            <Flame size={18} fill="currentColor" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-base font-black text-slate-900 truncate">
              {t.dashboardWelcome}, {userProfile.name || 'Friend'}
            </h1>
            <p className="text-[11px] text-slate-500 truncate">
              {isGuestUser
                ? 'Guest Preview'
                : `${userProfile.location || 'Global'}${userProfile.country ? `, ${userProfile.country}` : ''} · 100% Free Member`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <LanguageSelector compact className="hidden sm:inline-flex" />
          {!isGuestUser && (
            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold"
              title="Real-time Firestore & activity synchronization active"
            >
              <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-emerald-700'}`} />
              <span>{wsConnected ? 'Live Sync' : 'Synced'}</span>
            </span>
          )}

          {onOpenPendoAi && (
            <button
              type="button"
              onClick={onOpenPendoAi}
              className="min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Bot size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Pendo AI</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open Notifications"
            className="relative min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <Bell size={18} aria-hidden="true" />
            {unreadNotifs > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadNotifs > 9 ? '9+' : unreadNotifs}
              </span>
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate(AppView.ADMIN)}
              className="min-h-[44px] px-3 rounded-xl bg-slate-950 text-emerald-300 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Lock size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Account Settings"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <Settings size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto p-4 space-y-5">
        {/* Guest Upgrade Prompt */}
        {isGuestUser && onOpenAuth && (
          <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-amber-300">Guest Preview Mode</p>
              <p className="text-xs text-slate-200 mt-0.5">
                Create a free 18+ verified account to unlock persistent matches, real-time messages, and Ngao verification.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
            >
              Sign In / Join Free
            </button>
          </div>
        )}

        {/* Email Verification Banner (real accounts) */}
        {!isGuestUser && userEmail && emailVerified === false && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Mail size={18} className="text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-xs font-extrabold text-amber-950">Verify your email ({userEmail})</p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Click the verification link in your inbox to secure your account and unlock full verification eligibility.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onResendVerificationEmail && (
                <button
                  type="button"
                  onClick={() => onResendVerificationEmail()}
                  className="min-h-[40px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  Resend Link
                </button>
              )}
              {onRefreshVerificationEmail && (
                <button
                  type="button"
                  onClick={() => onRefreshVerificationEmail()}
                  className="min-h-[40px] px-3 rounded-xl border border-amber-300 bg-white text-amber-900 text-xs font-bold cursor-pointer"
                >
                  I&apos;ve Verified
                </button>
              )}
            </div>
          </div>
        )}

        {/* Deactivated Reactivation Banner */}
        {userProfile.accountStatus === 'DEACTIVATED' && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <PauseCircle size={18} className="text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-xs font-extrabold text-rose-950">Your profile is paused</p>
                <p className="text-xs text-rose-800 mt-0.5">
                  You are currently hidden from Discovery. Reactivate anytime to appear in matches again.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onReactivateAccount}
              className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              Reactivate Profile
            </button>
          </div>
        )}

        {/* Hero Identity & Completion Card */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 bg-white rounded-3xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-2xs">
            <div className="flex items-start gap-4">
              <SafeAvatar
                src={userProfile.photoUrl}
                name={userProfile.name || 'You'}
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black text-slate-900 truncate">
                    {userProfile.name || 'Complete Your Profile'}{userProfile.age >= 18 ? `, ${userProfile.age}` : ''}
                  </h2>
                  {verificationStatus === 'APPROVED' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                      <ShieldCheck size={12} aria-hidden="true" /> Ngao Verified
                    </span>
                  )}
                  {verificationStatus === 'PENDING' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">
                      <Clock size={12} aria-hidden="true" /> Verification Pending
                    </span>
                  )}
                  {verificationStatus === 'REJECTED' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[11px] font-bold">
                      <ShieldAlert size={12} aria-hidden="true" /> Verification Rejected
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                  {userProfile.bio || 'Add a friendly Kenyan bio, photos, and interests to raise your profile visibility.'}
                </p>
              </div>
            </div>

            {/* Profile Completion Bar */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">{t.dashboardProfileStrength}</span>
                <span className="font-mono font-extrabold text-rose-600 tabular-nums">{completion.percent}%</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-600 rounded-full transition-all duration-300"
                  style={{ width: `${completion.percent}%` }}
                />
              </div>
              {completion.missing.length > 0 && (
                <p className="text-[11px] text-slate-500">
                  {t.dashboardQuickActions}: {completion.missing.slice(0, 3).join(' · ')}
                </p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate(AppView.PROFILE_SETUP)}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  {completion.percent < 100 ? 'Complete Profile' : 'Edit Profile'}
                </button>
                <button
                  type="button"
                  onClick={onOpenVerification}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>
                    {verificationStatus === 'APPROVED'
                      ? `Ngao Trust ${trust.total}%`
                      : verificationStatus === 'PENDING'
                      ? 'Check Verification Status'
                      : 'Verify with Ngao Shield'}
                  </span>
                </button>
                {verificationStatus === 'REJECTED' && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="min-h-[42px] px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold cursor-pointer"
                  >
                    Appeal Decision
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Safety & Quick Activity Summary */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-2xs">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 mb-3">Your Pendo Activity</h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-100">
                  <p className="text-[11px] font-bold text-rose-700">Matches</p>
                  <p className="text-xl font-black text-slate-900 font-mono tabular-nums mt-0.5">
                    {formatLocaleNumber(mutualMatches.length, language)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-100">
                  <p className="text-[11px] font-bold text-indigo-700">Unread Chats</p>
                  <p className="text-xl font-black text-slate-900 font-mono tabular-nums mt-0.5">
                    {formatLocaleNumber(unreadMessages, language)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100">
                  <p className="text-[11px] font-bold text-emerald-700">Interests Sent</p>
                  <p className="text-xl font-black text-slate-900 font-mono tabular-nums mt-0.5">
                    {formatLocaleNumber(likedIds.length, language)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-100">
                  <p className="text-[11px] font-bold text-amber-800">Circles Joined</p>
                  <p className="text-xl font-black text-slate-900 font-mono tabular-nums mt-0.5">
                    {formatLocaleNumber(joinedCircleIds.length, language)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onOpenSafetyCheckin}
                className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck size={15} aria-hidden="true" />
                <span>Date Safety Check-In</span>
              </button>
              <button
                type="button"
                onClick={onOpenSupport}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LifeBuoy size={15} aria-hidden="true" />
                <span>Help &amp; Safety Support</span>
              </button>
            </div>
          </div>
        </section>

        {/* Social Ecosystem Quick Access */}
        <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Pendo Social Ecosystem</h2>
              <p className="text-[11px] text-slate-500">
                {formatLocaleNumber(followersCount, language)} followers · {formatLocaleNumber(followingCount, language)} following · {formatLocaleNumber(connectionsCount, language)} connections
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate(AppView.FEED)}
              className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Newspaper size={15} aria-hidden="true" />
              <span>{t.navFeed}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(AppView.EVENTS)}
              className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Calendar size={15} aria-hidden="true" />
              <span>{t.navEvents}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(AppView.SEARCH)}
              className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Search size={15} aria-hidden="true" />
              <span>{t.navSearch}</span>
            </button>
            {onOpenConnections && (
              <button
                type="button"
                onClick={onOpenConnections}
                className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Network size={15} aria-hidden="true" />
                <span>Network</span>
              </button>
            )}
          </div>
        </section>

        {/* Suggested Connections */}
        <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Compass size={18} className="text-rose-600" aria-hidden="true" />
                <span>{t.dashboardSuggestedConnections}</span>
              </h2>
              <p className="text-xs text-slate-500">Real eligible adult profiles matching your global settings</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(AppView.DISCOVERY)}
              className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <span>Open Discover</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          {suggestedProfiles.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100 text-center space-y-2">
              <p className="text-xs font-bold text-slate-700">No suggested members match your current filters yet.</p>
              <p className="text-[11px] text-slate-500">
                Widen your city or preferences in Discover as more adults join Pendo.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {suggestedProfiles.slice(0, 4).map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => onNavigate(AppView.DISCOVERY)}
                  className="text-left rounded-2xl border border-slate-200 overflow-hidden hover:border-rose-300 transition bg-white cursor-pointer flex flex-col"
                >
                  <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden">
                    <SafeAvatar
                      src={profile.photoUrl}
                      name={profile.name}
                      className="w-full h-full object-cover"
                    />
                    {profile.isVerified && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[10px] font-bold flex items-center gap-1">
                        <UserCheck size={10} aria-hidden="true" /> Verified
                      </span>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-extrabold text-slate-900 truncate">
                      {profile.name}, {profile.age}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {profile.location}{profile.vibeCircle ? ` · ${profile.vibeCircle}` : ''}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Two Column Grid: Messages + Notifications & Community */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Recent Conversations */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <MessageCircle size={18} className="text-rose-600" aria-hidden="true" />
                <span>Messages &amp; Matches</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate(AppView.CHAT_LIST)}
                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>

            {chats.length === 0 ? (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 text-center space-y-2">
                <Heart size={20} className="mx-auto text-slate-400" aria-hidden="true" />
                <p className="text-xs font-bold text-slate-700">No conversations yet</p>
                <p className="text-[11px] text-slate-500">
                  When interest is mutual on Discover, your conversation thread opens automatically here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {chats.slice(0, 4).map((chat) => (
                  <button
                    key={chat.matchId}
                    type="button"
                    onClick={() => onSelectChat(chat.matchId)}
                    className="w-full p-3 rounded-2xl border border-slate-100 hover:bg-slate-50 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <SafeAvatar
                      src={chat.matchPhoto}
                      name={chat.matchName}
                      className="w-11 h-11 rounded-full object-cover shrink-0 border border-slate-200"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">{chat.matchName}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {chat.lastMessage || 'Open chat'}
                      </p>
                    </div>
                    {chat.unreadCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                        {chat.unreadCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Alerts & Community Updates */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Sparkles size={18} className="text-amber-500" aria-hidden="true" />
                <span>Notifications &amp; Communities</span>
              </h2>
              <button
                type="button"
                onClick={onOpenNotifications}
                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                All Alerts ({unreadNotifs})
              </button>
            </div>

            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                No new alerts yet. Likes, mutual matches, Zawadi gifts, and verification reviews appear here.
              </p>
            ) : (
              <div className="space-y-2">
                {notifications.slice(0, 3).map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={onOpenNotifications}
                    className={`w-full p-3 rounded-2xl border text-left cursor-pointer transition ${
                      notif.read ? 'border-slate-100 bg-white' : 'border-rose-200 bg-rose-50/40'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900 truncate">{notif.title}</p>
                    <p className="text-[11px] text-slate-600 truncate mt-0.5">{notif.body}</p>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Users size={14} className="text-rose-600" aria-hidden="true" />
                  <span>Community Circles ({circles.length})</span>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate(AppView.VIBES)}
                  className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Explore Circles
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(circles.length > 0 ? circles.slice(0, 4) : []).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onNavigate(AppView.VIBES)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    {c.name} ({c.memberCount})
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Free Boost & Virtual Zawadi Ledger Summary */}
        <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Gift size={18} className="text-purple-600" aria-hidden="true" />
                <span>Free Boosts &amp; Virtual Zawadi History</span>
              </h2>
              <p className="text-xs text-slate-500">
                100% Free Community Perks · KES 0 transactions with transparent ledger records
              </p>
            </div>
            <button
              type="button"
              onClick={onActivateFreeBoost}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                isBoostActive
                  ? 'bg-purple-700 text-white'
                  : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200'
              }`}
            >
              <Zap size={14} aria-hidden="true" />
              <span>{isBoostActive ? 'Boost Active (30m Free)' : 'Activate Free Boost'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
              <p className="font-extrabold text-slate-800">Recent Free Boosts ({boostHistory.length})</p>
              {boostHistory.length === 0 ? (
                <p className="text-slate-500 text-[11px]">No boosts activated yet.</p>
              ) : (
                boostHistory.slice(0, 3).map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-[11px] text-slate-700">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <CheckCircle2 size={12} className="text-emerald-600" aria-hidden="true" />
                      {b.planName}
                    </span>
                    <span className="font-mono text-slate-500">KES 0</span>
                  </div>
                ))
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
              <p className="font-extrabold text-slate-800">Recent Virtual Zawadi ({zawadiHistory.length})</p>
              {zawadiHistory.length === 0 ? (
                <p className="text-slate-500 text-[11px]">No Zawadi gifts sent yet. Open a match chat to send one free!</p>
              ) : (
                zawadiHistory.slice(0, 3).map((z) => (
                  <div key={z.id} className="flex items-center justify-between text-[11px] text-slate-700">
                    <span className="truncate font-semibold">
                      {z.giftName} → {z.recipientName}
                    </span>
                    <span className="font-mono text-emerald-700 shrink-0">KES 0 Free</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
