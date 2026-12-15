import type { Request, Response, NextFunction } from 'express';
import type { ReportReason, SafetyCheckin, SupportTicket, UserReport } from '../../types.ts';

export const ALLOWED_EXACT_ORIGINS = new Set([
  'https://www.pendo.website',
  'https://pendo.website',
  'https://pendo-kenyan-dating-app.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

const VERCEL_PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;
const AI_STUDIO_PREVIEW_ORIGIN_RE = /^https:\/\/ais-(dev|pre)-[a-z0-9-]+-[0-9]+\.[a-z0-9-]+\.run\.app$/i;
const LOCAL_DEV_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/i;

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  if (VERCEL_PREVIEW_ORIGIN_RE.test(origin)) return true;
  if (AI_STUDIO_PREVIEW_ORIGIN_RE.test(origin)) return true;
  if (process.env.NODE_ENV !== 'production' && LOCAL_DEV_ORIGIN_RE.test(origin)) return true;
  return false;
}

export function applyStrictCorsHeaders(req: Request, res: Response): boolean {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  res.setHeader('Vary', 'Origin');

  if (origin) {
    if (isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With, Content-Type, Authorization');
    } else if (req.method === 'OPTIONS') {
      res.status(403).json({ error: 'Origin not allowed by CORS policy' });
      return true;
    }
  } else {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With, Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return true;
  }

  return false;
}

export const ALLOWED_GEMINI_ACTIONS = new Set<string>([
  'generateHoroscope',
  'enhanceBio',
  'generateGroupDescription',
  'generateVenueVibe',
  'generateIcebreaker',
  'analyzeCompatibility',
  'generateDateIdeas',
  'findHangoutSpots',
  'findRealtimeEvents',
  'generateGroupImage',
  'generateSpeech',
  'explainMessage',
  'verifyPhotoGesture',
  'generateVidDateThemePlan',
  'generateLiveIcebreakerQuestion',
  'generateAuntieShoshAdvice',
  'generateVoiceCoachResponse',
  'geocodeCity',
  'translateShengSlang',
  'evaluateShengRizz',
  'evaluateRedFlags',
  'generateFareShieldContract',
]);

export function validateGeminiRequestBody(body: unknown): {
  ok: true;
  action: string;
  args: unknown[];
} | {
  ok: false;
  status: number;
  error: string;
} {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Invalid request body.' };
  }
  const { action, args = [] } = body as { action?: unknown; args?: unknown };
  if (typeof action !== 'string' || !ALLOWED_GEMINI_ACTIONS.has(action)) {
    return { ok: false, status: 400, error: `Unknown or unsupported action: ${String(action || '')}` };
  }
  if (!Array.isArray(args)) {
    return { ok: false, status: 400, error: 'Invalid arguments: expected an array.' };
  }
  if (args.length > 6) {
    return { ok: false, status: 400, error: 'Too many arguments supplied.' };
  }
  const maxSerializedBytes = action === 'verifyPhotoGesture' ? 7_000_000 : 120_000;
  try {
    const size = Buffer.byteLength(JSON.stringify(args), 'utf8');
    if (size > maxSerializedBytes) {
      return { ok: false, status: 413, error: 'Payload exceeds allowed limit.' };
    }
  } catch {
    return { ok: false, status: 400, error: 'Arguments could not be serialized.' };
  }
  return { ok: true, action, args };
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number; label: string }) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const ipHeader = req.headers['x-forwarded-for'];
    const clientIp =
      (Array.isArray(ipHeader) ? ipHeader[0] : typeof ipHeader === 'string' ? ipHeader.split(',')[0] : req.ip) ||
      'unknown';
    const key = clientIp.trim().slice(0, 96);
    const now = Date.now();
    const windowStart = now - options.windowMs;

    const recent = (hits.get(key) || []).filter((ts) => ts > windowStart);
    if (recent.length >= options.maxRequests) {
      const oldest = recent[0] || now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: `Rate limit exceeded for ${options.label}. Please wait ${retryAfterSeconds}s and try again.`,
      });
    }

    recent.push(now);
    hits.set(key, recent);

    if (hits.size > 5000) {
      const oldestKey = hits.keys().next().value;
      if (oldestKey) hits.delete(oldestKey);
    }

    next();
  };
}

export function parseAdultAge(rawAge: unknown): { ok: true; age: number } | { ok: false; status: number; error: string } {
  if (rawAge === undefined || rawAge === null || rawAge === '') {
    return {
      ok: false,
      status: 403,
      error: 'Strict 18+ age verification is required to RSVP for Pendo Vibe Meetups.',
    };
  }
  const parsed = Number(rawAge);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 18 || parsed > 99) {
    return {
      ok: false,
      status: 403,
      error: 'Pendo Vibe Meetups are strictly limited to verified adults aged 18+.',
    };
  }
  return { ok: true, age: parsed };
}

