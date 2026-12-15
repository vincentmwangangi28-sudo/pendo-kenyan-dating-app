import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  formatLocaleDate,
  formatLocaleNumber,
  getLanguageMeta,
  getTranslation,
} from '../src/lib/i18n.ts';
import {
  CONNECTION_INTENTS,
  CURATED_PROFILE_PROMPTS,
  GLOBAL_COUNTRIES,
  GLOBAL_LANGUAGES,
  getApproximateCoordsForLocation,
  getCitiesForCountry,
  inferCountryFromCity,
} from '../src/lib/globalLocations.ts';
import {
  DEFAULT_RECOMMENDATION_WEIGHTS,
  scoreAndRankProfiles,
} from '../src/lib/smartRecommendations.ts';
import {
  ResilientNetworkError,
  fetchWithTimeoutAndRetry,
  getFriendlyNetworkErrorMessage,
} from '../src/lib/resilience.ts';
import { generateRobotsTxt } from '../src/lib/seoRoutes.ts';
import {
  buildAnalyticsCsv,
  clearJobsRuntimeForTests,
  getBackupManifestReport,
  getServerAnalyticsSummary,
} from '../src/lib/stage3JobsService.ts';
import { createStage3Router } from '../src/routes/stage3Router.ts';
import type { MatchProfile, UserProfile } from '../types.ts';

test('Stage 5 i18n: EN, SW, and Sheng translation dictionaries have complete key parity and Intl formatting', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  assert.ok(enKeys.length >= 45, 'Expected comprehensive UI translation keys');
  assert.deepEqual(
    SUPPORTED_LANGUAGES.map((l) => l.code),
    ['en', 'sw', 'sheng']
  );

  for (const lang of ['sw', 'sheng'] as const) {
    const dict = getTranslation(lang);
    assert.deepEqual(Object.keys(dict).sort(), enKeys, `${lang} dictionary key mismatch`);
    for (const key of enKeys) {
      assert.ok(
        typeof dict[key as keyof typeof dict] === 'string' &&
          dict[key as keyof typeof dict].trim().length > 0,
        `Empty translation for ${lang}.${key}`
      );
    }
  }

  assert.equal(getLanguageMeta('sw').htmlLang, 'sw');
  assert.equal(getLanguageMeta('en').htmlLang, 'en');
  assert.ok(formatLocaleDate('2026-12-14T10:00:00Z', 'sw').length > 0);
  assert.ok(formatLocaleNumber(12500, 'en').includes('12'));
});

test('Stage 5 Global Locations: international countries, reactive cities, country inference & coordinates', () => {
  assert.ok(GLOBAL_COUNTRIES.length >= 10);
  assert.ok(GLOBAL_COUNTRIES.some((c) => c.name === 'Kenya'));
  assert.ok(GLOBAL_COUNTRIES.some((c) => c.name === 'United Kingdom'));
  assert.ok(GLOBAL_COUNTRIES.some((c) => c.name === 'Canada'));
  assert.ok(GLOBAL_LANGUAGES.includes('Kiswahili'));
  assert.ok(CONNECTION_INTENTS.includes('Serious Relationship'));
  assert.ok(CURATED_PROFILE_PROMPTS.length >= 4);

  assert.ok(getCitiesForCountry('United Kingdom').includes('London'));
  assert.ok(getCitiesForCountry('Canada').includes('Toronto'));
  assert.equal(inferCountryFromCity('London'), 'United Kingdom');
  assert.equal(inferCountryFromCity('Kisumu'), 'Kenya');
  assert.equal(inferCountryFromCity('Custom Town', 'Germany'), 'Germany');

  const coords = getApproximateCoordsForLocation('London', 'United Kingdom');
  assert.ok(Math.abs(coords.lat - 51.5) < 1);
});

