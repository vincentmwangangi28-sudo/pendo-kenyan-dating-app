import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import {
  AiQuotaExceededError,
  ModerationPrivacyError,
  assistUserProfile,
  chatWithPendoAi,
  clearAiRuntimeForTests,
  detectKenyanLanguage,
  estimateCostUsd,
  getAiConfig,
  getAiMetricsSummary,
  listRecentAiUsageLogs,
  moderateContentAdvisory,
  setGeminiClientOverrideForTests,
  updateAiConfig,
} from '../src/lib/stage3AiService.ts';
import {
  ALL_SCHEDULED_JOBS,
  buildAnalyticsCsv,
  clearJobsRuntimeForTests,
  dispatchTrackedNotification,
  getDetailedSystemHealth,
  getServerAnalyticsSummary,
  listJobExecutions,
  listNotificationDeliveries,
  retryFailedNotificationDeliveries,
  runScheduledJob,
  seedFailedDeliveryForTest,
} from '../src/lib/stage3JobsService.ts';
import {
  DEFAULT_RECOMMENDATION_WEIGHTS,
  rankCommunitiesWithExplanations,
  scoreAndRankProfiles,
} from '../src/lib/smartRecommendations.ts';
import { createStage3Router } from '../src/routes/stage3Router.ts';
import type { CircleCommunity, MatchProfile, UserProfile } from '../types.ts';

function resetAllStage3Runtime() {
  setGeminiClientOverrideForTests(null);
  clearAiRuntimeForTests();
  clearJobsRuntimeForTests();
  updateAiConfig({
    model: 'gemini-4-hydrogen',
    dailyUserQuota: 30,
    monthlyBudgetUsd: 25,
    cacheTtlMs: 300_000,
    assistantEnabled: true,
    profileAssistEnabled: true,
    advisoryModerationEnabled: true,
  });
}

test('Module 1: Pendo AI multilingual EN/Kiswahili/Sheng detection, guardrails, fallback, and quota enforcement', async () => {
  resetAllStage3Runtime();
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    assert.equal(detectKenyanLanguage('Niaje mambo vipi buda, form ni gani?'), 'SHENG');
    assert.equal(detectKenyanLanguage('Habari ya asubuhi, tafadhali nisaidie kuhusu usalama.'), 'SWAHILI');
    assert.equal(detectKenyanLanguage('How does Ngao verification work?'), 'ENGLISH');

    const shengReply = await chatWithPendoAi({
      userId: 'u_sheng',
      message: 'Niaje! How do I get Ngao verification?',
      userContext: { name: 'Amani', location: 'Nairobi', completionPercent: 60 },
    });
    assert.equal(shengReply.aiGenerated, true);
    assert.equal(shengReply.fallbackUsed, true);
    assert.match(shengReply.reply.toLowerCase(), /ngao|selfie|admin|pendo ai/);

    const swReply = await chatWithPendoAi({
      userId: 'u_sw',
      message: 'Habari, nisaidie kuelewa usalama na block.',
    });
    assert.equal(swReply.languageDetected, 'SWAHILI');
    assert.match(swReply.reply.toLowerCase(), /zuia|ripoti|usalama/);

    // Enforce daily quota cap cleanly
    updateAiConfig({ dailyUserQuota: 2 });
    await chatWithPendoAi({ userId: 'u_quota', message: 'First question about circles' });
    await chatWithPendoAi({ userId: 'u_quota', message: 'Second question about bio' });
    await assert.rejects(
      () => chatWithPendoAi({ userId: 'u_quota', message: 'Third question exceeding quota' }),
      (err: unknown) => err instanceof AiQuotaExceededError && err.status === 429
    );
  } finally {
    if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
  }
});

