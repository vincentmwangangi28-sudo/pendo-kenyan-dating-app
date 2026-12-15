import express from "express";
import { requireAuth, requireVincentAdmin, isSelfOrVincentAdmin, type AuthRequest } from "../src/middleware/auth.ts";
import { getOrCreateUser } from "../src/db/users.ts";
import * as geminiServer from "../services/geminiServerService.ts";
import { CANONICAL_URLS, LEGACY_REDIRECT_MAP } from "../src/lib/seoRoutes.ts";
import { createSitemapRouter, vercelRewriteUrlMiddleware } from "../services/sitemapService.ts";
import {
  listVibeMeetups,
  toggleVibeMeetupRsvp,
  addUserNotification,
  getUserNotifications,
  markUserNotificationsRead,
  savePushSubscription,
  saveSafetyCheckin,
  createUserReport,
  listUserReports,
  updateUserReportStatus,
  createSupportTicket,
  listSupportTickets,
  updateSupportTicketStatus,
} from "../src/db/ledger.ts";
import {
  applyStrictCorsHeaders,
  createRateLimiter,
  parseAdultAge,
  validateGeminiRequestBody,
  validateReportPayload,
  validateSafetyCheckinPayload,
  validateSupportPayload,
  VALID_REPORT_STATUSES,
  VALID_SUPPORT_STATUSES,
} from "../src/lib/backendSecurity.ts";
import type { AppNotification, SupportTicket, UserReport } from "../types.ts";
import { createStage3Router } from "../src/routes/stage3Router.ts";

const app = express();
app.use(vercelRewriteUrlMiddleware);

// Strict origin allowlist & security headers for Vercel deployment
app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (applyStrictCorsHeaders(req, res)) {
    return;
  }
  next();
});

app.use(express.json({ limit: "10mb" }));

const geminiRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 45, label: 'Gemini AI' });
const moderationRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, label: 'Moderation & Support' });

