import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  AiConfigSettings,
  AiUsageLog,
  ModerationAdvisoryResult,
  ModerationSourceType,
  PendoAiChatResponse,
  PendoAiLanguageHint,
  ProfileAssistMode,
  ProfileAssistResult,
} from '../../types.ts';

export class ModerationPrivacyError extends Error {
  status = 403;
  constructor(message = 'Pendo AI Moderation strictly does not inspect private 1-on-1 direct messages.') {
    super(message);
    this.name = 'ModerationPrivacyError';
  }
}

export class AiQuotaExceededError extends Error {
  status = 429;
  constructor(message: string) {
    super(message);
    this.name = 'AiQuotaExceededError';
  }
}

export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_MONTHLY_BUDGET = Number(process.env.AI_MONTHLY_BUDGET_USD || 25) || 25;

let runtimeAiConfig: AiConfigSettings = {
  model: 'gemini-4-hydrogen',
  dailyUserQuota: 30,
  monthlyBudgetUsd: DEFAULT_MONTHLY_BUDGET,
  cacheTtlMs: 300_000, // 5 minutes default TTL cache
  assistantEnabled: true,
  profileAssistEnabled: true,
  advisoryModerationEnabled: true,
  updatedAt: Date.now(),
  updatedBy: 'system-default',
};

const responseCache = new Map<string, CacheEntry<unknown>>();
const userDailyUsage = new Map<string, { dateKey: string; count: number }>();
const usageLedger: AiUsageLog[] = [];

const metricsState = {
  requestsTotal: 0,
  cacheHits: 0,
  cacheMisses: 0,
  fallbackCount: 0,
  totalTokens: 0,
  estimatedMonthlyCostUsd: 0,
  monthKey: new Date().toISOString().slice(0, 7),
};

// Conservative per-1M token blended cost estimate for budget monitoring (USD)
const MODEL_COST_PER_1M_TOKENS: Record<string, { input: number; output: number }> = {
  'gemini-4-hydrogen': { input: 0.15, output: 0.6 },
  'gemini-3.5-flash-lite': { input: 0.075, output: 0.3 },
};

type GeminiClientLike = Pick<GoogleGenAI, 'models'>;
let geminiClientOverride: GeminiClientLike | null = null;

export function setGeminiClientOverrideForTests(client: GeminiClientLike | null): void {
  geminiClientOverride = client;
}

