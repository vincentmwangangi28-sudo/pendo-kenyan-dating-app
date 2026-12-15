import React, { useEffect, useState } from 'react';
import {
  X,
  Bell,
  BellRing,
  Heart,
  Gift,
  Calendar,
  CheckCheck,
  Sparkles,
  MessageCircle,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  Users,
  UserPlus,
  AtSign,
  Tag,
  Camera,
  MessageSquare,
  Loader2,
} from 'lucide-react';
import { AppNotification, AppView, NotificationPreferences, ReminderFrequency } from '../types';
import {
  getNotificationPreferences,
  saveNotificationPreferences,
  requestAndRegisterFcmToken,
} from '../services/pendoDataService';
import { useToast } from './ui/ToastProvider';
import { useLanguage } from '../src/contexts/LanguageContext';
import { formatLocaleDate } from '../src/lib/i18n';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  isGuestUser?: boolean;
  notifications: AppNotification[];
  pushPermission: NotificationPermission;
  wsConnected: boolean;
  onRequestPush: () => Promise<boolean>;
  onMarkAllRead: () => void;
  onSelectNotification: (item: AppNotification) => void;
}

type PreferenceToggleKey = keyof Pick<
  NotificationPreferences,
  'matches' | 'messages' | 'likes' | 'circles' | 'verification' | 'account' | 'social' | 'events' | 'stories'
>;

type NotificationCategoryFilter = 'ALL' | 'SOCIAL' | 'MATCHES' | 'COMMUNITIES';