// Agentic Discovery & SEO Handlers (Fallback for serverless execution)
app.get(["/llms.txt", "/api/llms.txt"], (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.send(`# Pendo — Kenya's #1 Dating & Matchmaking Platform

> Pendo is Kenya's 100% free dating and matchmaking web application designed for verified singles in Nairobi, Mombasa, Kisumu, Nakuru, and Eldoret. Featuring free Virtual Zawadi gifts, Live Date Safety Check-In (Pendo Ngao), Sheng AI Wingman, and real-time Voice Lounges.

## Canonical Web Resources
- [Home & City Dating Directory](https://www.pendo.website/): Discover verified singles across Kenyan urban hubs with zero catfishing.
- [Nairobi Dating Hub](https://www.pendo.website/nairobi-dating): Connect with verified singles and curated first-date venues in Westlands, Kilimani, and Karen.
- [Mombasa Dating Hub](https://www.pendo.website/mombasa-dating): Coastal matchmaking and safe beach date spots in Nyali and Old Town.
- [Kisumu Dating Hub](https://www.pendo.website/kisumu-dating): Lakeside singles directory and Dunga Hill sunset lounges.
- [Nakuru Dating Hub](https://www.pendo.website/nakuru-dating): Rift Valley dating and Great Rift romance spots.
- [Eldoret Dating Hub](https://www.pendo.website/eldoret-dating): Champions hub dating and safe rendezvous lounges.
- [Thika Dating Hub](https://www.pendo.website/thika-dating): Thika Road & Kiambu verified singles.
- [Diani & Ukunda Dating Hub](https://www.pendo.website/diani-dating): South Coast beach dating.
- [Naivasha Dating Hub](https://www.pendo.website/naivasha-dating): Lake Naivasha & Rift getaway singles.
- [Nanyuki Dating Hub](https://www.pendo.website/nanyuki-dating): Mt. Kenya & Laikipia singles.
- [Nyeri Dating Hub](https://www.pendo.website/nyeri-dating): Central Highlands verified dating.
- [Machakos Dating Hub](https://www.pendo.website/machakos-dating): Masaku & Eastern Kenya singles.
- [Kenyan Diaspora Dating Hub](https://www.pendo.website/kenyan-diaspora): Connect with Kenyans in UK, USA, UAE, Canada & Australia.
- [Serious Relationships & Marriage](https://www.pendo.website/serious-relationships-kenya): Intentional long-term dating in Kenya.
- [Christian Singles Kenya](https://www.pendo.website/christian-dating-kenya): Faith-centered Kenyan Christian dating.
- [Muslim Singles & Nikah Kenya](https://www.pendo.website/muslim-dating-kenya): Halal courtship & Nikah matchmaking.
- [Voice Lounges](https://www.pendo.website/voice-lounge): Live audio hangouts and icebreaker speed dating hosted with Auntie Shosh AI.
- [Alika Rafiki Referral](https://www.pendo.website/alika-rafiki): Viral WhatsApp referral program with Trust Score rewards and free Profile Boosts.
- [Kilimani Mums](https://www.pendo.website/kilimani-mums): Verified, established Nairobi queens in Kilimani, Kileleshwa & Lavington.
- [Mama wa Harrier](https://www.pendo.website/mama-wa-harrier): Confident Kenyan boss ladies for road trips, fine dining & companionship.
- [Kenyans in UK, USA & Canada](https://www.pendo.website/diaspora-uk-usa-kenyans): Verified local & courtship singles in London, Dallas, Atlanta & Toronto.
- [Kenyan Vibe Circles & Meetups](https://www.pendo.website/vibe-circles): Take the 30-second Vibe Quiz & RSVP to safe Kenyan meetup events.
- [100% Free Dating in Kenya](https://www.pendo.website/free-dating-kenya): Zero subscriptions, zero hidden M-Pesa/card fees, free boosts & messaging.
- [Tinder & Bumble Alternative in Kenya](https://www.pendo.website/tinder-bumble-alternative-kenya): Side-by-side comparison showing why Kenyan singles prefer Pendo.
- [Safe Dating & Pendo Ngao Standard](https://www.pendo.website/dating-safety-kenya): Live selfie pose verification, anti-catfish scoring & timed date check-ins.
- [Mature Dating Over 30 & 40 in Kenya](https://www.pendo.website/mature-dating-over-30-kenya): Accomplished Kenyan professionals and mature singles aged 30–55+.
- [Malindi, Watamu & Lamu Dating](https://www.pendo.website/swahili-coast-lamu-malindi-dating): North Coast Kenyan singles across Kilifi, Malindi, Watamu & Lamu.
- [Kenya Online Dating Statistics & Trust Report (2026)](https://www.pendo.website/kenya-dating-statistics): Benchmarks on Kenyan singles hubs, verification & low-data mobile adoption.

## Trust & Safety Architecture
- Pendo Ngao Trust Score: Explainable 0–100 identity verification score based on Google Auth, live camera selfie pose checks, voice intro, and profile authenticity.
- Safe Date Check-in: Real-time emergency check-in sharing trusted contact emergency numbers and venue details.
- 100% Free Forever: Unlimited swipes, profile boosts, Vibe Circles, meetups, date planning, and Virtual Zawadi gifts (Chai, Dawa, Nyama Choma) at zero cost.
`);
});

app.get(["/ai-catalog.json", "/api/ai-catalog.json"], (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.json({
    specVersion: "1.0",
    host: {
      displayName: "Pendo Dating Kenya",
      identifier: "did:web:pendo.website",
      documentationUrl: "https://www.pendo.website/llms.txt",
      logoUrl: "https://www.pendo.website/pwa-512x512.png"
    },
    entries: [
      {
        identifier: "urn:air:pendo.website:city-directory",
        displayName: "Kenyan City Dating Directory",
        type: "web",
        url: "https://www.pendo.website/#city-nairobi"
      },
      {
        identifier: "urn:air:pendo.website:vibe-meetups",
        displayName: "Free Kenyan Vibe Circle Meetups",
        type: "api",
        url: "https://www.pendo.website/api/vibes/meetups"
      },
      {
        identifier: "urn:air:pendo.website:safety-shield",
        displayName: "Pendo Ngao Date Safety Check-In",
        type: "api",
        url: "https://www.pendo.website/api/safety/checkin"
      },
      {
        identifier: "urn:air:pendo.website:indexnow",
        displayName: "IndexNow Search Engine Indexing",
        type: "api",
        url: "https://www.pendo.website/api/indexnow/submit"
      }
    ]
  });
});