test('Module 11: AI cost estimation, TTL caching hit rate, usage logs, and budget cap switch', async () => {
  resetAllStage3Runtime();
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const costHydrogen = estimateCostUsd('gemini-4-hydrogen', 1000, 500);
    const costFlashLite = estimateCostUsd('gemini-3.5-flash-lite', 1000, 500);
    assert.ok(costHydrogen > costFlashLite);

    let modelCallCount = 0;
    setGeminiClientOverrideForTests({
      models: {
        generateContent: async () => {
          modelCallCount += 1;
          return {
            text: 'Niaje! Pendo Vibe Circles connect verified 18+ Kenyans safely by lifestyle.',
            usageMetadata: {
              promptTokenCount: 2_000_000,
              candidatesTokenCount: 2_000_000,
              totalTokenCount: 4_000_000,
            },
          } as any;
        },
      } as any,
    });

    updateAiConfig({ monthlyBudgetUsd: 1 });
    const first = await chatWithPendoAi({
      userId: 'u_cache_1',
      message: 'Explain Vibe Circles please',
      userContext: { location: 'Nairobi', vibeCircle: 'Soft Life', completionPercent: 80 },
    });
    assert.equal(first.cached, false);
    assert.equal(first.fallbackUsed, false);
    assert.equal(first.totalTokens, 4_000_000);
    assert.ok(first.estimatedCostUsd > 1);
    assert.equal(modelCallCount, 1);

    const second = await chatWithPendoAi({
      userId: 'u_cache_2',
      message: 'Explain Vibe Circles please',
      userContext: { location: 'Nairobi', vibeCircle: 'Soft Life', completionPercent: 80 },
    });
    assert.equal(second.cached, true);
    assert.equal(modelCallCount, 1);

    const metrics = getAiMetricsSummary();
    assert.equal(metrics.requestsTotal, 2);
    assert.equal(metrics.cacheHits, 1);
    assert.equal(metrics.cacheMisses, 1);
    assert.equal(metrics.cacheHitRatePercent, 50);
    assert.equal(metrics.totalTokens, 4_000_000);
    assert.equal(listRecentAiUsageLogs(10).length, 2);

    // Exhausted $1 budget automatically routes new uncached queries to local fallback without calling Gemini
    const overBudgetReply = await chatWithPendoAi({
      userId: 'u_cache_3',
      message: 'Tell me about Pendo safety check-in',
    });
    assert.equal(overBudgetReply.fallbackUsed, true);
    assert.equal(modelCallCount, 1);

    const cfg = getAiConfig();
    assert.equal(cfg.model, 'gemini-4-hydrogen');
  } finally {
    setGeminiClientOverrideForTests(null);
    if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
  }
});

test('Module 4: Profile AI Studio supports all 4 modes with mandatory preview and explicit approval', async () => {
  resetAllStage3Runtime();
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const profile = {
      name: 'Wanjiku',
      location: 'Nairobi',
      bio: 'coffee lover and weekend hiker.',
      interests: ['Coffee', 'Hiking'],
      vibeCircle: 'Serious & Marriage',
    };

    const modes = ['ENHANCE_BIO', 'CLARITY_GRAMMAR', 'TRANSLATE_EN_SW', 'SUGGEST_INTERESTS'] as const;
    for (const mode of modes) {
      const res = await assistUserProfile({
        userId: `u_prof_${mode}`,
        mode,
        targetLanguage: 'sw',
        profile,
      });
      assert.equal(res.requiresUserApproval, true);
      assert.equal(res.aiGenerated, true);
      assert.equal(res.mode, mode);
      assert.ok(res.notes.length >= 1);
      if (mode === 'SUGGEST_INTERESTS') {
        assert.ok(res.suggestedInterests.length > 0);
        assert.equal(res.previewText, profile.bio);
      } else {
        assert.ok(res.previewText.length > 0);
      }
    }
  } finally {
    if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
  }
});

test('Module 5: AI moderation is advisory-only and strictly excludes private 1-on-1 DMs', async () => {
  resetAllStage3Runtime();
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    await assert.rejects(
      () =>
        moderateContentAdvisory({
          userId: 'u_mod_dm',
          sourceType: 'PRIVATE_CHAT',
          text: 'Private dinner plans tonight',
        }),
      (err: unknown) => err instanceof ModerationPrivacyError && err.status === 403
    );

    await assert.rejects(
      () =>
        moderateContentAdvisory({
          userId: 'u_mod_dm2',
          sourceType: 'DIRECT_MESSAGE',
          text: 'Hey',
        }),
      (err: unknown) => err instanceof ModerationPrivacyError && err.status === 403
    );

    const scamResult = await moderateContentAdvisory({
      userId: 'u_mod_pub',
      sourceType: 'CIRCLE_POST',
      text: 'Send M-Pesa deposit first for guaranteed investment returns',
    });
    assert.equal(scamResult.flagged, true);
    assert.equal(scamResult.severity, 'HIGH');
    assert.equal(scamResult.aiAdvisoryOnly, true);
    assert.equal(scamResult.autoBanAllowed, false);
    assert.equal(scamResult.recommendedAction, 'ESCALATE_HUMAN');

    const friendlySheng = await moderateContentAdvisory({
      userId: 'u_mod_clean',
      sourceType: 'BIO',
      text: 'Mambo! Tupige kahawa Kilimani weekend hii.',
    });
    assert.equal(friendlySheng.flagged, false);
    assert.equal(friendlySheng.autoBanAllowed, false);
  } finally {
    if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
  }
});

