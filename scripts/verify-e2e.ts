import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import { calculateTrustScore } from '../src/lib/trustScore.ts';
import { scoreVibeCompatibilityQuiz } from '../src/lib/vibeCirclesData.ts';
import {
  CANONICAL_URLS,
  SEO_ROUTES,
  generateSitemapXml,
  generateCitiesSitemapXml,
  generateCommunitiesSitemapXml,
  generateSitemapIndexXml,
  generateRobotsTxt,
} from '../src/lib/seoRoutes.ts';
import { isVincentAdminUser } from '../src/lib/adminAuth.ts';

const WORKDIR = process.cwd();
const TEST_PORT = 3199;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

function httpGetRaw(
  targetUrl: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers,
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          resolve({ status: res.statusCode || 0, headers: res.headers, body });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function waitForServerReady(timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Production server did not become healthy in time.');
}

async function runUnitAndStaticChecks() {
  console.log('1. Running unit & static SEO/Sitemap checks...');

  // Trust Score calculation
  const lowTrust = calculateTrustScore({
    name: 'A',
    age: 20,
    location: 'Nairobi',
    bio: 'Hi',
    interests: [],
    languages: [],
    gender: 'Female',
    lookingFor: 'Male',
    photoUrl: '',
  });
  assert.equal(lowTrust.total, 0);

  const fullTrust = calculateTrustScore({
    name: 'Wangari',
    age: 35,
    location: 'Nairobi',
    bio: 'Verified Kilimani interior designer & brunch lover.',
    interests: ['Brunch', 'Soft Life'],
    languages: ['English', 'Swahili'],
    gender: 'Female',
    lookingFor: 'Male',
    photoUrl: 'https://picsum.photos/seed/wangari/400/600',
    voiceUrl: 'https://example.com/voice.webm',
    subscriptionTier: 'FREE',
    isVerified: true,
  });
  assert.equal(fullTrust.total, 100);

  // Vibe Compatibility Quiz scoring
  const quizRes = scoreVibeCompatibilityQuiz({
    weekend_plan: 'roadtrip',
    energy_role: 'queen_boss',
    first_date_style: 'nyama_drive',
    priority_value: 'discretion_loyalty',
  });
  assert.equal(quizRes.recommendedCircle, 'Mama wa Harrier');
  assert.ok(quizRes.compatibilityPercent >= 76 && quizRes.compatibilityPercent <= 98);

  // Strict Vincent-only Admin identity guard
  assert.equal(isVincentAdminUser(null), false);
  assert.equal(isVincentAdminUser({ uid: '1', email: 'guest@pendo.app', isAnonymous: true }), false);
  assert.equal(isVincentAdminUser({ uid: '2', email: 'otheruser@gmail.com', isAnonymous: false, emailVerified: true }), false);
  assert.equal(isVincentAdminUser({ uid: '3', email: 'vincentmwangangi28@gmail.com', isAnonymous: false, emailVerified: false }), false);
  assert.equal(isVincentAdminUser({ uid: '4', email: 'vincentmwangangi28@gmail.com', isAnonymous: false, emailVerified: true }), true);

  // Sitemap parity, anti-cannibalization & 38 canonical routes (root + 37 hubs including /sw)
  assert.equal(CANONICAL_URLS.length, 38, 'Expected 38 canonical URLs (root + 37 subroutes)');
  const sitemapXml = generateSitemapXml();
  const citiesSitemapXml = generateCitiesSitemapXml();
  const communitiesSitemapXml = generateCommunitiesSitemapXml();
  const sitemapIndexXml = generateSitemapIndexXml();
  const expectedRobots = generateRobotsTxt();
  const publicSitemap = fs.readFileSync(path.join(WORKDIR, 'public', 'sitemap.xml'), 'utf8');
  const publicCitiesSitemap = fs.readFileSync(path.join(WORKDIR, 'public', 'sitemap-cities.xml'), 'utf8');
  const publicCommunitiesSitemap = fs.readFileSync(path.join(WORKDIR, 'public', 'sitemap-communities.xml'), 'utf8');
  const publicSitemapIndex = fs.readFileSync(path.join(WORKDIR, 'public', 'sitemap_index.xml'), 'utf8');
  const publicRobots = fs.readFileSync(path.join(WORKDIR, 'public', 'robots.txt'), 'utf8');
  assert.equal(publicSitemap, sitemapXml, 'public/sitemap.xml must match generateSitemapXml()');
  assert.equal(publicCitiesSitemap, citiesSitemapXml, 'public/sitemap-cities.xml must match generateCitiesSitemapXml()');
  assert.equal(publicCommunitiesSitemap, communitiesSitemapXml, 'public/sitemap-communities.xml must match generateCommunitiesSitemapXml()');
  assert.equal(publicSitemapIndex, sitemapIndexXml, 'public/sitemap_index.xml must match generateSitemapIndexXml()');
  assert.equal(publicRobots, expectedRobots, 'public/robots.txt must match generateRobotsTxt()');

  for (const requiredPath of [
    '/sw',
    '/campus-dating-kenya',
    '/diaspora-uk-usa-kenyans',
    '/vibe-circles',
    '/free-dating-kenya',
    '/tinder-bumble-alternative-kenya',
    '/dating-safety-kenya',
    '/mature-dating-over-30-kenya',
    '/swahili-coast-lamu-malindi-dating',
    '/kenya-dating-statistics',
    '/westlands-kilimani-karen-dating',
    '/western-kenya-kakamega-bungoma-dating',
    '/single-parents-dating-kenya',
    '/online-dating-tips-kenya',
    '/kenyan-professional-singles',
    '/whatsapp-dating-groups-kenya-alternative',
  ]) {
    assert.ok(SEO_ROUTES.some((r) => r.path === requiredPath), `Missing SEO route ${requiredPath}`);
    assert.ok(sitemapXml.includes(`https://www.pendo.website${requiredPath}`), `Missing ${requiredPath} in sitemap`);
  }

  // Dist artifact checks
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'server.cjs')), 'dist/server.cjs missing (run npm run build first)');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'index.html')), 'dist/index.html missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'robots.txt')), 'dist/robots.txt missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemap.xml')), 'dist/sitemap.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemap-cities.xml')), 'dist/sitemap-cities.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemap-diaspora.xml')), 'dist/sitemap-diaspora.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemap-communities.xml')), 'dist/sitemap-communities.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemap-guides.xml')), 'dist/sitemap-guides.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemaps', 'cities.xml')), 'dist/sitemaps/cities.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemaps', 'diaspora.xml')), 'dist/sitemaps/diaspora.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemaps', 'communities.xml')), 'dist/sitemaps/communities.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemaps', 'guides.xml')), 'dist/sitemaps/guides.xml missing');
  assert.ok(fs.existsSync(path.join(WORKDIR, 'dist', 'sitemap_index.xml')), 'dist/sitemap_index.xml missing');
  const distHtmlPaths = [
    { urlPath: '/', filePath: path.join(WORKDIR, 'dist', 'index.html') },
    ...SEO_ROUTES.map((route) => ({
      urlPath: route.path,
      filePath: path.join(WORKDIR, 'dist', route.path.replace(/^\/+/, ''), 'index.html'),
    })),
  ];
  const seenTitles = new Set<string>();
  const seenCanonicals = new Set<string>();
  const seenH1s = new Set<string>();
  for (const { urlPath, filePath } of distHtmlPaths) {
    assert.ok(fs.existsSync(filePath), `Missing pre-rendered HTML for ${urlPath}`);
    const html = fs.readFileSync(filePath, 'utf8');
    const h1Matches = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/gi) || [];
    assert.equal(h1Matches.length, 1, `Expected strictly 1 <h1> on ${urlPath}, found ${h1Matches.length}`);
    assert.ok(!seenH1s.has(h1Matches[0]), `Duplicate H1 found on ${urlPath}`);
    seenH1s.add(h1Matches[0]);

    assert.ok(/<h2[\s>]/i.test(html), `Expected <h2> heading hierarchy on ${urlPath}`);
    assert.ok(html.includes('ai-overview-answer'), `Expected AI Overview quick answer block on ${urlPath}`);
    assert.ok(html.includes('dateModified'), `Expected freshness dateModified JSON-LD on ${urlPath}`);
    assert.ok(html.includes('<a href="/"'), `Expected static internal link to / on ${urlPath}`);

    const mainText = (html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] || '').replace(/<[^>]+>/g, ' ').trim();
    const wordCount = mainText.split(/\s+/).filter(Boolean).length;
    assert.ok(wordCount >= 300, `Expected non-thin >=300 words in <main> on ${urlPath}, found ${wordCount}`);

    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    const decodedDesc = (descMatch?.[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    assert.ok(
      decodedDesc.length >= 70 && decodedDesc.length <= 160,
      `Meta description length on ${urlPath} out of range (got ${decodedDesc.length})`
    );

    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
    const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
    const titleVal = (titleMatch?.[1] || '').trim();
    const canonicalVal = (canonicalMatch?.[1] || '').trim();
    assert.ok(titleVal && !seenTitles.has(titleVal), `Duplicate or missing title on ${urlPath}`);
    assert.ok(canonicalVal && !seenCanonicals.has(canonicalVal), `Duplicate or missing canonical on ${urlPath}`);
    seenTitles.add(titleVal);
    seenCanonicals.add(canonicalVal);
  }
  const nairobiHtml = fs.readFileSync(path.join(WORKDIR, 'dist', 'nairobi-dating', 'index.html'), 'utf8');
  assert.ok(nairobiHtml.includes('<noscript>') && nairobiHtml.includes('Find authentic Kenyan singles'), 'Prerender must preserve noscript fallback text');
  console.log('   ✓ Unit, Admin Guard, Free Trust Rubric, Quiz, and 31-URL Sitemap/AI-Overview SSR build checks passed.');
}