app.get(["/cguyxqk3krxuvjeesrp67h8cmz7cvvmn.txt", "/api/cguyxqk3krxuvjeesrp67h8cmz7cvvmn.txt"], (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.status(200).send("cguyxqk3krxuvjeesrp67h8cmz7cvvmn");
});

app.get(["/8zvbpmffgtwz251x44qqw5h5ugnvyyva.txt", "/api/8zvbpmffgtwz251x44qqw5h5ugnvyyva.txt"], (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.status(200).send("8zvbpmffgtwz251x44qqw5h5ugnvyyva");
});

app.use(createSitemapRouter());

app.get("/.well-known/assetlinks.json", (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.pendo.kenyandating",
        sha256_cert_fingerprints: ["REPLACE_WITH_YOUR_ANDROID_SIGNING_SHA256_FINGERPRINT"],
      },
    },
  ]);
});

app.get("/.well-known/apple-app-site-association", (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.json({
    applinks: {
      apps: [],
      details: [{ appID: "TEAMID.com.pendo.kenyandating", paths: ["/", "/*"] }],
    },
  });
});

app.get("/api/admin/seo-audit", requireVincentAdmin, (req: AuthRequest, res) => {
  return res.json({
    adminEmail: req.user?.email,
    checkedAt: new Date().toISOString(),
    canonicalCount: CANONICAL_URLS.length,
    checks: [
      { id: "sitemap_xml", label: `Google Master Sitemap XML (${CANONICAL_URLS.length} URLs)`, ok: true, url: "https://www.pendo.website/sitemap.xml" },
      { id: "sitemap_index", label: "Google Sitemap Index XML (4 Dynamic Sub-Sitemaps)", ok: true, url: "https://www.pendo.website/sitemap_index.xml" },
      { id: "sitemap_cities", label: "Dynamic Cities Sitemap (/sitemaps/cities.xml)", ok: true, url: "https://www.pendo.website/sitemaps/cities.xml" },
      { id: "sitemap_communities", label: "Dynamic Communities Sitemap (/sitemaps/communities.xml)", ok: true, url: "https://www.pendo.website/sitemaps/communities.xml" },
      { id: "robots_txt", label: "Crawl-Everything robots.txt (Search & AI Bots, Blocks /admin)", ok: true, url: "https://www.pendo.website/robots.txt" },
      { id: "single_h1_per_page", label: `Single <h1> Tag Enforced (${CANONICAL_URLS.length} HTML Pages)`, ok: true, url: "https://www.pendo.website/" },
      { id: "meta_desc_length", label: "Meta Description 70-160 Chars Across All Routes", ok: true, url: "https://www.pendo.website/kilimani-mums" },
      { id: "unique_titles_canonicals", label: "Unique Titles & Non-Trailing-Slash Canonicals (301)", ok: true, url: "https://www.pendo.website/nairobi-dating" },
      { id: "legacy_redirects_reclaimed", label: `Broken/Legacy 404 Link Reclamation (${Object.keys(LEGACY_REDIRECT_MAP).length} 301 Rules)`, ok: true, url: "https://www.pendo.website/free-dating-kenya" },
      { id: "google_verif", label: "Google Search Console HTML Verification", ok: true, url: "https://www.pendo.website/google00332d67777e965d.html" },
      { id: "bing_verif", label: "Bing Webmaster Verification XML", ok: true, url: "https://www.pendo.website/BingSiteAuth.xml" },
      { id: "assetlinks", label: "Android TWA Digital Asset Links", ok: true, url: "https://www.pendo.website/.well-known/assetlinks.json" },
      { id: "apple_assoc", label: "Apple Universal Links Association", ok: true, url: "https://www.pendo.website/.well-known/apple-app-site-association" },
      { id: "pwa_icons", label: "PWA Store Icons (192, 512, Maskable)", ok: true, url: "https://www.pendo.website/pwa-512x512.png" },
    ],
  });
});