function getGeminiClient(): GeminiClientLike | null {
  if (geminiClientOverride) return geminiClientOverride;
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function resetMonthlyIfNeeded(): void {
  const currentMonth = new Date().toISOString().slice(0, 7);
  if (metricsState.monthKey !== currentMonth) {
    metricsState.monthKey = currentMonth;
    metricsState.requestsTotal = 0;
    metricsState.cacheHits = 0;
    metricsState.cacheMisses = 0;
    metricsState.fallbackCount = 0;
    metricsState.totalTokens = 0;
    metricsState.estimatedMonthlyCostUsd = 0;
  }
}

export function estimateCostUsd(model: string, promptTokens: number, candidateTokens: number): number {
  const pricing = MODEL_COST_PER_1M_TOKENS[model] || MODEL_COST_PER_1M_TOKENS['gemini-4-hydrogen'];
  const cost = (promptTokens / 1_000_000) * pricing.input + (candidateTokens / 1_000_000) * pricing.output;
  return Number(cost.toFixed(6));
}

export function getAiConfig(): AiConfigSettings {
  return { ...runtimeAiConfig };
}

export function updateAiConfig(patch: Partial<AiConfigSettings>, adminEmail?: string): AiConfigSettings {
  const nextModel =
    patch.model === 'gemini-3.5-flash-lite' || patch.model === 'gemini-4-hydrogen'
      ? patch.model
      : runtimeAiConfig.model;
  const nextQuota =
    typeof patch.dailyUserQuota === 'number' && Number.isFinite(patch.dailyUserQuota)
      ? Math.min(500, Math.max(1, Math.round(patch.dailyUserQuota)))
      : runtimeAiConfig.dailyUserQuota;
  const nextBudget =
    typeof patch.monthlyBudgetUsd === 'number' && Number.isFinite(patch.monthlyBudgetUsd)
      ? Math.min(5000, Math.max(1, Number(patch.monthlyBudgetUsd)))
      : runtimeAiConfig.monthlyBudgetUsd;
  const nextCacheTtl =
    typeof patch.cacheTtlMs === 'number' && Number.isFinite(patch.cacheTtlMs)
      ? Math.min(86_400_000, Math.max(0, Math.round(patch.cacheTtlMs)))
      : runtimeAiConfig.cacheTtlMs;

  runtimeAiConfig = {
    model: nextModel,
    dailyUserQuota: nextQuota,
    monthlyBudgetUsd: nextBudget,
    cacheTtlMs: nextCacheTtl,
    assistantEnabled: typeof patch.assistantEnabled === 'boolean' ? patch.assistantEnabled : runtimeAiConfig.assistantEnabled,
    profileAssistEnabled:
      typeof patch.profileAssistEnabled === 'boolean' ? patch.profileAssistEnabled : runtimeAiConfig.profileAssistEnabled,
    advisoryModerationEnabled:
      typeof patch.advisoryModerationEnabled === 'boolean'
        ? patch.advisoryModerationEnabled
        : runtimeAiConfig.advisoryModerationEnabled,
    updatedAt: Date.now(),
    updatedBy: adminEmail || runtimeAiConfig.updatedBy,
  };
  return getAiConfig();
}

export function getAiMetricsSummary() {
  resetMonthlyIfNeeded();
  const totalLookups = metricsState.cacheHits + metricsState.cacheMisses;
  const cacheHitRatePercent = totalLookups > 0 ? Math.round((metricsState.cacheHits / totalLookups) * 100) : 0;
  const budgetUtilizationPercent =
    runtimeAiConfig.monthlyBudgetUsd > 0
      ? Number(((metricsState.estimatedMonthlyCostUsd / runtimeAiConfig.monthlyBudgetUsd) * 100).toFixed(2))
      : 0;

  return {
    requestsTotal: metricsState.requestsTotal,
    cacheHits: metricsState.cacheHits,
    cacheMisses: metricsState.cacheMisses,
    cacheHitRatePercent,
    fallbackCount: metricsState.fallbackCount,
    totalTokens: metricsState.totalTokens,
    estimatedMonthlyCostUsd: Number(metricsState.estimatedMonthlyCostUsd.toFixed(6)),
    monthlyBudgetUsd: runtimeAiConfig.monthlyBudgetUsd,
    budgetUtilizationPercent,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    recentLogsCount: usageLedger.length,
  };
}

export function listRecentAiUsageLogs(limit = 40): AiUsageLog[] {
  return usageLedger.slice(0, limit);
}

export function clearAiRuntimeForTests(): void {
  responseCache.clear();
  userDailyUsage.clear();
  usageLedger.length = 0;
  metricsState.requestsTotal = 0;
  metricsState.cacheHits = 0;
  metricsState.cacheMisses = 0;
  metricsState.fallbackCount = 0;
  metricsState.totalTokens = 0;
  metricsState.estimatedMonthlyCostUsd = 0;
}

function getRemainingDailyQuota(userId: string): number {
  const today = getTodayKey();
  const entry = userDailyUsage.get(userId);
  const used = entry && entry.dateKey === today ? entry.count : 0;
  return Math.max(0, runtimeAiConfig.dailyUserQuota - used);
}

function consumeUserQuota(userId: string): number {
  const today = getTodayKey();
  const entry = userDailyUsage.get(userId);
  const currentCount = entry && entry.dateKey === today ? entry.count : 0;
  if (currentCount >= runtimeAiConfig.dailyUserQuota) {
    throw new AiQuotaExceededError(
      `Daily AI assistant limit (${runtimeAiConfig.dailyUserQuota} requests/day) reached. Resets at midnight UTC.`
    );
  }
  const nextCount = currentCount + 1;
  userDailyUsage.set(userId, { dateKey: today, count: nextCount });
  return Math.max(0, runtimeAiConfig.dailyUserQuota - nextCount);
}

function makeCacheKey(prefix: string, payload: unknown): string {
  const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return `${prefix}:${hash}`;
}

function getCachedValue<T>(key: string): T | null {
  if (runtimeAiConfig.cacheTtlMs <= 0) return null;
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setCachedValue<T>(key: string, value: T): void {
  if (runtimeAiConfig.cacheTtlMs <= 0) return;
  if (responseCache.size > 400) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + runtimeAiConfig.cacheTtlMs,
  });
}

function recordUsage(log: Omit<AiUsageLog, 'id' | 'createdAt'>): void {
  resetMonthlyIfNeeded();
  metricsState.requestsTotal += 1;
  if (log.cached) {
    metricsState.cacheHits += 1;
  } else {
    metricsState.cacheMisses += 1;
  }
  if (log.fallbackUsed) {
    metricsState.fallbackCount += 1;
  }
  metricsState.totalTokens += log.totalTokens;
  metricsState.estimatedMonthlyCostUsd += log.estimatedCostUsd;

  usageLedger.unshift({
    id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    ...log,
  });
  if (usageLedger.length > 250) {
    usageLedger.length = 250;
  }
}

export function detectKenyanLanguage(text: string): PendoAiLanguageHint {
  const lower = text.toLowerCase();
  const shengMarkers = /\b(niaje|sasa|mambo|poa|fiti|form|rada|msee|dem|chali|beshte|wazi|buda|maze|kiasi|sherehe|nyama|fika|bila|manze)\b/;
  const swahiliMarkers = /\b(habari|jambo|karibu|asante|tafadhali|ndio|hapana|mapenzi|urafiki|wasifu|akaunti|usalama|msaada|nisaidie|nataka|vipi|kwenye|sana|wewe|mimi)\b/;
  if (shengMarkers.test(lower)) return 'SHENG';
  if (swahiliMarkers.test(lower)) return 'SWAHILI';
  return 'ENGLISH';
}