async function runLiveServerE2E() {
  console.log('2. Booting production SSR + WebSocket server on port 3199...');
  const serverProc = spawn('node', ['dist/server.cjs'], {
    cwd: WORKDIR,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(TEST_PORT),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  serverProc.stderr.on('data', (chunk) => (stderr += String(chunk)));

  try {
    await waitForServerReady();

    // Health check
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string };
    assert.equal(healthJson.status, 'ok');

    // Apex 301 redirect + verification file bypass
    const apexRedirect = await httpGetRaw(`${BASE_URL}/nairobi-dating`, { Host: 'pendo.website' });
    assert.equal(apexRedirect.status, 301);
    assert.equal(apexRedirect.headers.location, 'https://www.pendo.website/nairobi-dating');

    const robotsApex = await httpGetRaw(`${BASE_URL}/robots.txt`, { Host: 'pendo.website' });
    assert.equal(robotsApex.status, 200);
    assert.equal(robotsApex.body.includes('Agentmap:'), false, 'robots.txt must not include invalid Agentmap directive');
    assert.ok(robotsApex.body.includes('Disallow: /admin'), 'robots.txt must disallow /admin');
    assert.ok(robotsApex.body.includes('sitemap_index.xml'), 'robots.txt must declare sitemap_index.xml');
    assert.ok(robotsApex.body.includes('/sitemaps/cities.xml'), 'robots.txt must declare /sitemaps/cities.xml');
    assert.ok(robotsApex.body.includes('/sitemaps/communities.xml'), 'robots.txt must declare /sitemaps/communities.xml');

    // Live Dynamic Sitemap Service: master, index, /sitemaps/:segment.xml, legacy aliases & status diagnostics
    const liveSitemap = await fetch(`${BASE_URL}/sitemap.xml`);
    assert.equal(liveSitemap.status, 200);
    assert.ok((liveSitemap.headers.get('content-type') || '').includes('application/xml'));
    const liveSitemapText = await liveSitemap.text();
    assert.ok(liveSitemapText.includes('<urlset'));

    for (const segCheck of [
      { path: '/sitemaps/cities.xml', needle: '/nairobi-dating' },
      { path: '/sitemaps/diaspora.xml', needle: '/kenyan-diaspora' },
      { path: '/sitemaps/communities.xml', needle: '/vibe-circles' },
      { path: '/sitemaps/guides.xml', needle: '/free-dating-kenya' },
      { path: '/sitemap-cities.xml', needle: '/nairobi-dating' },
      { path: '/sitemap-communities.xml', needle: '/vibe-circles' },
    ]) {
      const res = await fetch(`${BASE_URL}${segCheck.path}`);
      assert.equal(res.status, 200, `${segCheck.path} must return HTTP 200`);
      assert.ok((res.headers.get('content-type') || '').includes('application/xml'), `${segCheck.path} must return application/xml`);
      assert.ok((await res.text()).includes(segCheck.needle), `${segCheck.path} missing ${segCheck.needle}`);
    }

    const unknownSegment = await fetch(`${BASE_URL}/sitemaps/nonexistent.xml`);
    assert.equal(unknownSegment.status, 404, 'Unknown dynamic sitemap segment must return 404');

    const statusRes = await fetch(`${BASE_URL}/api/sitemaps/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as any;
    assert.equal(statusJson.masterUrlCount, 38);
    assert.equal(statusJson.segments.length, 4);

    const liveSitemapIndex = await fetch(`${BASE_URL}/sitemap_index.xml`);
    assert.equal(liveSitemapIndex.status, 200);
    assert.ok((liveSitemapIndex.headers.get('content-type') || '').includes('application/xml'));
    const liveSitemapIndexText = await liveSitemapIndex.text();
    assert.ok(liveSitemapIndexText.includes('<sitemapindex'));
    assert.ok(liveSitemapIndexText.includes('/sitemaps/cities.xml'));
    assert.ok(liveSitemapIndexText.includes('/sitemaps/diaspora.xml'));
    assert.ok(liveSitemapIndexText.includes('/sitemaps/communities.xml'));
    assert.ok(liveSitemapIndexText.includes('/sitemaps/guides.xml'));

    const assetLinksRes = await fetch(`${BASE_URL}/.well-known/assetlinks.json`);
    assert.equal(assetLinksRes.status, 200);
    const assetLinksJson = (await assetLinksRes.json()) as any[];
    assert.equal(assetLinksJson[0]?.target?.package_name, 'com.pendo.kenyandating');

    const appleAssocRes = await fetch(`${BASE_URL}/.well-known/apple-app-site-association`);
    assert.equal(appleAssocRes.status, 200);
    const appleAssocJson = (await appleAssocRes.json()) as any;
    assert.ok(JSON.stringify(appleAssocJson).includes('com.pendo.kenyandating'));

    // Trailing-slash canonical 301 normalization + legacy 404 link reclamation + soft-404 protection & Admin API guard
    const trailingSlashRedirect = await httpGetRaw(`${BASE_URL}/nairobi-dating/?utm_source=test`);
    assert.equal(trailingSlashRedirect.status, 301, 'Trailing slash URLs must 301 redirect to non-trailing-slash canonical');
    assert.equal(trailingSlashRedirect.headers.location, '/nairobi-dating?utm_source=test');

    const legacyMpesaRedirect = await httpGetRaw(`${BASE_URL}/mpesa`);
    assert.equal(legacyMpesaRedirect.status, 301, '/mpesa must 301 redirect to /free-dating-kenya');
    assert.equal(legacyMpesaRedirect.headers.location, '/free-dating-kenya');

    const legacyNairobiRedirect = await httpGetRaw(`${BASE_URL}/nairobi/`);
    assert.equal(legacyNairobiRedirect.status, 301, '/nairobi/ must 1-hop 301 redirect to /nairobi-dating');
    assert.equal(legacyNairobiRedirect.headers.location, '/nairobi-dating');

    const missingPageRes = await fetch(`${BASE_URL}/this-route-does-not-exist-404`);
    assert.equal(missingPageRes.status, 404, 'Unknown paths must return real HTTP 404 instead of Soft-404 200');

    const unauthAdminAudit = await fetch(`${BASE_URL}/api/admin/seo-audit`);
    assert.equal(unauthAdminAudit.status, 401, '/api/admin/seo-audit must reject unauthenticated callers');

    const unauthAdminAhrefs = await fetch(`${BASE_URL}/api/admin/ahrefs-issues`);
    assert.equal(unauthAdminAhrefs.status, 401, '/api/admin/ahrefs-issues must reject unauthenticated callers');

    const unauthAdminIndexNow = await fetch(`${BASE_URL}/api/admin/indexnow`, { method: 'POST' });
    assert.equal(unauthAdminIndexNow.status, 401, '/api/admin/indexnow must reject unauthenticated callers');

    // Pre-rendered SSR HTML checks
    for (const slug of ['/kilimani-mums', '/campus-dating-kenya', '/diaspora-uk-usa-kenyans', '/vibe-circles']) {
      const htmlRes = await fetch(`${BASE_URL}${slug}`);
      assert.equal(htmlRes.status, 200);
      const html = await htmlRes.text();
      assert.ok(html.includes('application/ld+json'), `Missing JSON-LD on ${slug}`);
      assert.ok(html.includes(`https://www.pendo.website${slug}`), `Missing canonical URL on ${slug}`);
    }

    // WebSocket /ws/events real-time connection
    const wsEvents: any[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${TEST_PORT}/ws/events?userId=e2e_user_1`);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WebSocket handshake timeout')), 5000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        wsEvents.push(msg);
        if (msg.type === 'CONNECTED') {
          clearTimeout(timer);
          resolve();
        }
      });
      ws.on('error', reject);
    });
    assert.equal(wsEvents[0]?.type, 'CONNECTED');
    assert.equal(wsEvents[0]?.userId, 'e2e_user_1');

    // Verify legacy M-Pesa endpoints are removed (404) & app is 100% free
    const mpesaStkRes = await fetch(`${BASE_URL}/api/mpesa/stk-push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'e2e_user_1' }),
    });
    assert.equal(mpesaStkRes.status, 404, 'Removed /api/mpesa/stk-push must return 404');

    const mpesaStatusRes = await fetch(`${BASE_URL}/api/mpesa/status/test`);
    assert.equal(mpesaStatusRes.status, 404, 'Removed /api/mpesa/status must return 404');

    // Vibe Meetup Age/Trust Gating, Free Entry & RSVP Toggle
    const meetupsRes = await fetch(`${BASE_URL}/api/vibes/meetups?userId=e2e_user_1`);
    assert.equal(meetupsRes.status, 200);
    const meetupsJson = (await meetupsRes.json()) as any;
    assert.equal(meetupsJson.meetups.length, 6);
    assert.ok(
      meetupsJson.meetups.every((m: any) => m.coverKes === 0),
      'All Vibe Circle meetups must be 100% free (coverKes === 0)'
    );

    const underageRsvp = await fetch(`${BASE_URL}/api/vibes/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt_kilimani_brunch',
        userId: 'e2e_user_1',
        userName: 'Tester',
        userAge: 19,
        userTrustScore: 90,
      }),
    });
    assert.equal(underageRsvp.status, 403);

    const lowTrustRsvp = await fetch(`${BASE_URL}/api/vibes/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt_kilimani_brunch',
        userId: 'e2e_user_1',
        userName: 'Tester',
        userAge: 26,
        userTrustScore: 45,
      }),
    });
    assert.equal(lowTrustRsvp.status, 403);

    const joinRsvp = await fetch(`${BASE_URL}/api/vibes/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt_kilimani_brunch',
        userId: 'e2e_user_1',
        userName: 'Tester',
        userAge: 26,
        userTrustScore: 85,
      }),
    });
    assert.equal(joinRsvp.status, 200);
    const joinJson = (await joinRsvp.json()) as any;
    assert.equal(joinJson.action, 'JOINED');
    assert.equal(joinJson.event.hasRsvped, true);

    const cancelRsvp = await fetch(`${BASE_URL}/api/vibes/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt_kilimani_brunch',
        userId: 'e2e_user_1',
        userName: 'Tester',
        userAge: 26,
        userTrustScore: 85,
      }),
    });
    assert.equal(cancelRsvp.status, 200);
    const cancelJson = (await cancelRsvp.json()) as any;
    assert.equal(cancelJson.action, 'CANCELLED');

    // Notifications REST + WS delivery check
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(
      wsEvents.some((e) => e.type === 'NOTIFICATION' && e.notification?.type === 'MEETUP'),
      'Expected MEETUP notification broadcast over /ws/events'
    );

    const notifRes = await fetch(`${BASE_URL}/api/notifications/e2e_user_1`);
    const notifJson = (await notifRes.json()) as any;
    assert.ok(notifJson.notifications.length >= 1);

    const readRes = await fetch(`${BASE_URL}/api/notifications/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'e2e_user_1' }),
    });
    const readJson = (await readRes.json()) as any;
    assert.ok(readJson.notifications.every((n: any) => n.read === true));

    const subRes = await fetch(`${BASE_URL}/api/notifications/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'e2e_user_1', endpoint: 'https://push.example/e2e' }),
    });
    assert.equal(subRes.status, 200);

    // Security & Safety Hardening checks (18+ missing/underage age, Gemini allowlist, CORS, Safety Check-In, Reports & Support)
    const missingAgeRsvp = await fetch(`${BASE_URL}/api/vibes/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt_kilimani_brunch',
        userId: 'e2e_user_2',
        userName: 'Tester',
        userTrustScore: 95,
      }),
    });
    assert.equal(missingAgeRsvp.status, 403, 'Missing userAge on /api/vibes/rsvp must be rejected with 403');

    const minorAgeRsvp = await fetch(`${BASE_URL}/api/vibes/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt_kilimani_brunch',
        userId: 'e2e_user_2',
        userName: 'Minor',
        userAge: 16,
        userTrustScore: 95,
      }),
    });
    assert.equal(minorAgeRsvp.status, 403, 'Underage (<18) RSVP must be rejected with 403');

    const invalidGeminiRes = await fetch(`${BASE_URL}/api/gemini/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'constructor', args: [] }),
    });
    assert.equal(invalidGeminiRes.status, 400, 'Disallowed Gemini action must return 400');

    const evilCorsPreflight = await fetch(`${BASE_URL}/api/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(evilCorsPreflight.status, 403, 'Untrusted Origin CORS preflight must be blocked with 403');
    assert.equal(evilCorsPreflight.headers.get('access-control-allow-origin'), null);

    const invalidCheckinRes = await fetch(`${BASE_URL}/api/safety/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(invalidCheckinRes.status, 400, 'Empty safety check-in payload must return 400');

    const validCheckinRes = await fetch(`${BASE_URL}/api/safety/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'e2e_user_1',
        venueName: 'Alchemist Bar, Westlands',
        emergencyContactName: 'Wanjiku',
        emergencyContactPhone: '+254712345678',
      }),
    });
    assert.equal(validCheckinRes.status, 200);

    const reportRes = await fetch(`${BASE_URL}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reporterId: 'e2e_user_1',
        reporterName: 'Tester',
        targetUserId: 'sample_1',
        targetUserName: 'Sample',
        reason: 'FAKE_PROFILE',
        details: 'E2E moderation validation check.',
      }),
    });
    assert.equal(reportRes.status, 201);

    const unauthReportsGet = await fetch(`${BASE_URL}/api/reports`);
    assert.equal(unauthReportsGet.status, 401, 'GET /api/reports must require verified admin auth');

    const supportRes = await fetch(`${BASE_URL}/api/support`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'e2e_user_1',
        email: 'member@pendo.website',
        category: 'SAFETY',
        subject: 'Safety check question',
        message: 'Testing support ticket intake validation on Pendo.',
      }),
    });
    assert.equal(supportRes.status, 201);
    const supportJson = (await supportRes.json()) as any;
    assert.ok(supportJson.ticket?.id);

    const unauthSupportGet = await fetch(`${BASE_URL}/api/support`);
    assert.equal(unauthSupportGet.status, 401, 'GET /api/support must require verified admin auth');

    ws.close();
    console.log('   ✓ Production SSR, WebSocket /ws/events, Security Hardening, Free Meetups, and Moderation E2E passed!');
  } finally {
    serverProc.kill('SIGKILL');
    if (stderr.trim()) {
      console.error('[Server stderr]', stderr.trim());
    }
  }
}

(async () => {
  await runUnitAndStaticChecks();
  await runLiveServerE2E();
  process.exit(0);
})();
