import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, LifeBuoy, Loader2, Lock, ShieldCheck, Users, X } from 'lucide-react';
import { SupportTicket } from '../types';
import { useToast } from './ui/ToastProvider';

export type LegalTab = 'PRIVACY' | 'TERMS' | 'SAFETY' | 'GUIDELINES' | 'SUPPORT';

interface LegalSupportModalProps {
  open: boolean;
  initialTab?: LegalTab;
  userId?: string;
  userEmail?: string;
  onClose: () => void;
  onSubmitTicket?: (ticket: SupportTicket) => Promise<void> | void;
}

export const LegalSupportModal: React.FC<LegalSupportModalProps> = ({
  open,
  initialTab = 'PRIVACY',
  userId = 'guest_user',
  userEmail = '',
  onClose,
  onSubmitTicket,
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);
  const [email, setEmail] = useState(userEmail);
  const [category, setCategory] = useState<SupportTicket['category']>('ACCOUNT');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicketId, setSubmittedTicketId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      if (userEmail && !email) setEmail(userEmail);
    }
  }, [open, initialTab, userEmail]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !subject.trim() || message.trim().length < 10) {
      toast.warning('Please enter your email, a short subject, and at least 10 characters describing how we can help.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          email: email.trim(),
          category,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ticket) {
        throw new Error(data?.error || 'Could not submit your support request.');
      }
      const ticket: SupportTicket = data.ticket;
      if (onSubmitTicket) {
        await onSubmitTicket(ticket);
      }
      setSubmittedTicketId(ticket.id);
      setSubject('');
      setMessage('');
      toast.success('Support request logged. Our Kenya community team will respond by email.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to send support ticket right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[160] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h2 id="legal-modal-title" className="text-lg font-extrabold text-slate-900">
              Pendo Policies, Safety &amp; Support
            </h2>
            <p className="text-xs text-slate-600">
              Adults 18+ · Kenyan Data Protection Standards · Free &amp; Transparent
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Legal and Support Modal"
            className="min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-100 flex gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'PRIVACY', label: 'Privacy Policy', icon: <Lock size={14} aria-hidden="true" /> },
            { id: 'TERMS', label: 'Terms & 18+', icon: <FileText size={14} aria-hidden="true" /> },
            { id: 'SAFETY', label: 'Safety Center', icon: <ShieldCheck size={14} aria-hidden="true" /> },
            { id: 'GUIDELINES', label: 'Community Guidelines', icon: <Users size={14} aria-hidden="true" /> },
            { id: 'SUPPORT', label: 'Help & Support', icon: <LifeBuoy size={14} aria-hidden="true" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as LegalTab)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
          {activeTab === 'PRIVACY' && (
            <div className="space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">Pendo Privacy Policy</h3>
              <p className="text-xs text-slate-500">Effective Date: 2026 · Applicable to www.pendo.website</p>
              <div className="space-y-3 text-xs sm:text-sm">
                <p>
                  <strong>1. Data We Collect:</strong> When you create a Pendo profile, we collect your display name, adult age (18+), city/county hub, interests, profile photo, optional audio intro, and Google account identifier when signed in.
                </p>
                <p>
                  <strong>2. How We Use It:</strong> Your profile details power matchmaking, Kenyan Vibe Circles, and Pendo Ngao Trust Scores. We never sell personal data or phone numbers to third-party data brokers.
                </p>
                <p>
                  <strong>3. Location &amp; Camera Privacy:</strong> GPS location is optional and defaults to city-level matching inside Settings. Live selfie verification frames are analyzed solely to verify liveness and are never posted publicly.
                </p>
                <p>
                  <strong>4. Your Control &amp; Kenya Data Protection Rights:</strong> You can pause discovery visibility, deactivate your account, or permanently delete your profile and associated records anytime inside <strong>Settings &amp; Account Privacy</strong>.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'TERMS' && (
            <div className="space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">Terms of Service &amp; 18+ Community Rules</h3>
              <div className="space-y-3 text-xs sm:text-sm">
                <p>
                  <strong>1. Strict 18+ Eligibility:</strong> Pendo is strictly for consenting adults aged 18 and older. Underage accounts or attempts to bypass the 18+ age check are immediately rejected and subject to permanent removal.
                </p>
                <p>
                  <strong>2. 100% Free Matchmaking:</strong> Core matchmaking, unlimited swipes, Profile Boosts, Vibe Circles, and Virtual Zawadi tokens on Pendo carry zero subscription fees. Never send M-Pesa money or financial credentials to anyone claiming to represent Pendo or asking for travel fare before meeting.
                </p>
                <p>
                  <strong>3. Respect &amp; Zero Harassment:</strong> Harassment, catfishing, non-consensual explicit content, financial scams, and hate speech are strictly prohibited. Members can block and report accounts directly from Discover and Chat.
                </p>
                <p>
                  <strong>4. AI-Assisted Features:</strong> Compatibility notes, Auntie Shosh replies, and venue vibes are AI-assisted suggestions for conversation and planning—always apply personal judgment when meeting new people.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'SAFETY' && (
            <div className="space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">Pendo Ngao Dating Safety Standard</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <p className="font-extrabold text-emerald-900">1. Meet in Public Places</p>
                  <p className="text-emerald-800">
                    Use curated Kenyan hangout spots (Westlands, Kilimani, Nyali, Kisumu cafes) for your first few dates and arrange your own transport.
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1">
                  <p className="font-extrabold text-amber-900">2. Use Live Safety Check-In</p>
                  <p className="text-amber-800">
                    Log your venue, match name, and trusted friend/family contact in Pendo Ngao Check-In before meeting in person.
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-1">
                  <p className="font-extrabold text-rose-900">3. Never Send Money / Fare</p>
                  <p className="text-rose-800">
                    Legitimate matches will never pressure you for M-Pesa transfers, mobile loans, or urgent financial help. Report immediately.
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-1">
                  <p className="font-extrabold text-indigo-900">4. Keep Chats Inside Pendo First</p>
                  <p className="text-indigo-800">
                    Use Pendo Voice Lounges and Google Meet VidDate previews before sharing your personal phone number or home details.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'GUIDELINES' && (
            <div className="space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">Pendo Community Guidelines (18+)</h3>
              <p className="text-xs text-slate-600">
                Pendo welcomes consenting adults aged 18+ across Kenya and globally. Every member agrees to uphold these core standards:
              </p>
              <ul className="space-y-2.5 text-xs sm:text-sm list-disc pl-5">
                <li>
                  <strong>Zero Tolerance for Underage Users:</strong> Only verified adults aged 18+ may create or interact on Pendo. Suspected underage accounts are immediately escalated for human review and permanent removal.
                </li>
                <li>
                  <strong>Respectful Consent &amp; Authentic Representation:</strong> Never impersonate another person, upload non-consensual imagery, or pressure anyone after they decline or unmatch.
                </li>
                <li>
                  <strong>Zero Financial Solicitation or Spam:</strong> Pendo is 100% free. Do not request mobile money, gift cards, or investment transfers, and do not promote spam links in Discovery or Vibe Circles.
                </li>
                <li>
                  <strong>Human Moderation &amp; Fair Appeals:</strong> Automated filters only flag public bio/circle items as advisory signals. Account suspensions, Ngao verification decisions, and appeals are reviewed strictly by human moderators.
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'SUPPORT' && (
            <div className="space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">Contact Pendo Support</h3>
              <p className="text-xs text-slate-600">
                Report a safety concern, verification issue, bug, or account inquiry directly to our moderation and support team.
              </p>

              {submittedTicketId && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900">
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-extrabold">Support Ticket Received ({submittedTicketId})</p>
                    <p>We have saved your ticket and will follow up using the email address provided.</p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmitSupport} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="support-email" className="block text-xs font-bold text-slate-700 mb-1">
                      Your Email Address
                    </label>
                    <input
                      id="support-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="support-category" className="block text-xs font-bold text-slate-700 mb-1">
                      Topic
                    </label>
                    <select
                      id="support-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    >
                      <option value="ACCOUNT">Account &amp; Sign-In</option>
                      <option value="SAFETY">Safety &amp; Moderation</option>
                      <option value="VERIFICATION">Selfie Verification &amp; Trust Score</option>
                      <option value="BUG">Technical Bug</option>
                      <option value="FEEDBACK">Feedback &amp; Suggestions</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="support-subject" className="block text-xs font-bold text-slate-700 mb-1">
                    Subject
                  </label>
                  <input
                    id="support-subject"
                    type="text"
                    required
                    maxLength={120}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief summary of your request"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label htmlFor="support-message" className="block text-xs font-bold text-slate-700 mb-1">
                    Details
                  </label>
                  <textarea
                    id="support-message"
                    required
                    rows={4}
                    maxLength={1500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share what happened, including profile names or screens involved..."
                    className="w-full p-3.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                  <span>Submit Support Request</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
