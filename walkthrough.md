# Security Summary

**Reviewed Files**: 34
**Issues Resolved**: 11

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Permissive CORS Reflection | `server.ts`, `api/index.ts` | 189, 23 | Any `Origin` header was echoed back in `Access-Control-Allow-Origin` and unknown origins received `*`. | High | Fixed | Replaced dynamic reflection with a strict domain allowlist (`www.pendo.website`, `pendo.website`, Vercel preview URLs, AI Studio previews, and localhost) via `applyStrictCorsHeaders` in `src/lib/backendSecurity.ts`. |
| Unauthenticated WebSocket & Notification/Admin APIs | `server.ts`, `api/index.ts`, `src/middleware/auth.ts`, `hooks/useRealtimeNotifications.ts` | 82, 241, 288 | `/ws/events`, `/api/gemini/call`, `/api/vibes/rsvp`, `/api/safety/checkin`, `/api/notifications/*`, and `/api/indexnow/submit` lacked Firebase ID token authentication and ownership checks. | High | Fixed | Required `verifyFirebaseIdToken` + origin check on `/ws/events`, attached `requireAuth` + `isSelfOrVincentAdmin` / `req.user!.uid` binding across member endpoints, rejected anonymous Firebase tokens, and gated `/api/indexnow/submit` with `requireVincentAdmin`. |
| Unbounded Dynamic AI Proxy Dispatch | `server.ts`, `api/index.ts` | 709, 303 | `/api/gemini/call` invoked exported module properties dynamically without authentication, allowlist, argument length/byte bounds, or per-IP throttling. | High | Fixed | Added `requireAuth`, `ALLOWED_GEMINI_ACTIONS` allowlist, argument array/payload byte limits (`validateGeminiRequestBody`), and sliding-window rate limiting (`429`) across both Express and Vercel handlers. |
| Prompt Injection Surface in AI Helpers | `services/geminiServerService.ts` | 68–943 | 16 Gemini helpers interpolated raw user strings (bios, questions, Slang/Red-Flag reports, venue queries) directly into prompt templates without system/data isolation. | Medium | Fixed | Wrapped user inputs in explicit XML data boundaries (`<profile_data>`, `<user_request>`, `<red_flag_report>`, etc.), clipped field lengths with `clipStr`/`clipArr`, and moved behavioral instructions into `config.systemInstruction`. |
| Underage / Missing Age Default on Vibe Meetups | `server.ts`, `api/index.ts`, `src/db/ledger.ts` | 248, 345, 72 | Missing `userAge` on `/api/vibes/rsvp` silently defaulted to `18`, allowing unverified or underage requests to pass the 18+ age check. | High | Fixed | Enforced explicit integer `18–99` validation via `parseAdultAge` in both server entrypoints and in `toggleVibeMeetupRsvp`, returning HTTP `403` when missing or `< 18`. |
| Unvalidated Safety Check-In & Missing Moderation API | `server.ts`, `api/index.ts` | 351, 397 | `/api/safety/checkin` accepted arbitrary empty bodies and `/api/reports` + `/api/support` endpoints were missing on the backend. | Medium | Fixed | Added `requireAuth`, UID binding, `validateSafetyCheckinPayload`, bounded stores in `src/db/ledger.ts`, rate-limited `POST /api/reports` & `POST /api/support`, and gated `GET`/`PATCH` moderation endpoints behind verified owner admin authentication. |
| Silent `<18` Age Clamping & PII Placement | `components/ProfileSetup.tsx`, `App.tsx`, `services/firebase.ts` | — | Underage onboarding inputs were silently bumped to `18` instead of rejected, and sensitive `email`/`birthYear` fields were stored on public user documents. | High | Fixed | Blocked `< 18` ages with an explicit rejection toast and prevented profile advancement; moved `email` and `birthYear` into `/users/{uid}/private/info` and extended deletion cascade across subcollections. |
| Open / Unbounded Firestore & Storage Rules | `firestore.rules`, `storage.rules` | — | Anonymous auth tokens could satisfy `isSignedIn()`, arbitrary counter jumps were permitted, 1-on-1 DM sessions could mutate participants/delete, `COMMUNITY` posts/events skipped membership verification, and circle Storage uploads were flat under `/circles/{circleId}/`. | High | Fixed | Excluded `anonymous` provider in `isSignedIn()`, enforced `isCounterDeltaValid (+/-1)` across counters, locked 1-on-1 DM deletion/participants, gated `COMMUNITY` visibility on `/circles/{circleId}/members/{uid}`, and scoped Storage circle gallery writes to `/circles/{circleId}/{userId}/{fileName}`. |
| `/api/users/sync` Crash Without Postgres Config | `src/db/users.ts` | 6 | Calling `/api/users/sync` threw HTTP 500 when `DATABASE_URL`/`SQL_HOST` were absent in Firestore-primary deployments. | Medium | Fixed | Added `hasPostgresConfig()` guard returning a clean `{ uid, email, synced: false, storage: 'firestore-primary' }` response. |
| Discovery Pagination Starvation & Chat N+1 Queries | `services/pendoDataService.ts`, `services/socialService.ts` | — | Profile pagination fetched exact small batches before client-side filters; chat session listener performed sequential `await getDoc` in loops; event RSVP counter lacked atomic transaction clamping. | Medium | Fixed | Added `Math.min(40, pageSize * 3)` overfetch + slice in `fetchDiscoverableProfilesPage`, 5-minute TTL `partnerProfileCache` with `Promise.all` in `subscribeToUserChatSessions`, `getCountFromServer` for admin user count, persisted chat emoji reactions, and atomic `runTransaction` in `rsvpToEvent`. |
| Uncleaned Expired 24h Stories & Sample Audio Mislabeling | `src/lib/stage3JobsService.ts`, `components/VoiceLounge.tsx` | 490, 29 | Server cron did not sweep expired `stories`, and default sample audio rooms displayed `"Live Call"` badges despite using local Web Audio synthesis. | Low | Fixed | Extended `EPHEMERAL_VOICE_ROOM_CLEANUP` to remove expired `stories` alongside expired `voiceRooms`, and labeled mock lounge rooms explicitly as `"Sample Preview · Local Audio"`. |