test('Module 2: Smart profile recommendation exclusions, explainable factors, weights, and cooldown ordering', () => {
  const viewer: Partial<UserProfile> = {
    uid: 'viewer_1',
    location: 'Nairobi',
    lookingFor: 'Women',
    interests: ['Coffee', 'Hiking', 'Afrobeats'],
    languages: ['English', 'Kiswahili'],
    blockedUserIds: ['blocked_1'],
  };

  const baseProfile = (id: string, overrides: Partial<MatchProfile> & Record<string, unknown> = {}): MatchProfile => ({
    id,
    name: `Member ${id}`,
    age: 26,
    gender: 'Female',
    location: 'Nairobi',
    lookingFor: 'Men',
    bio: 'Love hiking Karura and Sunday brunch in Nairobi.',
    interests: ['Coffee', 'Hiking'],
    languages: ['English', 'Kiswahili'],
    photoUrl: 'https://example.com/p.jpg',
    distance: 5,
    vibeCircle: 'Soft Life',
    isVerified: true,
    trustScore: 90,
    ...overrides,
  });

  const candidates = [
    baseProfile('viewer_1'),
    baseProfile('blocked_1'),
    baseProfile('minor_1', { age: 17 }),
    baseProfile('suspended_1', { suspended: true }),
    baseProfile('deactivated_1', { accountStatus: 'DEACTIVATED' }),
    baseProfile('hidden_1', { isDiscoverable: false }),
    baseProfile('top_match', { name: 'Zuri', interests: ['Coffee', 'Hiking', 'Afrobeats'], isVerified: true }),
    baseProfile('cooldown_match', { name: 'Amina', interests: ['Coffee', 'Hiking', 'Afrobeats'], isVerified: true }),
    baseProfile('low_match', {
      name: 'Bint',
      location: 'Mombasa',
      gender: 'Male',
      interests: ['Chess'],
      languages: ['French'],
      isVerified: false,
      trustScore: 30,
    }),
  ];

  const ranked = scoreAndRankProfiles(viewer, candidates, DEFAULT_RECOMMENDATION_WEIGHTS, {
    seenCooldownMap: { cooldown_match: Date.now() - 60_000 },
    cooldownHours: 24,
  });

  const ids = ranked.map((r) => r.profile.id);
  assert.deepEqual(ids, ['top_match', 'low_match', 'cooldown_match']);
  assert.ok(ranked[0].score > ranked[1].score);
  assert.ok(ranked[0].factors.length > 0);
  assert.equal(ranked[2].isOnCooldown, true);
});

test('Module 3: Smart community ranking enforces 18+ eligibility, real activity, and transparent reasons', () => {
  const user: Partial<UserProfile> = {
    location: 'Nairobi',
    interests: ['Coffee', 'Fitness'],
    vibeCircle: 'Soft Life',
  };

  const circles: CircleCommunity[] = [
    {
      id: 'c_minor',
      name: 'Teens Hangout',
      tagline: 'Underage group',
      description: 'Not eligible',
      category: 'Lifestyle',
      photoUrl: '',
      ownerId: 'system',
      moderatorIds: [],
      memberCount: 99,
      minAge: 16,
      minTrustScore: 0,
      isOfficial: false,
      createdAt: Date.now() - 10_000,
    },
    {
      id: 'c_match',
      name: 'Nairobi Soft Life & Coffee',
      tagline: 'Sunday brunch & fitness',
      description: 'Best spots in Nairobi for coffee lovers.',
      category: 'Lifestyle',
      photoUrl: '',
      ownerId: 'system',
      moderatorIds: [],
      memberCount: 42,
      minAge: 18,
      minTrustScore: 0,
      isOfficial: true,
      createdAt: Date.now() - 3_600_000,
    },
    {
      id: 'c_other',
      name: 'Eldoret Readers',
      tagline: 'Books & tea',
      description: 'Monthly book swap',
      category: 'Culture',
      photoUrl: '',
      ownerId: 'system',
      moderatorIds: [],
      memberCount: 10,
      minAge: 18,
      minTrustScore: 0,
      isOfficial: false,
      createdAt: Date.now() - 100 * 3_600_000,
    },
  ];

  const insights = rankCommunitiesWithExplanations(circles, user, {
    c_match: { recentPosts: 6, lastActivityAt: Date.now() - 120_000 },
    c_other: { recentPosts: 0, lastActivityAt: Date.now() - 100 * 3_600_000 },
  });

  assert.equal(insights.length, 2);
  const top = insights.sort((a, b) => b.recommendationScore - a.recommendationScore)[0];
  assert.equal(top.circle.id, 'c_match');
  assert.ok(top.trendingScore > insights[1].trendingScore);
  assert.match(top.reason, /Soft Life|Nairobi|Coffee|Fitness/i);
});