export function validateSafetyCheckinPayload(body: unknown): {
  ok: true;
  checkin: SafetyCheckin;
} | {
  ok: false;
  status: number;
  error: string;
} {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Invalid safety check-in payload.' };
  }
  const b = body as Record<string, unknown>;
  const venueName = String(b.venueName || '').trim().slice(0, 140);
  const emergencyContactName = String(b.emergencyContactName || '').trim().slice(0, 100);
  const emergencyContactPhone = String(b.emergencyContactPhone || '').trim().slice(0, 30);

  if (!venueName || !emergencyContactName || emergencyContactPhone.length < 6) {
    return {
      ok: false,
      status: 400,
      error: 'venueName, emergencyContactName, and a valid emergencyContactPhone are required.',
    };
  }

  const now = Date.now();
  const idRaw = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `chk_${now}`;
  const checkin: SafetyCheckin = {
    id: idRaw,
    userId: String(b.userId || 'guest_user').trim().slice(0, 128),
    userName: String(b.userName || 'Pendo Member').trim().slice(0, 80),
    matchId: b.matchId ? String(b.matchId).trim().slice(0, 128) : undefined,
    matchName: String(b.matchName || 'Match').trim().slice(0, 80),
    venueName,
    city: String(b.city || 'Nairobi').trim().slice(0, 80),
    emergencyContactName,
    emergencyContactPhone,
    status: 'ACTIVE',
    createdAt: Number(b.createdAt) || now,
    checkInBy: Number(b.checkInBy) || now + 2 * 60 * 60 * 1000,
  };
  return { ok: true, checkin };
}

const VALID_REPORT_REASONS = new Set<ReportReason>([
  'HARASSMENT',
  'FAKE_PROFILE',
  'UNDERAGE_SUSPECTED',
  'SCAM_OR_SOLICITATION',
  'INAPPROPRIATE_CONTENT',
  'OTHER',
]);

export const VALID_REPORT_STATUSES = new Set<UserReport['status']>(['OPEN', 'RESOLVED', 'DISMISSED']);

export function validateReportPayload(body: unknown): {
  ok: true;
  report: Omit<UserReport, 'id' | 'status' | 'createdAt'>;
} | {
  ok: false;
  status: number;
  error: string;
} {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Invalid report payload.' };
  }
  const b = body as Record<string, unknown>;
  const targetUserId = String(b.targetUserId || '').trim().slice(0, 128);
  const targetUserName = String(b.targetUserName || '').trim().slice(0, 80);
  const reason = String(b.reason || '') as ReportReason;
  const details = String(b.details || '').trim().slice(0, 800);
  const reporterId = String(b.reporterId || 'guest_user').trim().slice(0, 128);
  const reporterName = String(b.reporterName || 'Pendo Member').trim().slice(0, 80);

  if (!targetUserId || !targetUserName) {
    return { ok: false, status: 400, error: 'targetUserId and targetUserName are required.' };
  }
  if (!VALID_REPORT_REASONS.has(reason)) {
    return { ok: false, status: 400, error: 'Invalid report reason.' };
  }

  return {
    ok: true,
    report: {
      reporterId,
      reporterName,
      targetUserId,
      targetUserName,
      reason,
      details,
    },
  };
}

const VALID_SUPPORT_CATEGORIES = new Set<SupportTicket['category']>([
  'ACCOUNT',
  'SAFETY',
  'VERIFICATION',
  'BUG',
  'FEEDBACK',
]);

export const VALID_SUPPORT_STATUSES = new Set<SupportTicket['status']>(['OPEN', 'IN_PROGRESS', 'RESOLVED']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateSupportPayload(body: unknown): {
  ok: true;
  ticket: Omit<SupportTicket, 'id' | 'status' | 'createdAt'>;
} | {
  ok: false;
  status: number;
  error: string;
} {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Invalid support request payload.' };
  }
  const b = body as Record<string, unknown>;
  const email = String(b.email || '').trim().slice(0, 160);
  const category = String(b.category || 'ACCOUNT') as SupportTicket['category'];
  const subject = String(b.subject || '').trim().slice(0, 120);
  const message = String(b.message || '').trim().slice(0, 1500);
  const userId = String(b.userId || 'guest_user').trim().slice(0, 128);

  if (!EMAIL_RE.test(email)) {
    return { ok: false, status: 400, error: 'Please provide a valid email address.' };
  }
  if (!VALID_SUPPORT_CATEGORIES.has(category)) {
    return { ok: false, status: 400, error: 'Invalid support category.' };
  }
  if (subject.length < 2) {
    return { ok: false, status: 400, error: 'Subject is required.' };
  }
  if (message.length < 10) {
    return { ok: false, status: 400, error: 'Message must be at least 10 characters.' };
  }

  return {
    ok: true,
    ticket: {
      userId,
      email,
      category,
      subject,
      message,
    },
  };
}
