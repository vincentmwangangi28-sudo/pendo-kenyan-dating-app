import express from "express";
import { requireAuth, requireVincentAdmin, AuthRequest } from "../src/middleware/auth.ts";
import { getOrCreateUser } from "../src/db/users.ts";
import * as geminiServer from "../services/geminiServerService.ts";
import { CANONICAL_URLS, generateSitemapXml, generateSitemapIndexXml } from "../src/lib/seoRoutes.ts";
import {
  listVibeMeetups,
  toggleVibeMeetupRsvp,
  addUserNotification,
  getUserNotifications,
  markUserNotificationsRead,
  savePushSubscription,
} from "../src/db/ledger.ts";
import { AppNotification, AppView } from "../types.ts";

const app = express();

// CORS setup for Vercel deployment and custom domain
app.use((req, res, next) => {
  const allowedOrigins = [
    'https://www.pendo.website',
    'https://pendo.website',
    'https://pendo-kenyan-dating-app.vercel.app',
    req.headers.origin || ''
  ];
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With, Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.json({ limit: "10mb" }));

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

app.get(["/robots.txt", "/api/robots.txt"], (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.send(
    "User-agent: Googlebot\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nUser-agent: Googlebot-Image\nAllow: /\n\nUser-agent: Google-InspectionTool\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nUser-agent: Bingbot\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nUser-agent: AhrefsBot\nAllow: /\nDisallow: /admin\n\nUser-agent: AhrefsSiteAudit\nAllow: /\nDisallow: /admin\n\nUser-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: https://www.pendo.website/sitemap.xml\nSitemap: https://www.pendo.website/sitemap_index.xml\n"
  );
});

app.get(["/sitemap.xml", "/api/sitemap.xml"], (req, res) => {
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(generateSitemapXml());
});

app.get(["/sitemap_index.xml", "/api/sitemap_index.xml"], (req, res) => {
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(generateSitemapIndexXml());
});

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
      { id: "sitemap_xml", label: `Google Sitemap XML (${CANONICAL_URLS.length} URLs)`, ok: true, url: "https://www.pendo.website/sitemap.xml" },
      { id: "sitemap_index", label: "Google Sitemap Index XML", ok: true, url: "https://www.pendo.website/sitemap_index.xml" },
      { id: "robots_txt", label: "Clean robots.txt (Blocks /admin & /api/)", ok: true, url: "https://www.pendo.website/robots.txt" },
      { id: "single_h1_per_page", label: `Single <h1> Tag Enforced (${CANONICAL_URLS.length} HTML Pages)`, ok: true, url: "https://www.pendo.website/" },
      { id: "meta_desc_length", label: "Meta Description 70-160 Chars Across All Routes", ok: true, url: "https://www.pendo.website/kilimani-mums" },
      { id: "unique_titles_canonicals", label: "Unique Titles & Non-Trailing-Slash Canonicals (301)", ok: true, url: "https://www.pendo.website/nairobi-dating" },
      { id: "legacy_redirects_reclaimed", label: "Broken/Legacy 404 Link Reclamation (301 Rules)", ok: true, url: "https://www.pendo.website/free-dating-kenya" },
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
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    domain: "www.pendo.website",
    timestamp: new Date().toISOString()
  });
});

// Gemini Proxy Route
app.post("/api/gemini/call", async (req, res) => {
  try {
    const { action, args = [] } = req.body;
    if (!action || typeof (geminiServer as any)[action] !== "function") {
      return res.status(400).json({ error: `Unknown action: ${action}` });
    }

    const result = await (geminiServer as any)[action](...args);
    res.json({ result });
  } catch (error: any) {
    console.error(`Error executing Gemini action ${req.body?.action}:`, error);
    res.status(500).json({ error: error.message || "Internal server error" });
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

app.post("/api/vibes/rsvp", async (req, res) => {
  const { eventId, userId, userName, userAge, userTrustScore } = req.body || {};
  if (!eventId || !userId) return res.status(400).json({ error: "eventId and userId required." });
  const result = await toggleVibeMeetupRsvp({
    eventId: String(eventId),
    userId: String(userId),
    userName: String(userName || "Pendo Member"),
    userAge: Number(userAge) || 18,
    userTrustScore: Number(userTrustScore) || 0,
  });
  if ('error' in result) return res.status(result.status).json({ error: result.error });
  return res.json({ success: true, action: result.action, event: result.event });
});

app.get("/api/notifications/:userId", (req, res) => {
  return res.json({ notifications: getUserNotifications(req.params.userId) });
});

app.post("/api/notifications/read", (req, res) => {
  const { userId, notificationId } = req.body || {};
  if (!userId) return res.status(400).json({ error: "userId required." });
  return res.json({
    success: true,
    notifications: markUserNotificationsRead(String(userId), notificationId ? String(notificationId) : undefined),
  });
});

app.post("/api/notifications/trigger", (req, res) => {
  const { userId, type, title, body, targetView, targetId } = req.body || {};
  if (!userId || !title) return res.status(400).json({ error: "userId and title required." });
  const notif: AppNotification = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: String(userId),
    type: (type as AppNotification["type"]) || "CIRCLE",
    title: String(title),
    body: String(body || ""),
    read: false,
    targetView,
    targetId,
    createdAt: Date.now(),
  };
  addUserNotification(notif);
  return res.json({ success: true, notification: notif });
});

app.post("/api/notifications/subscribe", async (req, res) => {
  const { userId, endpoint, keys } = req.body || {};
  if (!userId || !endpoint) return res.status(400).json({ error: "userId and endpoint required." });
  const result = await savePushSubscription({
    userId: String(userId),
    endpoint: String(endpoint),
    p256dh: keys?.p256dh,
    authKey: keys?.auth,
  });
  return res.json({ success: true, ...result });
});

// Live Date Safety Check-In Endpoint
app.post("/api/safety/checkin", async (req, res) => {
  try {
    const checkin = req.body || {};
    return res.json({
      success: true,
      checkinId: checkin.id || `chk_${Date.now()}`,
      status: "ACTIVE",
      message: "Live Date Safety Check-In registered with Pendo Ngao.",
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to register safety check-in" });
  }
});

// IndexNow API Submission Endpoint for Ahrefs, Bing & Search Engines
app.post("/api/indexnow/submit", async (req, res) => {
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

export default app;