test('Module 6: Notification delivery tracking, deduplication, rate limits, unconfigured email, and retries', async () => {
  resetAllStage3Runtime();
  const prevResend = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;

  try {
    const first = await dispatchTrackedNotification({
      userId: 'u_notif_1',
      category: 'MATCH',
      title: 'New Match!',
      body: 'You matched with Amani.',
      channel: 'IN_APP',
      dedupeKey: 'match_pair_1',
    });
    assert.equal(first.status, 'SENT');

    const duplicate = await dispatchTrackedNotification({
      userId: 'u_notif_1',
      category: 'MATCH',
      title: 'New Match!',
      body: 'You matched with Amani.',
      channel: 'IN_APP',
      dedupeKey: 'match_pair_1',
    });
    assert.equal(duplicate.id, first.id);

    const emailSkipped = await dispatchTrackedNotification({
      userId: 'u_notif_1',
      category: 'ACCOUNT',
      title: 'Verify Account',
      body: 'Complete verification',
      channel: 'EMAIL',
      recipientEmail: 'member@example.com',
    });
    assert.equal(emailSkipped.status, 'SKIPPED_UNCONFIGURED');

    // Rate limit enforcement
    const rateSuppressed = await dispatchTrackedNotification({
      userId: 'u_notif_1',
      category: 'LIKE',
      title: 'New Like',
      body: 'Someone liked you',
      rateLimitMaxPerHour: 1,
    });
    assert.equal(rateSuppressed.status, 'SUPPRESSED');

    // Retry workflow
    seedFailedDeliveryForTest({
      id: 'del_retry_test',
      userId: 'u_notif_2',
      channel: 'IN_APP',
      category: 'MESSAGE',
      status: 'RETRYING',
      attempts: 1,
      maxAttempts: 3,
      createdAt: Date.now() - 5000,
      updatedAt: Date.now() - 5000,
    });
    const retryRes = await retryFailedNotificationDeliveries();
    assert.equal(retryRes.retried, 1);
    assert.equal(retryRes.succeeded, 1);
    assert.ok(listNotificationDeliveries().length >= 3);
  } finally {
    if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend;
  }
});

test('Module 7, 9 & 10: All 10 scheduled jobs, idempotency locks, analytics CSV, and system health report', async () => {
  resetAllStage3Runtime();

  assert.equal(ALL_SCHEDULED_JOBS.length, 10);
  for (const jobDef of ALL_SCHEDULED_JOBS) {
    const exec = await runScheduledJob(jobDef.jobName, { trigger: 'SCHEDULED_CRON', force: false });
    assert.equal(exec.status, 'SUCCEEDED', `Expected ${jobDef.jobName} to succeed`);
  }

  // Same window idempotency lock skips duplicate automatic execution
  const dupExec = await runScheduledJob('DAILY_METRICS_AGGREGATION', { trigger: 'SCHEDULED_CRON', force: false });
  assert.equal(dupExec.status, 'SKIPPED_LOCKED');

  assert.ok(listJobExecutions(20).length >= 11);

  const summary = await getServerAnalyticsSummary('MONTHLY');
  assert.equal(summary.period, 'MONTHLY');
  assert.ok(summary.snapshots.length >= 1);

  const csv = buildAnalyticsCsv(summary);
  assert.match(csv, /^dateKey,totalUsers,verifiedUsers,/);
  assert.match(csv, new RegExp(summary.latest.dateKey));

  const health = await getDetailedSystemHealth();
  assert.ok(['HEALTHY', 'DEGRADED', 'ERROR'].includes(health.overallStatus));
  assert.ok(health.subsystems.some((s) => s.id === 'gemini_ai'));
  assert.ok(health.subsystems.some((s) => s.id === 'scheduled_jobs'));
});

test('Module 12 & HTTP Routes: Express Stage 3 router enforces auth & CRON_SECRET cleanly', async () => {
  resetAllStage3Runtime();
  const prevCronSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 'test_pendo_cron_secret_123';

  const app = express();
  app.use(express.json());
  app.use(createStage3Router());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // Protected AI, Analytics, and Jobs routes reject unauthenticated traffic with 401
    const unauthAi = await fetch(`${baseUrl}/api/ai/pendo-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'hello' }),
    });
    assert.equal(unauthAi.status, 401);

    const unauthAnalytics = await fetch(`${baseUrl}/api/analytics/summary`);
    assert.equal(unauthAnalytics.status, 401);

    const unauthJobs = await fetch(`${baseUrl}/api/jobs`);
    assert.equal(unauthJobs.status, 401);

    // Cron endpoint rejects missing/wrong bearer token and accepts valid CRON_SECRET
    const badCron = await fetch(`${baseUrl}/api/cron/daily`, { method: 'GET' });
    assert.ok(badCron.status === 401 || badCron.status === 403);

    const goodCron = await fetch(`${baseUrl}/api/cron/daily`, {
      method: 'GET',
      headers: { Authorization: 'Bearer test_pendo_cron_secret_123' },
    });
    assert.equal(goodCron.status, 200);
    const cronPayload = await goodCron.json();
    assert.equal(cronPayload.success, true);
    assert.equal(cronPayload.ranCount, 10);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    if (prevCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevCronSecret;
  }
});
