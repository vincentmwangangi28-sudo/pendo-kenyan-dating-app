import express from 'express';
import { requireAuth, requireVincentAdmin, type AuthRequest } from '../middleware/auth.ts';
import { createRateLimiter } from '../lib/backendSecurity.ts';
import {
  AiQuotaExceededError,
  ModerationPrivacyError,
  assistUserProfile,
  chatWithPendoAi,
  getAiConfig,
  getAiMetricsSummary,
  listRecentAiUsageLogs,
  moderateContentAdvisory,
  updateAiConfig,
} from '../lib/stage3AiService.ts';
import {
  ALL_SCHEDULED_JOBS,
  buildAnalyticsCsv,
  dispatchTrackedNotification,
  getBackupManifestReport,
  getDetailedSystemHealth,
  getServerAnalyticsSummary,
  listJobExecutions,
  listNotificationDeliveries,
  retryFailedNotificationDeliveries,
  runScheduledJob,
} from '../lib/stage3JobsService.ts';
import type {
  AnalyticsDateRange,
  JobName,
  NotificationDeliveryRecord,
  ProfileAssistMode,
} from '../../types.ts';

const VALID_ASSIST_MODES = new Set<ProfileAssistMode>([
  'ENHANCE_BIO',
  'SUGGEST_INTERESTS',
  'CLARITY_GRAMMAR',
  'TRANSLATE_EN_SW',
]);

const VALID_JOB_NAMES = new Set<JobName>(ALL_SCHEDULED_JOBS.map((j) => j.jobName));

function verifyCronSecretOrAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = String(req.headers.authorization || '');
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    next();
    return;
  }
  // Fallback to verified Vincent Admin token when CRON_SECRET isn't presented
  requireVincentAdmin(req as AuthRequest, res, next);
}

