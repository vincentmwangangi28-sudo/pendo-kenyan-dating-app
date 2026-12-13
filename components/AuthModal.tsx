import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { GoogleAuthButton } from './GoogleAuthButton';
import {
  confirmUserPasswordReset,
  registerWithEmailPassword,
  sendPasswordReset,
  signInWithEmailPassword,
} from '../services/firebase';
import { validateAdultBirthDate } from '../src/lib/trustScore';

export type AuthModalMode = 'SIGN_IN' | 'REGISTER' | 'FORGOT_PASSWORD' | 'RESET_CONFIRM';

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  initialResetCode?: string;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void> | void;
  onAuthSuccess: (params: {
    mode: 'SIGN_IN' | 'REGISTER';
    displayName?: string;
    age?: number;
    birthYear?: number;
    birthDate?: string;
    email?: string;
  }) => Promise<void> | void;
  onOpenLegalTab?: (tab: 'PRIVACY' | 'TERMS') => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'SIGN_IN',
  initialResetCode = '',
  onClose,
  onGoogleSignIn,
  onAuthSuccess,
  onOpenLegalTab,
}) => {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [resetCode, setResetCode] = useState(initialResetCode);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErrorMsg(null);
      setSuccessMsg(null);
      if (initialResetCode) setResetCode(initialResetCode);
    }
  }, [open, initialMode, initialResetCode]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // Prevent duplicate account submissions
    setErrorMsg(null);
    setSuccessMsg(null);

    if (mode === 'SIGN_IN') {
      if (!email.trim() || !password) {
        setErrorMsg('Please enter both your email address and password.');
        return;
      }
      setIsSubmitting(true);
      try {
        const user = await signInWithEmailPassword({ email, password });
        await onAuthSuccess({
          mode: 'SIGN_IN',
          displayName: user.displayName || undefined,
          email: user.email || email.trim().toLowerCase(),
        });
        onClose();
      } catch (err: any) {
        setErrorMsg(err?.message || 'Sign in failed. Please check your credentials.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'REGISTER') {
      const cleanName = displayName.trim();
      if (cleanName.length < 2) {
        setErrorMsg('Display name must be at least 2 characters.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
        setErrorMsg('Please enter a valid email address.');
        return;
      }
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      const ageCheck = validateAdultBirthDate(birthDate);
      if (ageCheck.ok === false) {
        setErrorMsg(ageCheck.error);
        return;
      }
      if (!ageConfirmed) {
        setErrorMsg('Please confirm that you are 18+ and accept Pendo Terms & Privacy Policy.');
        return;
      }

      setIsSubmitting(true);
      try {
        await registerWithEmailPassword({
          email,
          password,
          displayName: cleanName,
          birthYear: ageCheck.birthYear,
          birthDate,
        });
        setSuccessMsg('Account created! A verification link has been sent to your email.');
        await onAuthSuccess({
          mode: 'REGISTER',
          displayName: cleanName,
          age: ageCheck.age,
          birthYear: ageCheck.birthYear,
          birthDate,
          email: email.trim().toLowerCase(),
        });
        onClose();
      } catch (err: any) {
        setErrorMsg(err?.message || 'Could not create account.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'FORGOT_PASSWORD') {
      setIsSubmitting(true);
      try {
        await sendPasswordReset(email);
        setSuccessMsg(
          'Password reset instructions have been sent to your email address. Check your inbox or spam folder.'
        );
      } catch (err: any) {
        setErrorMsg(err?.message || 'Could not send reset email.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'RESET_CONFIRM') {
      if (password.length < 8) {
        setErrorMsg('New password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      setIsSubmitting(true);
      try {
        await confirmUserPasswordReset(resetCode, password);
        setSuccessMsg('Your password has been updated. You can now sign in with your new password.');
        setMode('SIGN_IN');
        setPassword('');
        setConfirmPassword('');
      } catch (err: any) {
        setErrorMsg(err?.message || 'Could not reset password.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[160] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 sm:p-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-600 bg-rose-50 px-2.5 py-1 rounded-md border border-rose-100 mb-2">
              <ShieldCheck size={12} aria-hidden="true" /> Adults Only · 18+ Verified
            </span>
            <h2 id="auth-modal-title" className="text-xl font-extrabold text-slate-900">
              {mode === 'SIGN_IN' && 'Sign In to Pendo'}
              {mode === 'REGISTER' && 'Create Your Pendo Account'}
              {mode === 'FORGOT_PASSWORD' && 'Reset Your Password'}
              {mode === 'RESET_CONFIRM' && 'Choose a New Password'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sign In Modal"
            className="min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {(mode === 'SIGN_IN' || mode === 'REGISTER') && (
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode('SIGN_IN');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[44px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
                mode === 'SIGN_IN' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('REGISTER');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[44px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
                mode === 'REGISTER' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {(mode === 'SIGN_IN' || mode === 'REGISTER') && (
          <div className="space-y-3">
            <GoogleAuthButton
              onClick={async () => {
                setErrorMsg(null);
                await onGoogleSignIn();
                onClose();
              }}
              text={mode === 'REGISTER' ? 'Sign Up with Google' : 'Continue with Google'}
              className="w-full max-w-none"
            />
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                or use email
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2"
          >
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-start gap-2"
          >
            <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {mode === 'REGISTER' && (
            <div>
              <label htmlFor="auth-display-name" className="block text-xs font-bold text-slate-700 mb-1">
                First Name or Display Name
              </label>
              <div className="relative">
                <UserIcon size={16} className="absolute left-3.5 top-3.5 text-slate-400" aria-hidden="true" />
                <input
                  id="auth-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Wanjiku"
                  autoComplete="name"
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none"
                  required
                />
              </div>
            </div>
          )}

          {mode !== 'RESET_CONFIRM' && (
            <div>
              <label htmlFor="auth-email" className="block text-xs font-bold text-slate-700 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-3.5 text-slate-400" aria-hidden="true" />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none"
                  required
                />
              </div>
            </div>
          )}

          {mode === 'RESET_CONFIRM' && (
            <div>
              <label htmlFor="auth-reset-code" className="block text-xs font-bold text-slate-700 mb-1">
                Password Reset Code
              </label>
              <div className="relative">
                <KeyRound size={16} className="absolute left-3.5 top-3.5 text-slate-400" aria-hidden="true" />
                <input
                  id="auth-reset-code"
                  type="text"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="Paste reset code from email link"
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:border-rose-500 outline-none"
                  required
                />
              </div>
            </div>
          )}

          {mode !== 'FORGOT_PASSWORD' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auth-password" className="block text-xs font-bold text-slate-700">
                  {mode === 'RESET_CONFIRM' ? 'New Password' : 'Password'}
                </label>
                {mode === 'SIGN_IN' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('FORGOT_PASSWORD');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-3.5 text-slate-400" aria-hidden="true" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete={mode === 'SIGN_IN' ? 'current-password' : 'new-password'}
                  className="w-full min-h-[44px] pl-10 pr-11 rounded-xl border border-slate-200 text-sm text-slate-900 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          {(mode === 'REGISTER' || mode === 'RESET_CONFIRM') && (
            <div>
              <label htmlFor="auth-confirm-password" className="block text-xs font-bold text-slate-700 mb-1">
                Confirm Password
              </label>
              <input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                autoComplete="new-password"
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:border-rose-500 outline-none"
                required
              />
            </div>
          )}

          {mode === 'REGISTER' && (
            <>
              <div>
                <label htmlFor="auth-birthdate" className="block text-xs font-bold text-slate-700 mb-1">
                  Date of Birth (Must be 18+)
                </label>
                <input
                  id="auth-birthdate"
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split('T')[0]}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:border-rose-500 outline-none"
                  required
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ageConfirmed}
                  onChange={(e) => setAgeConfirmed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-rose-600 rounded shrink-0"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  I attest that I am at least <strong>18 years old</strong> and accept the{' '}
                  {onOpenLegalTab ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenLegalTab('TERMS')}
                        className="text-rose-600 font-bold underline cursor-pointer"
                      >
                        Terms
                      </button>{' '}
                      &amp;{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegalTab('PRIVACY')}
                        className="text-rose-600 font-bold underline cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                    </>
                  ) : (
                    'Terms & Privacy Policy'
                  )}
                  .
                </span>
              </label>
            </>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[46px] rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-rose-600/20 flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {isSubmitting && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            <span>
              {mode === 'SIGN_IN' && 'Sign In'}
              {mode === 'REGISTER' && 'Create 18+ Account'}
              {mode === 'FORGOT_PASSWORD' && 'Send Reset Link'}
              {mode === 'RESET_CONFIRM' && 'Update Password'}
            </span>
          </button>
        </form>

        {(mode === 'FORGOT_PASSWORD' || mode === 'RESET_CONFIRM') && (
          <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setMode('SIGN_IN');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Back to Sign In
            </button>
            {mode === 'FORGOT_PASSWORD' && (
              <button
                type="button"
                onClick={() => {
                  setMode('RESET_CONFIRM');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="font-bold text-rose-600 hover:underline cursor-pointer"
              >
                Already have a reset code?
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