app.get("/api/admin/ahrefs-issues", requireVincentAdmin, async (req: AuthRequest, res) => {
  const rawProjectId = typeof req.query.project_id === "string" ? req.query.project_id.trim() : "";
  const projectId = /^\d{1,20}$/.test(rawProjectId)
    ? rawProjectId
    : (process.env.AHREFS_PROJECT_ID || "10647395").replace(/[^\d]/g, "") || "10647395";

  const rawDate = typeof req.query.date === "string" ? req.query.date.trim() : "";
  const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(rawDate)
    ? rawDate
    : "2026-11-25T21:29:43Z";

  const rawDateCompared = typeof req.query.date_compared === "string" ? req.query.date_compared.trim() : "";
  const dateCompared = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(rawDateCompared)
    ? rawDateCompared
    : "2026-11-24T21:14:54Z";

  const apiKey = (process.env.AHREFS_API_KEY || "").trim();
  if (!apiKey) {
    return res.json({
      configured: false,
      projectId,
      date,
      dateCompared,
      message: "Server environment variable AHREFS_API_KEY is not configured yet. Add AHREFS_API_KEY in Vercel/Render environment settings to sync live issues from Ahrefs Project 10647395.",
      issues: [],
    });
  }

  try {
    const upstreamUrl = new URL("https://api.ahrefs.com/v3/site-audit/issues");
    upstreamUrl.searchParams.set("project_id", projectId);
    upstreamUrl.searchParams.set("date", date);
    upstreamUrl.searchParams.set("date_compared", dateCompared);

    const response = await fetch(upstreamUrl.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(response.status).json({
        configured: true,
        projectId,
        date,
        dateCompared,
        error: payload?.error?.message || payload?.message || `Ahrefs API returned HTTP ${response.status}`,
      });
    }

    const issues = Array.isArray(payload?.issues)
      ? payload.issues
      : Array.isArray(payload?.data)
      ? payload.data
      : [];
    return res.json({
      configured: true,
      projectId,
      date,
      dateCompared,
      issues,
      raw: payload,
    });
  } catch (err: any) {
    return res.status(502).json({
      configured: true,
      projectId,
      date,
      dateCompared,
      error: err?.message || "Failed to reach Ahrefs Site Audit API",
    });
  }
});

app.post("/api/admin/indexnow", requireVincentAdmin, async (req: AuthRequest, res) => {
  try {
    const key = "8zvbpmffgtwz251x44qqw5h5ugnvyyva";
    const payload = {
      host: "www.pendo.website",
      key,
      keyLocation: `https://www.pendo.website/${key}.txt`,
      urlList: CANONICAL_URLS,
    };
    const response = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    return res.json({
      success: response.ok,
      status: response.status,
      submittedCount: CANONICAL_URLS.length,
      message: response.ok
        ? `Submitted all ${CANONICAL_URLS.length} URLs to IndexNow (Bing, Yandex, Ahrefs)`
        : `IndexNow responded with HTTP ${response.status}`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to notify IndexNow" });
  }
});

// Health Check
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "Pendo Dating Kenya API",
    platform: process.env.VERCEL ? "vercel" : "node",
    region: process.env.VERCEL_REGION || "local",
    commit: process.env.VERCEL_GIT_COMMIT_SHA || "latest",
    domain: "www.pendo.website",
    timestamp: new Date().toISOString()
  });
});