export function createStage3Router(): express.Router {
  const router = express.Router();
  const aiBurstLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, label: 'Pendo AI' });

  // ============================================================================
  // MODULE 1, 4, 5, 11: AI ASSISTANT, PROFILE ASSIST & ADVISORY MODERATION
  // ============================================================================

  router.post('/api/ai/pendo-chat', aiBurstLimiter, requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: 'Unauthorized' });
      const { message, history, userContext } = req.body || {};
      if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ error: 'A non-empty message is required.' });
      }
      const result = await chatWithPendoAi({
        userId: uid,
        message: message.slice(0, 1000),
        history: Array.isArray(history) ? history.slice(-6) : undefined,
        userContext: userContext && typeof userContext === 'object' ? userContext : undefined,
      });
      return res.json(result);
    } catch (err: any) {
      if (err instanceof AiQuotaExceededError) {
        return res.status(429).json({ error: err.message });
      }
      return res.status(500).json({ error: err?.message || 'Unable to process Pendo AI request.' });
    }
  });

  router.post('/api/ai/profile-assist', aiBurstLimiter, requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: 'Unauthorized' });
      const { mode, targetLanguage, profile } = req.body || {};
      if (!VALID_ASSIST_MODES.has(mode)) {
        return res.status(400).json({ error: 'Invalid profile assist mode.' });
      }
      const result = await assistUserProfile({
        userId: uid,
        mode,
        targetLanguage: targetLanguage === 'sw' ? 'sw' : 'en',
        profile: profile && typeof profile === 'object' ? profile : {},
      });
      return res.json(result);
    } catch (err: any) {
      if (err instanceof AiQuotaExceededError) {
        return res.status(429).json({ error: err.message });
      }
      return res.status(500).json({ error: err?.message || 'Unable to generate profile assistance.' });
    }
  });

  router.post('/api/ai/moderate', aiBurstLimiter, requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: 'Unauthorized' });
      const { sourceType, text } = req.body || {};
      if (typeof sourceType !== 'string' || typeof text !== 'string') {
        return res.status(400).json({ error: 'sourceType and text are required.' });
      }
      const result = await moderateContentAdvisory({
        userId: uid,
        sourceType,
        text,
      });
      return res.json(result);
    } catch (err: any) {
      if (err instanceof ModerationPrivacyError) {
        return res.status(403).json({ error: err.message });
      }
      return res.status(500).json({ error: err?.message || 'Unable to evaluate content advisory.' });
    }
  });

  router.get('/api/ai/config', requireAuth, (_req: AuthRequest, res) => {
    return res.json({ config: getAiConfig() });
  });

  router.post('/api/ai/config', requireVincentAdmin, (req: AuthRequest, res) => {
    const updated = updateAiConfig(req.body || {}, req.user?.email || 'vincentmwangangi28@gmail.com');
    return res.json({ success: true, config: updated });
  });

  router.get('/api/ai/metrics', requireVincentAdmin, (_req: AuthRequest, res) => {
    return res.json({
      config: getAiConfig(),
      metrics: getAiMetricsSummary(),
      recentLogs: listRecentAiUsageLogs(30),
    });
  });

  // ============================================================================
  // MODULE 6: NOTIFICATION DELIVERY TRACKING & RETRIES
  // ============================================================================

  router.post('/api/notifications/dispatch', requireAuth, async (req: AuthRequest, res) => {
    const { userId, category, title, body, channel, recipientEmail, dedupeKey, targetId } = req.body || {};
    if (!userId || !title || !body) {
      return res.status(400).json({ error: 'userId, title, and body are required.' });
    }
    if (String(userId) !== req.user?.uid && req.user?.email?.toLowerCase() !== 'vincentmwangangi28@gmail.com') {
      // Allow cross-user in-app notifications only for social event types
      if (!['MATCH', 'MESSAGE', 'LIKE', 'ZAWADI'].includes(String(category))) {
        return res.status(403).json({ error: 'Forbidden: cannot dispatch system notifications for another user.' });
      }
    }
    const delivery = await dispatchTrackedNotification({
      userId: String(userId),
      category: category || 'ACCOUNT',
      title: String(title),
      body: String(body),
      channel: channel === 'EMAIL' || channel === 'PUSH' ? channel : 'IN_APP',
      recipientEmail: typeof recipientEmail === 'string' ? recipientEmail : undefined,
      dedupeKey: typeof dedupeKey === 'string' ? dedupeKey : undefined,
      targetId: typeof targetId === 'string' ? targetId : undefined,
    });
    return res.json({ success: true, delivery });
  });

  router.get('/api/notifications/deliveries', requireVincentAdmin, (req: AuthRequest, res) => {
    const status = typeof req.query.status === 'string' ? (req.query.status as NotificationDeliveryRecord['status']) : undefined;
    return res.json({ deliveries: listNotificationDeliveries(status) });
  });

  router.post('/api/notifications/retry', requireVincentAdmin, async (_req: AuthRequest, res) => {
    const summary = await retryFailedNotificationDeliveries();
    return res.json({ success: true, ...summary, deliveries: listNotificationDeliveries() });
  });

  // ============================================================================
  // MODULE 7: AUTONOMOUS BACKGROUND JOBS & VERCEL CRON HANDLERS
  // ============================================================================

  router.get('/api/jobs', requireVincentAdmin, (_req: AuthRequest, res) => {
    return res.json({
      jobs: ALL_SCHEDULED_JOBS,
      executions: listJobExecutions(40),
    });
  });

  router.post('/api/jobs/run', requireVincentAdmin, async (req: AuthRequest, res) => {
    const jobName = String(req.body?.jobName || '') as JobName;
    if (!VALID_JOB_NAMES.has(jobName)) {
      return res.status(400).json({ error: 'Unknown scheduled job name.' });
    }
    const force = req.body?.force !== false;
    const execution = await runScheduledJob(jobName, {
      trigger: 'ADMIN_MANUAL',
      force,
    });
    return res.json({ success: execution.status !== 'FAILED', execution });
  });

  router.all('/api/cron/daily', verifyCronSecretOrAdmin, async (_req, res) => {
    const results = [];
    for (const def of ALL_SCHEDULED_JOBS) {
      results.push(await runScheduledJob(def.jobName, { trigger: 'SCHEDULED_CRON', force: false }));
    }
    return res.json({
      success: true,
      ranCount: results.length,
      executions: results,
    });
  });

  router.post('/api/cron/expired-stories', verifyCronSecretOrAdmin, async (_req, res) => {
    const execution = await runScheduledJob('EPHEMERAL_VOICE_ROOM_CLEANUP', {
      trigger: 'SCHEDULED_CRON',
      force: true,
    });
    return res.json({
      success: execution.status !== 'FAILED',
      cleanupType: 'EXPIRED_STORIES_AND_EPHEMERAL_ROOMS',
      ttlHours: 24,
      execution,
    });
  });

  router.post('/api/cron/:jobName', verifyCronSecretOrAdmin, async (req, res) => {
    const jobName = String(req.params.jobName || '').toUpperCase() as JobName;
    if (!VALID_JOB_NAMES.has(jobName)) {
      return res.status(400).json({ error: `Unknown cron job: ${jobName}` });
    }
    const execution = await runScheduledJob(jobName, {
      trigger: 'SCHEDULED_CRON',
      force: Boolean(req.body?.force),
    });
    return res.json({ success: execution.status !== 'FAILED', execution });
  });

  // ============================================================================
  // MODULE 9 & 10: ADMIN ANALYTICS, CSV EXPORT & SYSTEM HEALTH MONITORING
  // ============================================================================

  router.get('/api/analytics/summary', requireVincentAdmin, async (req: AuthRequest, res) => {
    const periodRaw = String(req.query.period || 'DAILY').toUpperCase();
    const period = periodRaw === 'WEEKLY' || periodRaw === 'MONTHLY' ? periodRaw : 'DAILY';
    const rangeRaw = String(req.query.dateRange || '').toLowerCase();
    const dateRange: AnalyticsDateRange | undefined =
      rangeRaw === '7d' || rangeRaw === '30d' || rangeRaw === '90d' ? rangeRaw : undefined;
    const country = typeof req.query.country === 'string' && req.query.country.trim()
      ? req.query.country.trim().slice(0, 64)
      : 'ALL';
    const report = await getServerAnalyticsSummary(period, dateRange, country);
    return res.json(report);
  });

  router.get('/api/analytics/export.csv', requireVincentAdmin, async (req: AuthRequest, res) => {
    const periodRaw = String(req.query.period || 'MONTHLY').toUpperCase();
    const period = periodRaw === 'DAILY' || periodRaw === 'WEEKLY' ? periodRaw : 'MONTHLY';
    const rangeRaw = String(req.query.dateRange || '').toLowerCase();
    const dateRange: AnalyticsDateRange | undefined =
      rangeRaw === '7d' || rangeRaw === '30d' || rangeRaw === '90d' ? rangeRaw : undefined;
    const country = typeof req.query.country === 'string' && req.query.country.trim()
      ? req.query.country.trim().slice(0, 64)
      : 'ALL';
    const report = await getServerAnalyticsSummary(period, dateRange, country);
    const csv = buildAnalyticsCsv(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="pendo-analytics-${report.latest.dateKey}.csv"`);
    return res.send(csv);
  });

  router.get('/api/health/detailed', requireVincentAdmin, async (_req: AuthRequest, res) => {
    const report = await getDetailedSystemHealth();
    return res.json(report);
  });

  router.get('/api/admin/backup-manifest', requireVincentAdmin, (_req: AuthRequest, res) => {
    const manifest = getBackupManifestReport();
    return res.json(manifest);
  });

  return router;
}
