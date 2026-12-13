import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Info,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { PendoAiMessage, UserProfile } from '../types';
import { callPendoAiChat } from '../services/stage3Service';
import { safeStorage } from '../services/storage';

interface PendoAiAssistantProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  isGuestUser: boolean;
  userId: string;
  onNavigateProfile?: () => void;
  onNavigateCircles?: () => void;
  onOpenVerification?: () => void;
  onOpenAuth?: () => void;
}

const QUICK_PROMPTS = [
  'Niaje Pendo AI! How does Pendo work?',
  'Nisaidie kuboresha bio yangu na interests',
  'How do Ngao verification & privacy settings work?',
  'Which Vibe Circle suits my profile best?',
  'How do blocking and reporting work on Pendo?',
];

const WELCOME_MESSAGE: PendoAiMessage = {
  id: 'pendo_ai_welcome',
  role: 'assistant',
  text:
    'Karibu Pendo! Mimi ni Pendo AI — your guide in English, Kiswahili, and everyday Kenyan Sheng. Ask me how Pendo matching works, tips to sharpen your bio, Ngao Trust verification, Vibe Circles, or blocking/reporting safely.',
  createdAt: Date.now(),
  aiGenerated: true,
  fallbackUsed: false,
  languageDetected: 'SHENG',
};

function buildGuestPreviewReply(input: string, profile: UserProfile): PendoAiMessage {
  const q = input.toLowerCase();
  let text = '';
  let languageDetected: PendoAiMessage['languageDetected'] = 'ENGLISH';

  if (/\b(niaje|sasa|mambo|karibu|nisaidie|sheng|yangu|habari)\b/i.test(q)) {
    languageDetected = 'SHENG';
  }

  if (q.includes('bio') || q.includes('profile') || q.includes('interest') || q.includes('boresha')) {
    text =
      `Poa sana! For a stronger profile in ${profile.location || 'Kenya'}, mention 2–3 real hobbies (like Karura hikes, specialty coffee, or Nyama Choma spots), pick up to 5 interests, and select the languages you speak. You can also use the AI Profile Studio inside Profile Setup (after signing in) to preview bio drafts before saving.`;
  } else if (q.includes('ngao') || q.includes('verif') || q.includes('privacy') || q.includes('location')) {
    text =
      'Pendo Ngao Trust Score rewards email verification, profile completeness, and a live pose selfie reviewed by human Trust & Safety admins. Note: Pendo AI never verifies identities itself. In Settings, keep Location Privacy on "City Only" if you prefer not to share nearby coordinates.';
  } else if (q.includes('block') || q.includes('report') || q.includes('safe') || q.includes('harass')) {
    text =
      'Ukiona red flag, open the profile or chat menu and tap "Report / Block". Blocking hides that member immediately, and reports go to human Trust & Safety review. You can also submit an appeal anytime under Settings -> Appeals Center.';
  } else if (q.includes('circle') || q.includes('vibe') || q.includes('community')) {
    text =
      'Vibe Circles group Kenyan & Diaspora singles by relationship intent (like Serious & Marriage, Soft Life, or Wababa & Career). Open the Vibes tab to take the 30-second compatibility quiz or filter circles by Recommended and Trending.';
  } else {
    text =
      'Karibu! Pendo is 100% free (KES 0) for 18+ Kenyan and Diaspora adults. Complete your profile, choose who you want to connect with, use Smart Rank in Discover to see why profiles fit, and always meet first dates in public daytime spots with Date Safety Check-In active. Sign in with Google or Email to unlock live server-side Pendo AI!';
  }

  return {
    id: `guest_ai_${Date.now()}`,
    role: 'assistant',
    text,
    createdAt: Date.now(),
    aiGenerated: true,
    fallbackUsed: true,
    languageDetected,
  };
}