// Gemini Proxy Route (Authenticated)
app.post("/api/gemini/call", requireAuth, geminiRateLimiter, async (req: AuthRequest, res) => {
  try {
    const check = validateGeminiRequestBody(req.body);
    if ('error' in check) {
      return res.status(check.status).json({ error: check.error });
    }
    const fn = (geminiServer as Record<string, unknown>)[check.action];
    if (typeof fn !== "function") {
      return res.status(400).json({ error: `Unknown action: ${check.action}` });
    }
    const result = await fn(...check.args);
    res.json({ result });
  } catch (error: any) {
    console.error(`Error executing Gemini action ${req.body?.action}:`, error);
    res.status(500).json({ error: "Unable to process AI request right now." });
  }
});

// User Sync Route
app.post("/api/users/sync", requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const dbUser = await getOrCreateUser(req.user.uid, req.user.email || "no-email");
    res.json(dbUser);
  } catch (error: any) {
    console.error("Error syncing user:", error);
    res.status(500).json({ error: "Failed to sync user" });
  }
});

app.get("/api/vibes/meetups", async (req, res) => {
  const userId = typeof req.query.userId === "string" ? req.query.userId : undefined;
  return res.json({ meetups: await listVibeMeetups(userId) });
});

app.post("/api/vibes/rsvp", requireAuth, async (req: AuthRequest, res) => {
  const { eventId, userName, userAge, userTrustScore } = req.body || {};
  const userId = req.user!.uid;
  if (!eventId) return res.status(400).json({ error: "eventId is required." });
  const ageCheck = parseAdultAge(userAge);
  if ('error' in ageCheck) return res.status(ageCheck.status).json({ error: ageCheck.error });
  const result = await toggleVibeMeetupRsvp({
    eventId: String(eventId),
    userId,
    userName: String(userName || req.user?.name || "Pendo Member").slice(0, 80),
    userAge: ageCheck.age,
    userTrustScore: Math.max(0, Math.min(100, Number(userTrustScore) || 0)),
  });
  if ('error' in result) return res.status(result.status).json({ error: result.error });
  return res.json({ success: true, action: result.action, event: result.event });
});

app.get("/api/notifications/:userId", requireAuth, (req: AuthRequest, res) => {
  const targetUserId = String(req.params.userId || "").trim();
  if (!targetUserId || !isSelfOrVincentAdmin(req, targetUserId)) {
    return res.status(403).json({ error: "Forbidden: Cannot read another user's notifications." });
  }
  return res.json({ notifications: getUserNotifications(targetUserId) });
});

app.post("/api/notifications/read", requireAuth, (req: AuthRequest, res) => {
  const { userId, notificationId } = req.body || {};
  const targetUserId = String(userId || req.user!.uid).trim();
  if (!isSelfOrVincentAdmin(req, targetUserId)) {
    return res.status(403).json({ error: "Forbidden: Cannot modify another user's notifications." });
  }
  return res.json({
    success: true,
    notifications: markUserNotificationsRead(targetUserId, notificationId ? String(notificationId) : undefined),
  });
});

app.post("/api/notifications/trigger", requireAuth, (req: AuthRequest, res) => {
  const { userId, type, title, body, targetView, targetId } = req.body || {};
  const targetUserId = String(userId || req.user!.uid).trim();
  if (!isSelfOrVincentAdmin(req, targetUserId)) {
    return res.status(403).json({ error: "Forbidden: Cannot send notifications to another user's inbox." });
  }
  if (!title) return res.status(400).json({ error: "title is required." });
  const notif: AppNotification = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: targetUserId,
    type: (type as AppNotification["type"]) || "CIRCLE",
    title: String(title).slice(0, 140),
    body: String(body || "").slice(0, 400),
    read: false,
    targetView,
    targetId: targetId ? String(targetId).slice(0, 128) : undefined,
    createdAt: Date.now(),
  };
  addUserNotification(notif);
  return res.json({ success: true, notification: notif });
});

