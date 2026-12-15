import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Eye,
  FileText,
  HelpCircle,
  LifeBuoy,
  Lock,
  LogOut,
  Mail,
  MapPin,
  PauseCircle,
  Shield,
  Trash2,
  UserX,
  Wifi,
  X,
} from 'lucide-react';
import { ModerationAppeal, ReminderFrequency, UserProfile } from '../types';
import { ConfirmDialog } from './ui/ConfirmDialog';
import type { LegalTab } from './LegalSupportModal';
import { useToast } from './ui/ToastProvider';
import { refreshCurrentAuthUser, resendVerificationEmail } from '../services/firebase';
import { fetchUserAppeals, submitModerationAppeal } from '../services/stage3Service';
import { LanguageSelector, useLanguage } from '../src/contexts/LanguageContext';

interface SettingsModalProps {
  open: boolean;
  userProfile: UserProfile;
  isGuestUser: boolean;
  userEmail?: string;
  emailVerified?: boolean;
  blockedProfiles: { id: string; name: string }[];
  onClose: () => void;
  onUpdateSettings: (patch: Partial<UserProfile>) => Promise<void> | void;
  onUnblockUser: (targetUserId: string) => Promise<void> | void;
  onSignOut?: () => Promise<void> | void;
  onDeactivateAccount: () => Promise<void> | void;
  onDeleteAccount: () => Promise<void> | void;
  onOpenLegalTab: (tab: LegalTab) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  userProfile,
  isGuestUser,
  userEmail,
  emailVerified,
  blockedProfiles,
  onClose,
  onUpdateSettings,
  onUnblockUser,
  onSignOut,
  onDeactivateAccount,
  onDeleteAccount,
  onOpenLegalTab,
}) => {
  const toast = useToast();
  const { t } = useLanguage();
  const [confirmAction, setConfirmAction] = useState<'DEACTIVATE' | 'DELETE' | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [appeals, setAppeals] = useState<ModerationAppeal[]>([]);
  const [appealTargetType, setAppealTargetType] = useState<ModerationAppeal['appealType']>('CONTENT_FLAG');
  const [appealReason, setAppealReason] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);

  useEffect(() => {
    if (!open || isGuestUser || !userProfile.uid) return;
    fetchUserAppeals(userProfile.uid).then(setAppeals).catch(() => {});
  }, [open, isGuestUser, userProfile.uid]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmAction) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, confirmAction, onClose]);

  if (!open) return null;

  const isDiscoverable = userProfile.isDiscoverable !== false;
  const isCityOnly = (userProfile.locationPrivacyMode || 'CITY_ONLY') === 'CITY_ONLY';
  const isDataSaver = Boolean(userProfile.dataSaverEnabled);
  const alertsEnabled = userProfile.notificationsEnabled !== false;

  const handleConfirmLifecycle = async () => {
    setIsBusy(true);
    try {
      if (confirmAction === 'DEACTIVATE') {
        await onDeactivateAccount();
      } else if (confirmAction === 'DELETE') {
        await onDeleteAccount();
      }
      setConfirmAction(null);
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h2 id="settings-modal-title" className="text-lg font-extrabold text-slate-900">
              Settings &amp; Account Privacy
            </h2>
            <p className="text-xs text-slate-600">
              {isGuestUser ? 'Guest Preview Session' : `${userProfile.name || 'Member'} · ${userProfile.location || 'Kenya'}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!isGuestUser && userEmail && (
            <section className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5 truncate">
                  <Mail size={14} className="text-slate-500 shrink-0" />
                  <span className="truncate">{userEmail}</span>
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-1">
                  {emailVerified ? (
                    <>
                      <CheckCircle2 size={12} className="text-emerald-600" /> Email Verified
                    </>
                  ) : (
                    'Email verification pending'
                  )}
                </p>
              </div>
              {!emailVerified && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await resendVerificationEmail();
                        toast.success('Verification email sent!');
                      } catch (err: any) {
                        toast.error(err?.message || 'Could not resend verification email.');
                      }
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Resend
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await refreshCurrentAuthUser();
                      if (updated?.emailVerified) {
                        toast.success('Email verification confirmed!');
                      } else {
                        toast.info('Not verified yet. Click the link sent to your email.');
                      }
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Discovery & Privacy Controls */}
          <section className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Discovery &amp; Privacy
            </h3>

            <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-start gap-3">
                <Eye size={18} className="text-rose-600 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-slate-900">Show Me in Discovery</p>
                  <p className="text-xs text-slate-600">
                    Pause this anytime to take a break while keeping your existing matches.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isDiscoverable}
                aria-label="Toggle Discovery Visibility"
                onClick={() => onUpdateSettings({ isDiscoverable: !isDiscoverable })}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold shrink-0 transition cursor-pointer ${
                  isDiscoverable ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {isDiscoverable ? 'Visible' : 'Paused'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-start gap-3">
                <MapPin size={18} className="text-indigo-600 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-slate-900">Location Privacy</p>
                  <p className="text-xs text-slate-600">
                    {isCityOnly
                      ? 'City center only — exact street GPS coordinates stay private.'
                      : 'Approximate neighborhood distance enabled for local matches.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Toggle Location Privacy Mode"
                onClick={() =>
                  onUpdateSettings({
                    locationPrivacyMode: isCityOnly ? 'PRECISE' : 'CITY_ONLY',
                  })
                }
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold shrink-0 transition cursor-pointer ${
                  isCityOnly ? 'bg-slate-900 text-white' : 'bg-indigo-600 text-white'
                }`}
              >
                {isCityOnly ? 'City Only' : 'Nearby GPS'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-start gap-3">
                <Wifi size={18} className="text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-slate-900">Data Saver Mode</p>
                  <p className="text-xs text-slate-600">
                    Lowers photo weight and pauses ambient media for Safaricom &amp; Airtel bundles.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isDataSaver}
                aria-label="Toggle Data Saver Mode"
                onClick={() => onUpdateSettings({ dataSaverEnabled: !isDataSaver })}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold shrink-0 transition cursor-pointer ${
                  isDataSaver ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {isDataSaver ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-start gap-3">
                <Bell size={18} className="text-amber-600 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-slate-900">Match &amp; Meetup Alerts</p>
                  <p className="text-xs text-slate-600">
                    Receive real-time alerts for new matches, Zawadi gifts, and safety check-ins.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={alertsEnabled}
                aria-label="Toggle Match and Meetup Alerts"
                onClick={() => onUpdateSettings({ notificationsEnabled: !alertsEnabled })}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold shrink-0 transition cursor-pointer ${
                  alertsEnabled ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {alertsEnabled ? 'Enabled' : 'Muted'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
              <div>
                <p className="text-sm font-bold text-slate-900">{t.settingsLanguageLabel}</p>
                <p className="text-xs text-slate-600">
                  Switch interface language between English, Kiswahili, and Kenyan Sheng.
                </p>
              </div>
              <LanguageSelector
                onAfterChange={(nextLang) => onUpdateSettings({ preferredLanguage: nextLang })}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
              <div>
                <label htmlFor="settings-reminder-freq" className="block text-sm font-bold text-slate-900">
                  {t.settingsReminderFrequency}
                </label>
                <p className="text-xs text-slate-600">
                  Choose how often Pendo sends non-urgent activity reminders.
                </p>
              </div>
              <select
                id="settings-reminder-freq"
                value={userProfile.reminderFrequency || 'INSTANT'}
                onChange={(e) =>
                  onUpdateSettings({ reminderFrequency: e.target.value as ReminderFrequency })
                }
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
              >
                <option value="INSTANT">{t.reminderInstant}</option>
                <option value="DAILY">{t.reminderDaily}</option>
                <option value="WEEKLY">{t.reminderWeekly}</option>
                <option value="OFF">{t.reminderOff}</option>
              </select>
            </div>
          </section>

          {/* Blocked Users */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <UserX size={14} aria-hidden="true" /> Blocked Profiles ({blockedProfiles.length})
            </h3>
            {blockedProfiles.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-2xl p-3.5 border border-slate-100">
                You have not blocked any profiles. You can block or report someone anytime from Discover or Chat.
              </p>
            ) : (
              <div className="space-y-2">
                {blockedProfiles.map((blocked) => (
                  <div
                    key={blocked.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 bg-white"
                  >
                    <span className="text-sm font-bold text-slate-800 truncate">{blocked.name}</span>
                    <button
                      type="button"
                      onClick={() => onUnblockUser(blocked.id)}
                      className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Policies & Support */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Policies, Safety &amp; Support
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenLegalTab('PRIVACY')}
                className="min-h-[44px] px-3 rounded-2xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Lock size={15} className="text-slate-600" aria-hidden="true" />
                <span>Privacy Policy</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegalTab('TERMS')}
                className="min-h-[44px] px-3 rounded-2xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileText size={15} className="text-slate-600" aria-hidden="true" />
                <span>Terms &amp; 18+ Rules</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegalTab('SAFETY')}
                className="min-h-[44px] px-3 rounded-2xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Shield size={15} className="text-emerald-600" aria-hidden="true" />
                <span>Safety Center</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegalTab('GUIDELINES')}
                className="min-h-[44px] px-3 rounded-2xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Shield size={15} className="text-indigo-600" aria-hidden="true" />
                <span>Community Guidelines</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegalTab('SUPPORT')}
                className="min-h-[44px] px-3 rounded-2xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-2 cursor-pointer col-span-2 sm:col-span-1"
              >
                <LifeBuoy size={15} className="text-rose-600" aria-hidden="true" />
                <span>Help &amp; Support</span>
              </button>
            </div>
          </section>

          {/* Appeals Center */}
          <section className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Shield size={14} className="text-indigo-600" aria-hidden="true" /> Moderation &amp; Verification Appeals
              </h3>
              {!isGuestUser && appeals.length > 0 && (
                <span className="text-[11px] font-mono font-bold text-slate-500">{appeals.length} logged</span>
              )}
            </div>

            {isGuestUser ? (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-2xl p-3.5 border border-slate-100">
                Sign in with Google or Email to submit an appeal for a Ngao verification decision or moderation flag.
              </p>
            ) : (
              <div className="space-y-3 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
                <div className="space-y-2">
                  <label htmlFor="appeal-target-type" className="block text-[11px] font-bold text-slate-700">
                    What are you appealing?
                  </label>
                  <select
                    id="appeal-target-type"
                    value={appealTargetType}
                    onChange={(e) => setAppealTargetType(e.target.value as ModerationAppeal['appealType'])}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                  >
                    <option value="CONTENT_FLAG">Public Content Flag</option>
                    <option value="VERIFICATION_REJECTION">Ngao Selfie Verification Rejection</option>
                    <option value="ACCOUNT_SUSPENSION">Account Suspension Review</option>
                  </select>
                  <textarea
                    rows={2}
                    value={appealReason}
                    onChange={(e) => setAppealReason(e.target.value)}
                    placeholder="Explain politely why a human moderator should review this decision (min 10 chars)..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={submittingAppeal || appealReason.trim().length < 10}
                    onClick={async () => {
                      setSubmittingAppeal(true);
                      try {
                        const created = await submitModerationAppeal({
                          userId: userProfile.uid || 'member',
                          userName: userProfile.name || 'Member',
                          userEmail,
                          appealType: appealTargetType,
                          reason: appealReason,
                        });
                        setAppeals((prev) => [created, ...prev]);
                        setAppealReason('');
                        toast.success('Appeal submitted to human Trust & Safety review.');
                      } catch (err: any) {
                        toast.error(err?.message || 'Could not submit appeal.');
                      } finally {
                        setSubmittingAppeal(false);
                      }
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {submittingAppeal ? 'Submitting...' : 'Submit Appeal'}
                  </button>
                </div>

                {appeals.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    {appeals.slice(0, 4).map((ap) => (
                      <div key={ap.id} className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">{ap.appealType.replace(/_/g, ' ')}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              ap.status === 'OVERTURNED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ap.status === 'UPHELD'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {ap.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">{ap.reason}</p>
                        {ap.adminNote && (
                          <p className="text-[11px] text-indigo-700 font-semibold">Admin note: {ap.adminNote}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Account Lifecycle */}
          <section className="space-y-2.5 pt-2 border-t border-slate-100">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-rose-600 flex items-center gap-1.5">
              <HelpCircle size={14} aria-hidden="true" /> Account Management
            </h3>
            {onSignOut && (
              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  onClose();
                }}
                className="w-full min-h-[44px] px-4 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut size={16} aria-hidden="true" />
                <span>Sign Out of Pendo</span>
              </button>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction('DEACTIVATE')}
                className="min-h-[44px] px-4 rounded-2xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <PauseCircle size={16} aria-hidden="true" />
                <span>Deactivate Account</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('DELETE')}
                className="min-h-[44px] px-4 rounded-2xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 size={16} aria-hidden="true" />
                <span>Delete Account Permanently</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmAction === 'DEACTIVATE'}
        title="Deactivate your Pendo account?"
        description="Your profile will be hidden from Discovery immediately and your session will pause. Signing back in reactivates your profile anytime."
        confirmLabel="Deactivate Account"
        tone="primary"
        isBusy={isBusy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmLifecycle}
      />

      <ConfirmDialog
        open={confirmAction === 'DELETE'}
        title="Delete your Pendo account permanently?"
        description="This permanently removes your Pendo profile, saved preferences, and swipes. This action cannot be undone."
        confirmLabel="Delete Permanently"
        tone="danger"
        isBusy={isBusy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmLifecycle}
      />
    </div>
  );
};