export const PendoAiAssistant: React.FC<PendoAiAssistantProps> = ({
  open,
  onClose,
  userProfile,
  isGuestUser,
  userId,
  onNavigateProfile,
  onNavigateCircles,
  onOpenVerification,
  onOpenAuth,
}) => {
  const storageKey = `pendo_ai_history_${userId || 'guest'}`;
  const [messages, setMessages] = useState<PendoAiMessage[]>(() => {
    try {
      const saved = safeStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [WELCOME_MESSAGE];
  });
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = safeStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {}
    setMessages([WELCOME_MESSAGE]);
  }, [storageKey]);

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, open]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  const persistMessages = (next: PendoAiMessage[]) => {
    setMessages(next);
    try {
      safeStorage.setItem(storageKey, JSON.stringify(next.slice(-30)));
    } catch {}
  };

  const handleSend = async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || isTyping) return;

    setErrorBanner(null);
    const userMsg: PendoAiMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    persistMessages(nextHistory);
    if (!overrideText) setInput('');
    setIsTyping(true);

    try {
      if (isGuestUser) {
        await new Promise((r) => setTimeout(r, 320));
        const reply = buildGuestPreviewReply(trimmed, userProfile);
        persistMessages([...nextHistory, reply]);
        return;
      }

      const historyPayload = nextHistory
        .slice(-10, -1)
        .map((m) => ({ role: m.role, text: m.text }));
      const resp = await callPendoAiChat({
        message: trimmed,
        history: historyPayload,
        userContext: {
          name: userProfile.name,
          location: userProfile.location,
          lookingFor: userProfile.lookingFor,
          interests: userProfile.interests,
          languages: userProfile.languages,
          vibeCircle: userProfile.vibeCircle,
          isVerified: userProfile.isVerified,
        },
      });
      setRemainingQuota(typeof resp.remainingDailyQuota === 'number' ? resp.remainingDailyQuota : null);

      const botMsg: PendoAiMessage = {
        id: `ai_${Date.now()}`,
        role: 'assistant',
        text: resp.reply,
        createdAt: Date.now(),
        aiGenerated: true,
        fallbackUsed: resp.fallbackUsed,
        model: resp.model,
        languageDetected: resp.languageDetected,
      };
      persistMessages([...nextHistory, botMsg]);
    } catch (err: any) {
      const errMsg = err?.message || 'Pendo AI could not respond right now.';
      setErrorBanner(errMsg);
      const fallbackReply = buildGuestPreviewReply(trimmed, userProfile);
      fallbackReply.text = `${fallbackReply.text}\n\n(Live AI note: ${errMsg})`;
      persistMessages([...nextHistory, fallbackReply]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleClearHistory = () => {
    const reset = [{ ...WELCOME_MESSAGE, createdAt: Date.now() }];
    persistMessages(reset);
    setErrorBanner(null);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[140] bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pendo-ai-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg h-[88vh] sm:h-[640px] max-h-[90vh] bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-slate-950 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-rose-600 flex items-center justify-center shrink-0">
              <Bot size={20} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="pendo-ai-title" className="text-sm font-black truncate">
                  Pendo AI Assistant
                </h2>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold">
                  EN · SW · Sheng
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                Automated guide · Never human · Advisory only
                {remainingQuota !== null ? ` · ${remainingQuota} left today` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleClearHistory}
              title="Reset conversation"
              aria-label="Reset Pendo AI conversation"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <RotateCcw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Pendo AI"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center cursor-pointer"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* AI Boundary & Safety Disclosure */}
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-950 flex items-start gap-2 shrink-0">
          <ShieldAlert size={14} className="text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-snug">
            <strong>Transparency:</strong> Responses are AI-generated. Pendo AI is not a human member, cannot verify identities, and never authorizes private meetups.
          </p>
        </div>

        {/* Guest banner */}
        {isGuestUser && onOpenAuth && (
          <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] shrink-0">
            <span className="text-slate-700 font-semibold">
              Guest preview replies active. Sign in for personalized Gemini Pendo AI.
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF8F5]">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-2xs ${
                    isUser
                      ? 'bg-rose-600 text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                  }`}
                >
                  {!isUser && (
                    <div className="flex flex-wrap items-center gap-1.5 mb-1.5 pb-1 border-b border-slate-100 text-[10px] font-bold">
                      <span className="inline-flex items-center gap-1 text-indigo-700">
                        <Sparkles size={11} aria-hidden="true" />
                        AI-Generated Response · Advisory Only
                      </span>
                      {msg.fallbackUsed && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                          {isGuestUser ? 'Guest Guide' : 'Offline Fallback'}
                        </span>
                      )}
                    </div>
                  )}
                  <p>{msg.text}</p>
                </div>
                <span className="text-[10px] text-slate-400 mt-1 px-1">
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            );
          })}

          {isTyping && (
            <div className="flex items-start">
              <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-600 shadow-2xs">
                <Loader2 size={14} className="animate-spin text-rose-600" aria-hidden="true" />
                <span>Pendo AI is thinking...</span>
              </div>
            </div>
          )}

          {errorBanner && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center gap-2">
              <Info size={14} className="shrink-0" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Quick Prompts + Contextual Shortcuts */}
        <div className="px-3 py-2 bg-white border-t border-slate-100 space-y-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isTyping}
                onClick={() => handleSend(prompt)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            {onNavigateProfile && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateProfile();
                }}
                className="px-2 py-1 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
              >
                Edit Profile
              </button>
            )}
            {onOpenVerification && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVerification();
                }}
                className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <ShieldCheck size={11} aria-hidden="true" /> Ngao Trust
              </button>
            )}
            {onNavigateCircles && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateCircles();
                }}
                className="px-2 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 font-bold cursor-pointer"
              >
                Vibe Circles
              </button>
            )}
          </div>
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={800}
            placeholder="Ask in English, Kiswahili, or Sheng..."
            aria-label="Message Pendo AI"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-500 outline-none text-xs text-slate-900"
          />
          <button
            type="submit"
            disabled={!input.trim() || isTyping}
            aria-label="Send message to Pendo AI"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer"
          >
            <Send size={17} aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
};

export default PendoAiAssistant;