function buildPendoAiFallbackReply(
  message: string,
  lang: PendoAiLanguageHint,
  profileSummary?: { completionPercent?: number; missingLabels?: string[]; location?: string; vibeCircle?: string }
): string {
  const lower = message.toLowerCase();
  const isSwahili = lang === 'SWAHILI';
  const isSheng = lang === 'SHENG';

  if (lower.includes('verif') || lower.includes('ngao') || lower.includes('thibitish')) {
    return isSwahili
      ? 'Pendo Ngao huongeza alama yako ya uaminifu (0–100%). Nenda kwenye Safety Shield au Profile > Ngao Verification, piga selfie ya moja kwa moja, na uwasilishe. Ukaguzi wa mwisho hufanywa na msimamizi halisi wa Pendo — mimi kama Pendo AI siwezi kuthibitisha kitambulisho chako.'
      : isSheng
      ? 'Sasa! Kupata Ngao badge ni easy: ingia kwa Safety Shield ama Profile, chukua live selfie check yako. Team ya admin ya Pendo itakagua na kukupitisha — kumbuka mimi ni Pendo AI tu, siwezi ku-verify ID yako mwenyewe.'
      : 'To get Ngao verified on Pendo, open the Ngao Safety Shield or your Profile settings and submit a live pose selfie. Pendo Trust Scores (0–100%) combine your photo, bio, voice intro, and admin-reviewed selfie check. Note: Only Pendo human administrators can approve verification — Pendo AI never verifies identities.';
  }

  if (lower.includes('block') || lower.includes('report') || lower.includes('ripoti') || lower.includes('zuia') || lower.includes('safe') || lower.includes('usalama')) {
    return isSwahili
      ? 'Usalama wako ni kipaumbele: unaweza kumzuia (Block) au kumripoti (Report) mtumiaji yeyote kutoka kwenye Discovery au Chat Room. Ripoti hukaguliwa na timu ya Pendo. Kwa kukutana ana kwa ana, tumia Live Date Safety Check-In na utumie maeneo ya umma.'
      : isSheng
      ? 'Safety kwanza! Kama msee anakuletea pressure ama red flags, gusa Report/Block hapo kwa profile yake ama kwa chat. Block inamtoa mara moja, na admin anakagua ripoti. Mkiamua ku-link up, weka Live Date Safety Check-In na upatane public spot!'
      : 'You stay in control on Pendo: tap Report or Block on any Discovery profile or inside any Chat room. Blocking immediately hides you from each other and ends chat access; reports go to Pendo’s human moderation queue. For in-person meetups, use Pendo’s Live Date Safety Check-In and meet in public venues.';
  }

  if (lower.includes('bio') || lower.includes('profile') || lower.includes('wasifu') || lower.includes('complete')) {
    const missingHint =
      profileSummary?.missingLabels && profileSummary.missingLabels.length > 0
        ? ` Missing right now: ${profileSummary.missingLabels.slice(0, 3).join(', ')}.`
        : '';
    return isSwahili
      ? `Kuimarisha wasifu wako, ongeza picha halisi, maelezo ya maneno 20+ kuhusu mambo unayopenda, lugha unazozungumza, na Vibe Circle yako.${missingHint} Unaweza pia kutumia zana ya "AI Profile Studio" kwenye Profile Setup kurekebisha bio yako na kuona hakiki kabla ya kuhifadhi.`
      : isSheng
      ? `Form ya kufanya profile yako ivutie: weka picha safi, bio fupi yenye vibe yako (k.m. coffee dates, hiking Karura, music), lugha unazopiga, na Vibe Circle yako.${missingHint} Tumia Pendo AI Profile Studio kwa Profile Setup ikupige polish alafu u-confirm mwenyewe!`
      : `A standout Pendo profile includes a clear main photo, 2+ Kenyan interests, spoken languages, your general city, and a 20+ character bio about what you enjoy and your connection goal.${missingHint} Open Profile Setup and try AI Profile Studio to preview suggestions before saving.`;
  }

  if (lower.includes('circle') || lower.includes('vibe') || lower.includes('jamii') || lower.includes('community')) {
    return isSwahili
      ? 'Vibe Circles huunganisha Wakenya wenye malengo yanayolingana kama Serious & Marriage, Kilimani Mums, Soft Life, Sherehe Crew, Christian & Muslim Singles. Fungua kichupo cha Vibes kuona miduara iliyopendekezwa na inayoongoza.'
      : 'Pendo Vibe Circles group Kenyan adults by lifestyle and relationship goals — like Serious & Marriage, Kilimani Mums, Mama wa Harrier, Soft Life, Sherehe Crew, and Christian or Muslim Singles. Visit the Vibes tab to browse Recommended and Trending circles.';
  }

  return isSwahili
    ? 'Habari! Mimi ni Pendo AI, msaidizi wa kiotomatiki wa Pendo (si mtumiaji halisi). Naweza kukusaidia kuelewa jinsi Pendo inavyofanya kazi (bure 100%), kukamilisha wasifu wako, kupata Vibe Circles, na kujifunza zana za usalama kama Block, Report, na Live Date Check-In. Uliza chochote kwa Kiswahili, Sheng, au Kiingereza!'
    : isSheng
    ? 'Niaje! Mimi ni Pendo AI — chatbot ya kukuguide hapa Pendo (si mtu halisi). Naweza kukuchanua kuhusu kufanya profile yako iwe fire, kuchagua Vibe Circle, kutumia 100% free matches, ama kuzuia na kuripoti mtu yeyote. Niambie nikusaidie na nini leo?'
    : 'Jambo! I am Pendo AI, an automated assistant on Pendo (never a human member). Everything on Pendo is 100% free — unlimited discovery, Vibe Circles, Zawadi gifts, and Live Date Check-Ins. Ask me in English, Kiswahili, or Sheng about completing your profile, choosing connection preferences, communities, or staying safe!';
}