test('Stage 5 Smart Recommendations: ranks international & connectionIntent matches while excluding unsafe/ineligible accounts', () => {
  const viewer: Partial<UserProfile> = {
    uid: 'viewer_1',
    name: 'Amani',
    age: 28,
    country: 'United Kingdom',
    location: 'London',
    lookingFor: 'Men',
    connectionIntent: 'Serious Relationship',
    interests: ['Travel', 'Coffee'],
    languages: ['English', 'Kiswahili'],
    blockedUserIds: ['blocked_u'],
  };

  const candidates: (MatchProfile & { suspended?: boolean; accountStatus?: string })[] = [
    {
      id: 'cand_best',
      name: 'David',
      age: 30,
      country: 'United Kingdom',
      location: 'London',
      distance: 5,
      gender: 'Man',
      lookingFor: 'Women',
      connectionIntent: 'Serious Relationship',
      bio: 'Coffee lover in London looking for a serious relationship.',
      interests: ['Travel', 'Coffee'],
      languages: ['English', 'Kiswahili'],
      photoUrl: '/p1.jpg',
      isVerified: true,
      trustScore: 95,
    },
    {
      id: 'cand_far',
      name: 'Mark',
      age: 31,
      country: 'Germany',
      location: 'Berlin',
      distance: 950,
      gender: 'Man',
      lookingFor: 'Women',
      connectionIntent: 'Networking',
      bio: 'Working in Berlin.',
      interests: ['Tech'],
      languages: ['German'],
      photoUrl: '/p2.jpg',
      isVerified: false,
      trustScore: 60,
    },
    {
      id: 'blocked_u',
      name: 'Blocked User',
      age: 29,
      country: 'United Kingdom',
      location: 'London',
      distance: 4,
      gender: 'Man',
      lookingFor: 'Women',
      bio: 'Should be filtered',
      interests: ['Travel'],
      languages: ['English'],
      photoUrl: '/p3.jpg',
      isVerified: true,
      trustScore: 90,
    },
    {
      id: 'underage_u',
      name: 'Minor',
      age: 17,
      country: 'Kenya',
      location: 'Nairobi',
      distance: 10,
      gender: 'Man',
      lookingFor: 'Women',
      bio: 'Too young',
      interests: [],
      languages: ['English'],
      photoUrl: '/p4.jpg',
      isVerified: false,
      trustScore: 10,
    },
    {
      id: 'suspended_u',
      name: 'Suspended',
      age: 32,
      country: 'Kenya',
      location: 'Nairobi',
      distance: 12,
      gender: 'Man',
      lookingFor: 'Women',
      bio: 'Suspended',
      interests: [],
      languages: ['English'],
      photoUrl: '/p5.jpg',
      isVerified: false,
      trustScore: 0,
      suspended: true,
    },
  ];

  const ranked = scoreAndRankProfiles(viewer, candidates, DEFAULT_RECOMMENDATION_WEIGHTS);
  assert.deepEqual(
    ranked.map((r) => r.profile.id),
    ['cand_best', 'cand_far']
  );
  assert.ok(ranked[0].score > ranked[1].score);
  assert.ok(ranked[0].summaryText.includes('In London') || ranked[0].summaryText.includes('Serious Relationship'));
});

test('Stage 5 Resilience: retries transient 503 failures, enforces timeout, and translates errors cleanly', async () => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;

  try {
    globalThis.fetch = (async () => {
      attempts += 1;
      if (attempts < 3) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const res = await fetchWithTimeoutAndRetry('https://example.test/api', {}, { retries: 2, baseDelayMs: 5 });
    assert.equal(res.status, 200);
    assert.equal(attempts, 3);

    // Timeout simulation via AbortError
    globalThis.fetch = (async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    }) as typeof fetch;

    await assert.rejects(
      () => fetchWithTimeoutAndRetry('https://example.test/slow', {}, { retries: 0, timeoutMs: 25 }),
      (err: unknown) => err instanceof ResilientNetworkError && err.isTimeout === true
    );

    const offlineMsgSw = getFriendlyNetworkErrorMessage(
      new ResilientNetworkError('offline', { isOffline: true }),
      'sw'
    );
    assert.match(offlineMsgSw.toLowerCase(), /mtandao|intaneti/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Stage 5 SEO, PWA Offline Fallback & DR Runbook files exist and satisfy safety constraints', () => {
  const robotsGenerated = generateRobotsTxt();
  const robotsPublic = fs.readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf8');
  for (const text of [robotsGenerated, robotsPublic]) {
    assert.match(text, /Disallow: \/admin/);
    assert.match(text, /Disallow: \/api\//);
    assert.match(text, /Disallow: \/dashboard/);
    assert.match(text, /Disallow: \/chat/);
    assert.match(text, /Disallow: \/offline\.html/);
  }

  const offlineHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/offline.html'), 'utf8');
  assert.match(offlineHtml, /Pendo/);
  assert.match(offlineHtml, /window\.location\.reload/);

  const drDoc = fs.readFileSync(
    path.resolve(process.cwd(), 'docs/BACKUP_AND_DISASTER_RECOVERY.md'),
    'utf8'
  );
  assert.match(drDoc, /stage5-v5\.0\.0/);
  assert.match(drDoc, /--enable-pitr/);
  assert.match(drDoc, /Rollback Procedure/);
});

test('Stage 5 Analytics dateRange/country filters, CSV injection escaping & admin-only Backup Manifest endpoint', async () => {
  clearJobsRuntimeForTests();
  const report = await getServerAnalyticsSummary('MONTHLY', '90d', 'United Kingdom');
  assert.equal(report.dateRange, '90d');
  assert.equal(report.countryFilter, 'United Kingdom');

  // Verify CSV escaping prevents Excel formula injection
  const unsafeReport = {
    ...report,
    countryFilter: '=CMD("calc")',
  };
  const csv = buildAnalyticsCsv(unsafeReport);
  assert.match(csv, /'=CMD/);
  assert.match(csv, /countryFilter,completedProfiles,avgCompletionPercent/);

  const manifest = getBackupManifestReport();
  assert.equal(manifest.migrationVersion, 'stage5-v5.0.0');
  assert.equal(manifest.safeguards.excludesSecrets, true);
  assert.ok(manifest.collectionsCount >= 15);
  assert.ok(!JSON.stringify(manifest).includes('AIza'));

  // Route guard check: unauthenticated request to /api/admin/backup-manifest must return 401/403
  const app = express();
  app.use(express.json());
  app.use(createStage3Router());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${address.port}/api/admin/backup-manifest`);
    assert.ok(res.status === 401 || res.status === 403, `Expected 401/403, got ${res.status}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
