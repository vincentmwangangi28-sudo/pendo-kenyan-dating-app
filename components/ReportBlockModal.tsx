import React, { useEffect, useState } from 'react';
import { Flag, Loader2, ShieldAlert, X } from 'lucide-react';
import { ReportReason } from '../types';
import { useToast } from './ui/ToastProvider';

interface ReportBlockModalProps {
  open: boolean;
  targetUserId: string;
  targetUserName: string;
  onClose: () => void;
  onSubmitReportAndBlock: (payload: {
    targetUserId: string;
    targetUserName: string;
    reason: ReportReason;
    details: string;
    blockUser: boolean;
  }) => Promise<void>;
}

const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'HARASSMENT', label: 'Harassment or abusive messages' },
  { id: 'FAKE_PROFILE', label: 'Catfish or fake profile photos' },
  { id: 'UNDERAGE_SUSPECTED', label: 'Suspected underage person (<18)' },
  { id: 'SCAM_OR_SOLICITATION', label: 'Money request, M-Pesa scam, or solicitation' },
  { id: 'INAPPROPRIATE_CONTENT', label: 'Explicit or inappropriate content' },
  { id: 'OTHER', label: 'Other safety concern' },
];

export const ReportBlockModal: React.FC<ReportBlockModalProps> = ({
  open,
  targetUserId,
  targetUserName,
  onClose,
  onSubmitReportAndBlock,
}) => {
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason>('FAKE_PROFILE');
  const [details, setDetails] = useState('');
  const [blockUser, setBlockUser] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason('FAKE_PROFILE');
    setDetails('');
    setBlockUser(true);
  }, [open, targetUserId]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmitReportAndBlock({
        targetUserId,
        targetUserName,
        reason,
        details: details.trim(),
        blockUser,
      });
      toast.success(
        blockUser
          ? `${targetUserName} has been reported and blocked.`
          : `Your safety report for ${targetUserName} was submitted.`
      );
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[170] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert size={22} aria-hidden="true" />
            </div>
            <div>
              <h2 id="report-modal-title" className="text-base font-extrabold text-slate-900">
                Report or Block {targetUserName}
              </h2>
              <p className="text-xs text-slate-600">Protected by Pendo Ngao Moderation</p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close report dialog"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-xs font-bold text-slate-700 mb-1.5">
              Reason for report
            </label>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as ReportReason)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-details" className="block text-xs font-bold text-slate-700 mb-1.5">
              Additional context (optional)
            </label>
            <textarea
              id="report-details"
              rows={3}
              maxLength={800}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share details to help our safety team review quickly..."
              className="w-full p-3 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500 resize-none"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={blockUser}
              onChange={(e) => setBlockUser(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-rose-600 rounded"
            />
            <span className="text-xs text-slate-700 leading-snug">
              <strong>Also block {targetUserName}</strong> — hides their profile from Discover and stops future chats immediately.
            </span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Flag size={14} aria-hidden="true" />}
              <span>{blockUser ? 'Submit Report & Block' : 'Submit Report'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