export async function chatWithPendoAi(params: {
  userId: string;
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  userContext?: {
    name?: string;
    location?: string;
    lookingFor?: string;
    vibeCircle?: string;
    interests?: string[];
    languages?: string[];
    completionPercent?: number;
    missingLabels?: string[];
  };
}): Promise<PendoAiChatResponse> {
  const cleanMessage = String(params.message || '').trim().slice(0, 1000);
  if (!cleanMessage) {
    throw new Error('Message cannot be empty.');
  }

  const languageDetected = detectKenyanLanguage(cleanMessage);
  const advisoryNotice =
    'AI-Generated Response · Pendo AI is an automated guide, never a human member, and cannot verify anyone’s identity.';

  if (!runtimeAiConfig.assistantEnabled) {
    const remainingDailyQuota = getRemainingDailyQuota(params.userId);
    const fallbackReply = buildPendoAiFallbackReply(cleanMessage, languageDetected, params.userContext);
    recordUsage({
      userId: params.userId,
      feature: 'PENDO_AI_CHAT',
      model: 'pendo-fallback-kb',
      cached: false,
      fallbackUsed: true,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return {
      reply: fallbackReply,
      aiGenerated: true,
      advisoryNotice: `${advisoryNotice} (Assistant temporarily paused by admin; showing verified local help.)`,
      fallbackUsed: true,
      cached: false,
      model: 'pendo-fallback-kb',
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      remainingDailyQuota,
      languageDetected,
    };
  }

  const remainingDailyQuota = consumeUserQuota(params.userId);

  const cacheKey = makeCacheKey('pendo_chat', {
    message: cleanMessage.toLowerCase(),
    location: params.userContext?.location || '',
    vibeCircle: params.userContext?.vibeCircle || '',
    completion: params.userContext?.completionPercent ?? -1,
    hasHistory: Boolean(params.history && params.history.length > 0),
    model: runtimeAiConfig.model,
  });

  if (!params.history || params.history.length === 0) {
    const cached = getCachedValue<PendoAiChatResponse>(cacheKey);
    if (cached) {
      recordUsage({
        userId: params.userId,
        feature: 'PENDO_AI_CHAT',
        model: cached.model,
        cached: true,
        fallbackUsed: cached.fallbackUsed,
        promptTokens: 0,
        candidateTokens: 0,
        totalTokens: 0,
        estimatedCostUsd: 0,
      });
      return {
        ...cached,
        cached: true,
        remainingDailyQuota,
      };
    }
  }

  const budgetExhausted = metricsState.estimatedMonthlyCostUsd >= runtimeAiConfig.monthlyBudgetUsd;
  const ai = getGeminiClient();

  if (!ai || budgetExhausted) {
    const fallbackReply = buildPendoAiFallbackReply(cleanMessage, languageDetected, params.userContext);
    recordUsage({
      userId: params.userId,
      feature: 'PENDO_AI_CHAT',
      model: 'pendo-fallback-kb',
      cached: false,
      fallbackUsed: true,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return {
      reply: fallbackReply,
      aiGenerated: true,
      advisoryNotice: budgetExhausted
        ? `${advisoryNotice} (Monthly AI budget cap reached; showing offline Kenyan guide.)`
        : `${advisoryNotice} (Live AI service unconfigured; showing verified Kenyan guide.)`,
      fallbackUsed: true,
      cached: false,
      model: 'pendo-fallback-kb',
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      remainingDailyQuota,
      languageDetected,
    };
  }

  const systemInstruction = `You are Pendo AI, the friendly multilingual assistant inside Pendo (https://www.pendo.website/), Kenya's 100% free social connection and matchmaking platform for verified adults aged 18+.

Languages: Understand and reply naturally in English, Kiswahili, Sheng, or Kenyan conversational English depending on how the user writes to you.

What you help with:
1. Explain how Pendo works (100% free forever: unlimited discovery, matches, chat, Virtual Zawadi gifts, Vibe Circles, Voice Lounges, Live Date Safety Check-Ins).
2. Help users complete their profile cleanly using real user info.
3. Explain privacy, location privacy (City-Only vs Precise), blocking, reporting, and Pendo Ngao verification (selfie review by human admin).
4. Suggest clearer profile bio phrasings and explain connection preferences (Women, Men, Everyone).
5. Recommend Pendo Vibe Circles (Serious & Marriage, Kilimani Mums, Mama wa Harrier, Ben 10, Wababa, Soft Life, Sherehe Crew, Christian Singles, Muslim Singles).

STRICT SAFETY GUARDRAILS:
- NEVER pretend to be a human user or real dating match.
- NEVER claim you have verified someone's identity or approved a Ngao badge.
- NEVER encourage unsafe meetups, sharing private home addresses/financial info with strangers, or bypassing age 18+ limits.
- Keep responses concise (under 140 words), warm, practical, and tailored to Kenya.

User profile summary (read-only context):
Name: ${params.userContext?.name || 'Member'}, City: ${params.userContext?.location || 'Kenya'}, Looking for: ${params.userContext?.lookingFor || 'Not set'}, Circle: ${params.userContext?.vibeCircle || 'Not set'}, Completion: ${params.userContext?.completionPercent ?? 'unknown'}%, Missing items: ${(params.userContext?.missingLabels || []).join(', ') || 'None'}.`;

  const historyLines = (params.history || [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'User' : 'Pendo AI'}: ${String(h.text).slice(0, 400)}`)
    .join('\n');

  const prompt = historyLines ? `${historyLines}\nUser: ${cleanMessage}` : cleanMessage;

  try {
    const response = await ai.models.generateContent({
      model: runtimeAiConfig.model,
      contents: prompt,
      config: {
        systemInstruction,
      },
    });
    const reply = (response.text || '').trim();
    if (!reply) {
      throw new Error('Empty model response');
    }
    const promptTokens = response.usageMetadata?.promptTokenCount || Math.ceil((systemInstruction.length + prompt.length) / 4);
    const candidateTokens = response.usageMetadata?.candidatesTokenCount || Math.ceil(reply.length / 4);
    const totalTokens = response.usageMetadata?.totalTokenCount || promptTokens + candidateTokens;
    const costUsd = estimateCostUsd(runtimeAiConfig.model, promptTokens, candidateTokens);

    recordUsage({
      userId: params.userId,
      feature: 'PENDO_AI_CHAT',
      model: runtimeAiConfig.model,
      cached: false,
      fallbackUsed: false,
      promptTokens,
      candidateTokens,
      totalTokens,
      estimatedCostUsd: costUsd,
    });

    const result: PendoAiChatResponse = {
      reply,
      aiGenerated: true,
      advisoryNotice,
      fallbackUsed: false,
      cached: false,
      model: runtimeAiConfig.model,
      promptTokens,
      candidateTokens,
      totalTokens,
      estimatedCostUsd: costUsd,
      remainingDailyQuota,
      languageDetected,
    };

    if (!params.history || params.history.length === 0) {
      setCachedValue(cacheKey, result);
    }
    return result;
  } catch (err) {
    console.warn('[Pendo AI Chat] Gemini error, serving fallback:', err);
    const fallbackReply = buildPendoAiFallbackReply(cleanMessage, languageDetected, params.userContext);
    recordUsage({
      userId: params.userId,
      feature: 'PENDO_AI_CHAT',
      model: 'pendo-fallback-kb',
      cached: false,
      fallbackUsed: true,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return {
      reply: fallbackReply,
      aiGenerated: true,
      advisoryNotice: `${advisoryNotice} (Live AI temporarily unreachable; showing verified Kenyan guide.)`,
      fallbackUsed: true,
      cached: false,
      model: 'pendo-fallback-kb',
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      remainingDailyQuota,
      languageDetected,
    };
  }
}

export async function assistUserProfile(params: {
  userId: string;
  mode: ProfileAssistMode;
  targetLanguage?: 'en' | 'sw';
  profile: {
    name?: string;
    location?: string;
    bio?: string;
    interests?: string[];
    languages?: string[];
    lookingFor?: string;
    vibeCircle?: string;
  };
}): Promise<ProfileAssistResult> {
  const bio = String(params.profile.bio || '').trim().slice(0, 1200);
  const interests = Array.isArray(params.profile.interests) ? params.profile.interests.slice(0, 12) : [];
  const location = String(params.profile.location || 'Kenya').trim().slice(0, 64);
  const vibeCircle = String(params.profile.vibeCircle || '').trim().slice(0, 64);
  const targetLang = params.targetLanguage === 'sw' ? 'sw' : 'en';

  const remainingDailyQuota = runtimeAiConfig.profileAssistEnabled
    ? consumeUserQuota(params.userId)
    : getRemainingDailyQuota(params.userId);

  const cacheKey = makeCacheKey('profile_assist', {
    mode: params.mode,
    targetLang,
    bio,
    interests,
    location,
    vibeCircle,
    model: runtimeAiConfig.model,
  });

  const cached = getCachedValue<ProfileAssistResult>(cacheKey);
  if (cached && runtimeAiConfig.profileAssistEnabled) {
    recordUsage({
      userId: params.userId,
      feature: 'PROFILE_ASSIST',
      model: cached.model,
      cached: true,
      fallbackUsed: cached.fallbackUsed,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return { ...cached, cached: true, remainingDailyQuota };
  }

  const buildFallback = (): ProfileAssistResult => {
    const cleanInterests = interests.length > 0 ? interests.join(', ') : 'great conversation & weekend plans';
    let previewText = bio;
    let suggestedInterests: string[] = [];
    const notes: string[] = ['Preview only — nothing changes until you click Apply Draft.'];

    if (params.mode === 'ENHANCE_BIO') {
      previewText = bio
        ? `${bio.replace(/\s+/g, ' ').trim()} Based in ${location}, enjoying ${cleanInterests}${vibeCircle ? ` (${vibeCircle})` : ''}. Looking for genuine, respectful connections.`
        : `Based in ${location} and looking for genuine, respectful connections. Enjoying ${cleanInterests}${vibeCircle ? ` in the ${vibeCircle} vibe` : ''}.`;
      notes.push('Structured strictly from the city, interests, and notes you provided.');
    } else if (params.mode === 'SUGGEST_INTERESTS') {
      const pool = ['Coffee', 'Hiking', 'Nyama Choma', 'Road Trips', 'Afrobeats', 'Tech', 'Art', 'Cooking', 'Brunch', 'Tech'];
      suggestedInterests = pool.filter((item) => !interests.includes(item)).slice(0, 4);
      previewText = bio;
      notes.push('Select any suggested hobbies below to add to your profile.');
    } else if (params.mode === 'CLARITY_GRAMMAR') {
      previewText = bio
        ? bio
            .replace(/\s+/g, ' ')
            .replace(/(^\w|[.!?]\s+\w)/g, (m) => m.toUpperCase())
            .trim()
        : `Add a few words about what you enjoy in ${location} so Pendo AI can polish grammar without inventing details.`;
      notes.push('Cleaned spacing and capitalization while keeping your exact facts.');
    } else if (params.mode === 'TRANSLATE_EN_SW') {
      if (targetLang === 'sw') {
        previewText = bio
          ? `Ninapatikana ${location}. ${bio} (Tafsiri ya rasimu — kagua kabla ya kuhifadhi.)`
          : `Nipo ${location}, napenda ${cleanInterests} na natafuta urafiki au mahusiano ya kweli.`;
      } else {
        previewText = bio
          ? `Based in ${location}. ${bio}`
          : `Based in ${location}, enjoying ${cleanInterests} and open to genuine connections.`;
      }
      notes.push(`Draft translation (${targetLang === 'sw' ? 'Kiswahili' : 'English'}) ready for your review.`);
    }

    return {
      mode: params.mode,
      originalText: bio,
      previewText,
      suggestedInterests,
      notes,
      translationLang: params.mode === 'TRANSLATE_EN_SW' ? targetLang : undefined,
      requiresUserApproval: true,
      aiGenerated: true,
      fallbackUsed: true,
      cached: false,
      model: 'pendo-fallback-kb',
      estimatedCostUsd: 0,
      remainingDailyQuota,
    };
  };

  const ai = getGeminiClient();
  const budgetExhausted = metricsState.estimatedMonthlyCostUsd >= runtimeAiConfig.monthlyBudgetUsd;
  if (!runtimeAiConfig.profileAssistEnabled || !ai || budgetExhausted) {
    const fb = buildFallback();
    recordUsage({
      userId: params.userId,
      feature: 'PROFILE_ASSIST',
      model: 'pendo-fallback-kb',
      cached: false,
      fallbackUsed: true,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return fb;
  }

  try {
    const prompt = `Assist a Pendo user in Kenya with their profile.
Mode: ${params.mode}
Target language (for TRANSLATE_EN_SW): ${targetLang === 'sw' ? 'Kiswahili (warm conversational Kenyan Swahili)' : 'English'}
User-supplied facts ONLY (NEVER invent careers, degrees, hobbies, ages, or facts not listed here):
- City: ${location}
- Existing bio: "${bio}"
- Interests: ${interests.join(', ') || 'None specified'}
- Languages: ${(params.profile.languages || []).join(', ') || 'Not specified'}
- Looking for: ${params.profile.lookingFor || 'Not specified'}
- Vibe Circle: ${vibeCircle || 'None'}

Instructions:
- For ENHANCE_BIO: Return a concise, friendly 2-sentence bio using ONLY the user's stated facts/interests.
- For CLARITY_GRAMMAR: Fix spelling, grammar, and clarity while preserving the user's voice and facts.
- For SUGGEST_INTERESTS: Suggest 4 Kenyan-relevant interest tags (e.g., Coffee, Karura Hiking, Nyama Choma, Road Trips, Afrobeats, Art, Tech, Brunch, Fine Dining, Traveling) tailored to what they already wrote, leaving previewText as their original bio.
- For TRANSLATE_EN_SW: Translate the bio naturally into ${targetLang === 'sw' ? 'Kiswahili' : 'English'} without adding new facts.`;

    const response = await ai.models.generateContent({
      model: runtimeAiConfig.model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            previewText: { type: Type.STRING },
            suggestedInterests: { type: Type.ARRAY, items: { type: Type.STRING } },
            notes: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['previewText', 'suggestedInterests', 'notes'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim() || '{}');
    const promptTokens = response.usageMetadata?.promptTokenCount || Math.ceil(prompt.length / 4);
    const candidateTokens = response.usageMetadata?.candidatesTokenCount || Math.ceil((response.text || '').length / 4);
    const totalTokens = response.usageMetadata?.totalTokenCount || promptTokens + candidateTokens;
    const costUsd = estimateCostUsd(runtimeAiConfig.model, promptTokens, candidateTokens);

    recordUsage({
      userId: params.userId,
      feature: 'PROFILE_ASSIST',
      model: runtimeAiConfig.model,
      cached: false,
      fallbackUsed: false,
      promptTokens,
      candidateTokens,
      totalTokens,
      estimatedCostUsd: costUsd,
    });

    const result: ProfileAssistResult = {
      mode: params.mode,
      originalText: bio,
      previewText: String(parsed.previewText || bio).slice(0, 1200),
      suggestedInterests: Array.isArray(parsed.suggestedInterests)
        ? parsed.suggestedInterests.map(String).slice(0, 6)
        : [],
      notes: Array.isArray(parsed.notes) && parsed.notes.length > 0
        ? parsed.notes.map(String).slice(0, 4)
        : ['Review the preview below before clicking Apply Draft.'],
      translationLang: params.mode === 'TRANSLATE_EN_SW' ? targetLang : undefined,
      requiresUserApproval: true,
      aiGenerated: true,
      fallbackUsed: false,
      cached: false,
      model: runtimeAiConfig.model,
      estimatedCostUsd: costUsd,
      remainingDailyQuota,
    };

    setCachedValue(cacheKey, result);
    return result;
  } catch (err) {
    console.warn('[Pendo Profile Assist] Gemini error, serving fallback:', err);
    const fb = buildFallback();
    recordUsage({
      userId: params.userId,
      feature: 'PROFILE_ASSIST',
      model: 'pendo-fallback-kb',
      cached: false,
      fallbackUsed: true,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return fb;
  }
}

const ALLOWED_MODERATION_SOURCES = new Set<ModerationSourceType>([
  'BIO',
  'CIRCLE_POST',
  'CIRCLE_COMMENT',
  'USER_REPORT',
  'PUBLIC_PROFILE',
]);

export async function moderateContentAdvisory(params: {
  userId: string;
  sourceType: string;
  text: string;
}): Promise<ModerationAdvisoryResult> {
  // STRICT PRIVACY GUARDRAIL: NEVER inspect private 1-on-1 DMs
  if (
    params.sourceType === 'PRIVATE_CHAT' ||
    params.sourceType === 'DIRECT_MESSAGE' ||
    !ALLOWED_MODERATION_SOURCES.has(params.sourceType as ModerationSourceType)
  ) {
    throw new ModerationPrivacyError(
      'Private 1-on-1 direct messages are strictly excluded from automated AI moderation inspection.'
    );
  }

  const content = String(params.text || '').trim().slice(0, 1500);
  if (!content) {
    return {
      flagged: false,
      severity: 'LOW',
      categories: [],
      summary: 'No content to evaluate.',
      recommendedAction: 'APPROVE',
      aiAdvisoryOnly: true,
      autoBanAllowed: false,
      fallbackUsed: true,
      model: 'pendo-safety-rules',
    };
  }

  const runHeuristic = (): ModerationAdvisoryResult => {
    const lower = content.toLowerCase();
    const categories: string[] = [];
    let severity: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';

    if (/(send\s*m-?pesa|tuma\s*pesa|cash\s*app|gift\s*card|crypto|investment\s*guaranteed|whatsapp\s*me\s*for\s*money|sugar.*rate|hookup\s*fee)/i.test(lower)) {
      categories.push('SCAM_OR_SOLICITATION');
      severity = 'HIGH';
    }
    if (/(under\s*18|16\s*years|17\s*years|high\s*school\s*student|minor)/i.test(lower)) {
      categories.push('UNDERAGE_RISK');
      severity = 'HIGH';
    }
    if (/(kill\s*you|harm\s*yourself|slur|threat|extort|leak\s*your\s*nudes|blackmail)/i.test(lower)) {
      categories.push('HARASSMENT_OR_THREAT');
      severity = 'HIGH';
    }
    if (/(escort|massage\s*special|paid\s*company|explicit\s*service)/i.test(lower)) {
      categories.push('COMMERCIAL_SOLICITATION');
      if (severity === 'LOW') severity = 'MEDIUM';
    }

    const flagged = categories.length > 0;
    return {
      flagged,
      severity,
      categories,
      summary: flagged
        ? `Advisory safety screen detected potential ${categories.join(', ').toLowerCase().replace(/_/g, ' ')}. Requires human admin review.`
        : 'No policy issues detected by advisory safety rules.',
      recommendedAction: severity === 'HIGH' ? 'ESCALATE_HUMAN' : flagged ? 'REVIEW' : 'APPROVE',
      aiAdvisoryOnly: true,
      autoBanAllowed: false,
      fallbackUsed: true,
      model: 'pendo-safety-rules',
    };
  };

  const heuristic = runHeuristic();
  if (!runtimeAiConfig.advisoryModerationEnabled) {
    return heuristic;
  }

  const cacheKey = makeCacheKey('mod_advisory', {
    sourceType: params.sourceType,
    content: content.toLowerCase(),
    model: runtimeAiConfig.model,
  });
  const cached = getCachedValue<ModerationAdvisoryResult>(cacheKey);
  if (cached) {
    recordUsage({
      userId: params.userId,
      feature: 'MODERATION_ADVISORY',
      model: cached.model,
      cached: true,
      fallbackUsed: cached.fallbackUsed,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return cached;
  }

  const ai = getGeminiClient();
  const budgetExhausted = metricsState.estimatedMonthlyCostUsd >= runtimeAiConfig.monthlyBudgetUsd;
  if (!ai || budgetExhausted) {
    recordUsage({
      userId: params.userId,
      feature: 'MODERATION_ADVISORY',
      model: 'pendo-safety-rules',
      cached: false,
      fallbackUsed: true,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return heuristic;
  }

  try {
    const prompt = `You are an ADVISORY moderation classifier for Pendo (Kenya 18+ social dating platform).
Evaluate ONLY public content (${params.sourceType}) for clear policy risks:
- SCAM_OR_SOLICITATION (M-Pesa fraud, upfront fees, financial extortion)
- HARASSMENT_OR_THREAT (hate speech, doxxing, blackmail, violent threats)
- UNDERAGE_RISK (any indication of <18 minor)
- IMPERSONATION_OR_SPAM

Friendly Kiswahili/Sheng dating banter (e.g. "Mambo", "Niaje", "Tupige kahawa Kilimani") is SAFE and must NOT be flagged.
You provide an advisory flag ONLY — human admins make every decision and users can appeal.

Content:
"""${content}"""`;

    const response = await ai.models.generateContent({
      model: runtimeAiConfig.model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            flagged: { type: Type.BOOLEAN },
            severity: { type: Type.STRING, enum: ['LOW', 'MEDIUM', 'HIGH'] },
            categories: { type: Type.ARRAY, items: { type: Type.STRING } },
            summary: { type: Type.STRING },
            recommendedAction: { type: Type.STRING, enum: ['APPROVE', 'REVIEW', 'ESCALATE_HUMAN'] },
          },
          required: ['flagged', 'severity', 'categories', 'summary', 'recommendedAction'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim() || '{}');
    const promptTokens = response.usageMetadata?.promptTokenCount || Math.ceil(prompt.length / 4);
    const candidateTokens = response.usageMetadata?.candidatesTokenCount || Math.ceil((response.text || '').length / 4);
    const totalTokens = response.usageMetadata?.totalTokenCount || promptTokens + candidateTokens;
    const costUsd = estimateCostUsd(runtimeAiConfig.model, promptTokens, candidateTokens);

    recordUsage({
      userId: params.userId,
      feature: 'MODERATION_ADVISORY',
      model: runtimeAiConfig.model,
      cached: false,
      fallbackUsed: false,
      promptTokens,
      candidateTokens,
      totalTokens,
      estimatedCostUsd: costUsd,
    });

    const combinedFlagged = Boolean(parsed.flagged) || heuristic.flagged;
    const result: ModerationAdvisoryResult = {
      flagged: combinedFlagged,
      severity:
        heuristic.severity === 'HIGH' || parsed.severity === 'HIGH'
          ? 'HIGH'
          : parsed.severity === 'MEDIUM' || heuristic.severity === 'MEDIUM'
          ? 'MEDIUM'
          : 'LOW',
      categories: Array.from(
        new Set([...(Array.isArray(parsed.categories) ? parsed.categories.map(String) : []), ...heuristic.categories])
      ).slice(0, 6),
      summary: String(parsed.summary || heuristic.summary).slice(0, 400),
      recommendedAction:
        heuristic.recommendedAction === 'ESCALATE_HUMAN' || parsed.recommendedAction === 'ESCALATE_HUMAN'
          ? 'ESCALATE_HUMAN'
          : combinedFlagged
          ? 'REVIEW'
          : 'APPROVE',
      aiAdvisoryOnly: true,
      autoBanAllowed: false,
      fallbackUsed: false,
      model: runtimeAiConfig.model,
    };

    setCachedValue(cacheKey, result);
    return result;
  } catch (err) {
    console.warn('[Pendo Advisory Moderation] Gemini error, falling back to rules:', err);
    recordUsage({
      userId: params.userId,
      feature: 'MODERATION_ADVISORY',
      model: 'pendo-safety-rules',
      cached: false,
      fallbackUsed: true,
      promptTokens: 0,
      candidateTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    });
    return heuristic;
  }
}