### Safeguards Verified & Remaining Follow-Ups
| Area | File | Status | How It's Protected / Next Action |
|---|---|---|---|
| API Keys & Secrets | `services/geminiServerService.ts`, `vite.config.ts` | Verified | `GEMINI_API_KEY` and `AHREFS_API_KEY` are read solely in server routes (`process.env`) and never bundled into browser code. |
| Admin Route Isolation | `src/middleware/auth.ts`, `src/lib/adminAuth.ts` | Verified | All `/api/admin/*`, `/api/indexnow/submit`, `GET/PATCH /api/reports`, and `GET/PATCH /api/support` routes verify Firebase ID tokens and require `email_verified === true` matching the verified owner account. |
| Firestore Rules Deployment | `firestore.rules` | Verified | Verified locally (`0` ESLint security errors, Stage 1–7 rule invariant tests passed) and deployed to project `lexical-apex-gqvh5` (`ai-studio-389731fa-e167-47fb-8cea-296d2b765f81`). |
| Transitive Package Advisories | `package-lock.json` | Needs Follow-Up | `npm audit --omit=dev` flagged 25 production transitive advisories (4 critical, 8 high, 13 moderate) inside upstream SDK trees (`express`/`qs`/`body-parser`/`proxy-addr`, `ws` `8.0.0–8.22.2`, `firebase`/`@firebase/firestore`, `firebase-admin`/`@google-cloud/storage`); upgrade upstream minor/patch trees safely via staged lockfile updates. |

## PoC Verification

### 1. Strict Origin Allowlist on API Requests
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Origin Origin Reflection |
| Impact | High |
| Affected File | `src/lib/backendSecurity.ts:25`, `server.ts:189`, `api/index.ts:23` |
| Test Scenario | `OPTIONS /api/admin/seo-audit` with `Origin: https://evil.example.com` |