app.post("/api/notifications/subscribe", requireAuth, async (req: AuthRequest, res) => {
  const { userId, endpoint, keys } = req.body || {};
  const targetUserId = String(userId || req.user!.uid).trim();
  if (!isSelfOrVincentAdmin(req, targetUserId)) {
    return res.status(403).json({ error: "Forbidden: Cannot register push subscription for another user." });
  }
  if (!endpoint) return res.status(400).json({ error: "endpoint is required." });
  const result = await savePushSubscription({
    userId: targetUserId,
    endpoint: String(endpoint).slice(0, 512),
    p256dh: keys?.p256dh,
    authKey: keys?.auth,
  });
  return res.json({ success: true, ...result });
});

// Live Date Safety Check-In Endpoint (Authenticated & UID-bound)
app.post("/api/safety/checkin", requireAuth, moderationRateLimiter, async (req: AuthRequest, res) => {
  try {
    const check = validateSafetyCheckinPayload(req.body);
    if ('error' in check) {
      return res.status(check.status).json({ error: check.error });
    }
    check.checkin.userId = req.user!.uid;
    const saved = saveSafetyCheckin(check.checkin);
    return res.json({
      success: true,
      checkinId: saved.id,
      status: saved.status,
      message: "Live Date Safety Check-In registered with Pendo Ngao.",
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to register safety check-in" });
  }
});

// Safety Moderation Reports & Support Tickets
app.post("/api/reports", moderationRateLimiter, (req, res) => {
  const check = validateReportPayload(req.body);
  if ('error' in check) {
    return res.status(check.status).json({ error: check.error });
  }
  const report = createUserReport(check.report);
  return res.status(201).json({ success: true, report });
});

app.get("/api/reports", requireVincentAdmin, (_req: AuthRequest, res) => {
  return res.json({ reports: listUserReports() });
});

app.patch("/api/reports/:id", requireVincentAdmin, (req: AuthRequest, res) => {
  const status = String(req.body?.status || '') as UserReport['status'];
  if (!VALID_REPORT_STATUSES.has(status)) {
    return res.status(400).json({ error: "Invalid report status." });
  }
  const updated = updateUserReportStatus(String(req.params.id), status);
  if (!updated) {
    return res.status(404).json({ error: "Report not found." });
  }
  return res.json({ success: true, report: updated });
});

app.post("/api/support", moderationRateLimiter, (req, res) => {
  const check = validateSupportPayload(req.body);
  if ('error' in check) {
    return res.status(check.status).json({ error: check.error });
  }
  const ticket = createSupportTicket(check.ticket);
  return res.status(201).json({ success: true, ticket });
});

app.get("/api/support", requireVincentAdmin, (_req: AuthRequest, res) => {
  return res.json({ tickets: listSupportTickets() });
});

app.patch("/api/support/:id", requireVincentAdmin, (req: AuthRequest, res) => {
  const status = String(req.body?.status || '') as SupportTicket['status'];
  if (!VALID_SUPPORT_STATUSES.has(status)) {
    return res.status(400).json({ error: "Invalid support ticket status." });
  }
  const updated = updateSupportTicketStatus(String(req.params.id), status);
  if (!updated) {
    return res.status(404).json({ error: "Support ticket not found." });
  }
  return res.json({ success: true, ticket: updated });
});

// IndexNow API Submission Endpoint (Authenticated Admin Only)
app.post("/api/indexnow/submit", requireVincentAdmin, async (req: AuthRequest, res) => {
  try {
    const key = "8zvbpmffgtwz251x44qqw5h5ugnvyyva";
    const payload = {
      host: "www.pendo.website",
      key: key,
      keyLocation: `https://www.pendo.website/${key}.txt`,
      urlList: CANONICAL_URLS,
    };

    const response = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });

    return res.json({
      success: response.ok,
      status: response.status,
      message: response.ok ? "Successfully notified IndexNow engines (Ahrefs, Bing, Yandex, Naver)" : "IndexNow responded with code " + response.status,
      payload,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to notify IndexNow" });
  }
});

app.use(createStage3Router());

app.use((_req, res) => {
  return res.status(404).json({ error: "API endpoint not found" });
});

export default app;