const PREFERENCE_LABELS: Array<{ key: PreferenceToggleKey; label: string; desc: string }> = [
  { key: 'matches', label: 'Mutual Matches', desc: 'Instant alert when a like becomes mutual' },
  { key: 'messages', label: 'Direct Messages', desc: 'New messages in 1-on-1 & circle chats' },
  { key: 'likes', label: 'Incoming Interest', desc: 'When someone likes your profile' },
  { key: 'social', label: 'Social Feed & Connections', desc: 'Follows, connection requests, post likes, comments, mentions & tags' },
  { key: 'events', label: 'Events & Invites', desc: 'Upcoming event RSVPs & connection invitations' },
  { key: 'stories', label: 'Stories & Reactions', desc: 'Story replies & reactions' },
  { key: 'circles', label: 'Vibe Circles & Meetups', desc: 'Circle discussions, announcements & safe meetup updates' },
  { key: 'verification', label: 'Ngao Verification', desc: 'Admin verification approval or review updates' },
  { key: 'account', label: 'Account & Safety', desc: 'Security, suspension, or account status notices' },
];

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  userId,
  isGuestUser = false,
  notifications,
  pushPermission,
  wsConnected,
  onRequestPush,
  onMarkAllRead,
  onSelectNotification,
}) => {
  const toast = useToast();
  const { language, t } = useLanguage();
  const [showPrefs, setShowPrefs] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategoryFilter>('ALL');
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [fcmLoading, setFcmLoading] = useState(false);
  const [fcmStatusNote, setFcmStatusNote] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !showPrefs || isGuestUser || !userId) return;
    let mounted = true;
    setPrefsLoading(true);
    getNotificationPreferences(userId)
      .then((loaded) => {
        if (mounted) setPrefs(loaded);
      })
      .finally(() => {
        if (mounted) setPrefsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [isOpen, showPrefs, isGuestUser, userId]);

  if (!isOpen) return null;

  const handleTogglePref = async (key: PreferenceToggleKey) => {
    if (!prefs || !userId) return;
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    try {
      await saveNotificationPreferences(userId, { [key]: updated[key] });
      toast.success('Notification preference saved.');
    } catch {
      toast.error('Could not save preference.');
    }
  };

  const handleEnableFcm = async () => {
    if (!userId || isGuestUser) {
      await onRequestPush();
      return;
    }
    setFcmLoading(true);
    setFcmStatusNote(null);
    try {
      const browserGranted = await onRequestPush();
      const fcmResult = await requestAndRegisterFcmToken(userId);
      if (fcmResult.supported && fcmResult.token) {
        setFcmStatusNote('Firebase Cloud Messaging Web Push active.');
        setPrefs((p) => (p ? { ...p, fcmEnabled: true, fcmToken: fcmResult.token } : p));
        toast.success('Web Push registered!');
      } else if (browserGranted) {
        setFcmStatusNote(fcmResult.reason || 'Browser notifications enabled; using real-time Firestore feed.');
      } else {
        setFcmStatusNote(fcmResult.reason || 'Browser push notifications are not active.');
      }
    } finally {
      setFcmLoading(false);
    }
  };

  const getIcon = (type: AppNotification['type']) => {
    switch (type) {
      case 'MATCH':
      case 'POST_LIKE':
        return <Heart size={18} className="text-rose-600" />;
      case 'MESSAGE':
        return <MessageCircle size={18} className="text-blue-600" />;
      case 'POST_COMMENT':
        return <MessageSquare size={18} className="text-indigo-600" />;
      case 'LIKE':
      case 'CONNECTION_ACCEPTED':
        return <UserCheck size={18} className="text-pink-600" />;
      case 'FOLLOW':
      case 'CONNECTION_REQUEST':
        return <UserPlus size={18} className="text-rose-600" />;
      case 'MENTION':
        return <AtSign size={18} className="text-indigo-600" />;
      case 'TAG':
        return <Tag size={18} className="text-emerald-600" />;
      case 'STORY':
        return <Camera size={18} className="text-amber-600" />;
      case 'ZAWADI':
        return <Gift size={18} className="text-amber-600" />;
      case 'MEETUP':
      case 'EVENT':
        return <Calendar size={18} className="text-emerald-600" />;
      case 'CIRCLE':
      case 'COMMUNITY_UPDATE':
        return <Users size={18} className="text-purple-600" />;
      case 'VERIFICATION':
        return <ShieldCheck size={18} className="text-emerald-600" />;
      default:
        return <Sparkles size={18} className="text-indigo-600" />;
    }
  };

  const formatTime = (ts: number) => {
    const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return formatLocaleDate(ts, language, { month: 'short', day: 'numeric' });
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const filteredNotifications = notifications.filter((n) => {
    if (categoryFilter === 'ALL') return true;
    if (categoryFilter === 'SOCIAL') {
      return [
        'FOLLOW',
        'CONNECTION_REQUEST',
        'CONNECTION_ACCEPTED',
        'POST_LIKE',
        'POST_COMMENT',
        'MENTION',
        'TAG',
        'STORY',
      ].includes(n.type);
    }
    if (categoryFilter === 'MATCHES') {
      return ['MATCH', 'MESSAGE', 'LIKE', 'ZAWADI'].includes(n.type);
    }
    return ['CIRCLE', 'MEETUP', 'EVENT', 'COMMUNITY_UPDATE'].includes(n.type);
  });

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Real-Time Notifications"
    >
      <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[86vh]">
        {/* Mobile Drag Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-white">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Bell size={18} className="text-rose-600" />
              <span>Pendo Alerts</span>
              {unreadCount > 0 && (
                <span className="text-xs font-mono font-bold tabular-nums text-rose-600">
                  · {unreadCount} new
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {wsConnected ? 'Live stream connected' : 'Real-time synced feed'} · Matches, Chats &amp; Safety
            </p>
          </div>
          <div className="flex items-center gap-1">
            {!isGuestUser && userId && (
              <button
                type="button"
                onClick={() => setShowPrefs((s) => !s)}
                aria-pressed={showPrefs}
                className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  showPrefs ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
                title="Notification Preferences"
                aria-label="Toggle Notification Preferences"
              >
                <SlidersHorizontal size={16} />
              </button>
            )}
            {unreadCount > 0 && !showPrefs && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[40px] px-2.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <CheckCheck size={15} className="text-emerald-600" />
                <span>Mark read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close Notifications"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Web Push Opt-In Strip */}
        {!showPrefs && pushPermission !== 'granted' && (
          <div className="px-5 py-3 bg-[#FAF8F5] border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900">Get instant match &amp; message alerts</p>
              <p className="text-[11px] text-slate-600 truncate">
                {pushPermission === 'denied'
                  ? 'Browser notifications blocked in site settings'
                  : fcmStatusNote || 'Enable alerts when backgrounded on mobile'}
              </p>
            </div>
            {pushPermission !== 'denied' && (
              <button
                type="button"
                onClick={handleEnableFcm}
                disabled={fcmLoading}
                className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
              >
                {fcmLoading ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} />}
                <span>Enable</span>
              </button>
            )}
          </div>
        )}

        {/* Category Filter Tabs */}
        {!showPrefs && (
          <div className="px-5 py-2.5 bg-white border-b border-slate-100 grid grid-cols-4 gap-1.5" role="tablist" aria-label="Notification categories">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'SOCIAL', label: 'Social' },
                { id: 'MATCHES', label: 'Matches' },
                { id: 'COMMUNITIES', label: 'Events' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={categoryFilter === tab.id}
                onClick={() => setCategoryFilter(tab.id)}
                className={`min-h-[34px] rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  categoryFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Preferences View OR Notification Feed */}
        {showPrefs ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-slate-900">Alert Preferences</h3>
                <p className="text-[11px] text-slate-500">Choose which Pendo alerts appear in your feed.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPrefs(false)}
                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                Back to feed
              </button>
            </div>

            {prefsLoading || !prefs ? (
              <div className="py-10 flex items-center justify-center text-slate-400">
                <Loader2 size={20} className="animate-spin" />
              </div>
            ) : (
              <div className="space-y-2.5">
                {PREFERENCE_LABELS.map((item) => {
                  const rawVal = prefs[item.key];
                  const enabled = rawVal === undefined ? true : Boolean(rawVal);
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900">{item.label}</p>
                        <p className="text-[11px] text-slate-500">{item.desc}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={() => handleTogglePref(item.key)}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                          enabled ? 'bg-rose-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            enabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}

                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2">
                  <label htmlFor="notif-reminder-cadence" className="block text-xs font-extrabold text-slate-900">
                    {t.notificationsFrequencyLabel}
                  </label>
                  <select
                    id="notif-reminder-cadence"
                    value={prefs.reminderFrequency || 'INSTANT'}
                    onChange={async (e) => {
                      const nextFreq = e.target.value as ReminderFrequency;
                      setPrefs((p) => (p ? { ...p, reminderFrequency: nextFreq } : p));
                      if (!userId) return;
                      try {
                        await saveNotificationPreferences(userId, { reminderFrequency: nextFreq });
                        toast.success('Reminder cadence updated.');
                      } catch {
                        toast.error('Could not save reminder cadence.');
                      }
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                  >
                    <option value="INSTANT">{t.reminderInstant}</option>
                    <option value="DAILY">{t.reminderDaily}</option>
                    <option value="WEEKLY">{t.reminderWeekly}</option>
                    <option value="OFF">{t.reminderOff}</option>
                  </select>
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">Push Notifications (FCM)</p>
                      <p className="text-[11px] text-slate-500">
                        {prefs.fcmEnabled ? 'Registered on this browser' : 'Register device for background push'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleEnableFcm}
                      disabled={fcmLoading}
                      className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {fcmLoading ? 'Checking...' : prefs.fcmEnabled ? 'Refresh Push' : 'Enable Push'}
                    </button>
                  </div>
                  {fcmStatusNote && (
                    <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                      {fcmStatusNote}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredNotifications.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Bell size={22} />
                </div>
                <h3 className="text-sm font-bold text-slate-900">No alerts yet</h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  New follows, post replies, event invites, mutual matches, and verification updates appear here in real time.
                </p>
              </div>
            ) : (
              filteredNotifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectNotification(item);
                    onClose();
                  }}
                  className={`w-full min-h-[56px] px-5 py-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                    item.read ? 'bg-white hover:bg-slate-50' : 'bg-rose-50/45 hover:bg-rose-50/75'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                    {getIcon(item.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 truncate">{item.title}</p>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {formatTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-snug">{item.body}</p>
                    {item.targetView && (
                      <span className="inline-block text-[11px] font-bold text-rose-600 mt-1">
                        {item.targetView === AppView.VIBES
                          ? 'Open Vibe Circles →'
                          : item.targetView === AppView.EVENTS
                          ? 'Open Events →'
                          : item.targetView === AppView.FEED
                          ? 'Open Social Feed →'
                          : item.targetView === AppView.PUBLIC_PROFILE
                          ? 'View Member Profile →'
                          : 'Open View →'}
                      </span>
                    )}
                  </div>
                  {!item.read && (
                    <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0 mt-2" aria-label="Unread" />
                  )}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