#### How It Was Fixed
Replaced header echo logic with an explicit exact-origin, `.vercel.app`, and AI Studio preview regex allowlist check (`isAllowedOrigin`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request with `Origin: https://evil.example.com` hits Express / Vercel CORS middleware | Enters `applyStrictCorsHeaders` |
| 2 | `isAllowedOrigin('https://evil.example.com')` evaluates exact set and regex (`src/lib/backendSecurity.ts:16`) | Returns `false` |
| 3 | Middleware checks `req.method === 'OPTIONS'` (`src/lib/backendSecurity.ts:34`) | Returns HTTP `403` with no `Access-Control-Allow-Origin` header |

#### Conclusion
**Fix Verified** - Untrusted third-party origins can no longer receive credentialed or wildcard cross-origin headers from `/api/*`.

---

### 2. Strict Action Allowlist, Authentication & Payload Bounds on AI Proxy
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated AI Proxy & Arbitrary Exported Function Lookup |
| Impact | High |
| Affected File | `src/middleware/auth.ts:27`, `src/lib/backendSecurity.ts:51`, `server.ts:709`, `api/index.ts:303` |
| Test Scenario | Unauthenticated `POST /api/gemini/call` or `{ "action": "constructor", "args": [] }` |

#### How It Was Fixed
Added `requireAuth` rejecting missing/anonymous tokens (`401`), `ALLOWED_GEMINI_ACTIONS` `Set`, argument count/type checks, serialized byte caps, and a sliding-window per-IP rate limiter (`45` requests/minute).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/gemini/call` enters `requireAuth` (`src/middleware/auth.ts:27`) | Unauthenticated or anonymous callers receive HTTP `401` |
| 2 | Authenticated request passes `geminiRateLimiter` (`server.ts:709`) | Blocks bursts over 45 req/min with HTTP `429` |
| 3 | Handler calls `validateGeminiRequestBody(req.body)` (`src/lib/backendSecurity.ts:76`) | Unknown action `"constructor"` fails allowlist check (`400`) |

#### Conclusion
**Fix Verified** - Only signed-in, non-anonymous accounts can invoke the 22 explicitly listed AI actions with bounded arguments and per-IP throttling.

---

### 3. Authenticated WebSocket `/ws/events` & Ownership-Scoped Notification Routes
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-User Event Subscription & Unauthenticated Notification Read/Trigger |
| Impact | High |
| Affected File | `src/middleware/auth.ts:10,51`, `server.ts:82,288`, `api/index.ts` |
| Test Scenario | Connecting to `/ws/events?userId=victim` without a valid Firebase token or calling `GET /api/notifications/victim` as another user |

#### How It Was Fixed
Added Firebase ID token verification (`verifyFirebaseIdToken`) and origin checks on WebSocket upgrades, plus `requireAuth` and `isSelfOrVincentAdmin` checks on all `/api/notifications/*` routes.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | WebSocket client opens `/ws/events?userId=victim` with bad/empty `token` (`server.ts:97`) | `verifyFirebaseIdToken` returns `null`; socket closes with `4401 Unauthorized` |
| 2 | Caller authenticates as `attacker` and specifies `userId=victim` (`server.ts:102`) | `requestedUserId !== decoded.uid` closes socket with `4403 Forbidden` |
| 3 | Caller sends `GET /api/notifications/victim` with `attacker` Bearer token (`server.ts:290`) | `isSelfOrVincentAdmin(req, 'victim')` returns `false` -> HTTP `403` |

#### Conclusion
**Fix Verified** - Users can only subscribe to and modify their own real-time notifications (or admin via verified owner claim).

---

### 4. Adult-Only 18+ & Authenticated UID Binding on Meetups and Safety Check-Ins
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Request / Spoofable `userId` & Underage Age Fallback |
| Impact | High |
| Affected File | `src/lib/backendSecurity.ts:144`, `server.ts:241,351`, `api/index.ts`, `src/db/ledger.ts:70` |
| Test Scenario | `POST /api/vibes/rsvp` omitting auth token, spoofing `userId`, or sending `userAge: 16` |

#### How It Was Fixed
Protected `/api/vibes/rsvp` and `/api/safety/checkin` with `requireAuth`, forced `userId = req.user!.uid` from the verified token, and enforced strict `parseAdultAge(userAge)` (`18..99`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated caller sends `POST /api/vibes/rsvp` (`server.ts:241`) | `requireAuth` rejects with HTTP `401` |
| 2 | Authenticated caller omits `userAge` or supplies `16` (`server.ts:248`) | `parseAdultAge` returns HTTP `403` |
| 3 | Authenticated adult sends spoofed `body.userId` (`server.ts:244,357`) | Server overrides with `req.user!.uid` |

#### Conclusion
**Fix Verified** - Missing/underage ages are blocked (`403`) and server-side records always bind to the authenticated Firebase UID.

---

### 5. Firestore Counter Bounds, DM Protection, COMMUNITY Gate & Scoped Storage
#### Summary
| Field | Value |
|---|---|
| Issue Type | Arbitrary Counter Tampering, Anonymous Bypass & Ungated Community Visibility |
| Impact | High |
| Affected File | `firestore.rules:15,21,675,1220,1492`, `storage.rules:9,81` |
| Test Scenario | Anonymous token write, setting `likesCount: 999999`, deleting a 1-on-1 DM session, or reading `COMMUNITY` post without circle membership |

#### How It Was Fixed
Excluded `anonymous` auth in `isSignedIn()`, enforced `isCounterDeltaValid (+/-1)` across all social/circle/event counters, blocked non-admin deletion/participant mutation on 1-on-1 DM `chatSessions`, required circle membership for `COMMUNITY` posts/events, and scoped circle Storage paths by uploader UID.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Anonymous Firebase session attempts Firestore/Storage access (`firestore.rules:19`, `storage.rules:11`) | `sign_in_provider != 'anonymous'` denies access |
| 2 | Member sends update jumping `posts/{id}.likesCount` by `+50` (`firestore.rules:1256`) | `isCounterDeltaValid` fails `newVal <= oldVal + 1` -> `PERMISSION_DENIED` |
| 3 | Non-member reads `COMMUNITY` post (`firestore.rules:1226`) | `exists(/circles/{circleId}/members/{uid})` fails -> `PERMISSION_DENIED` |

#### Conclusion
**Fix Verified** - Verified via ESLint static rules analysis (`0` errors) and automated rules invariant suite (`firestore.rules.test.ts`).

