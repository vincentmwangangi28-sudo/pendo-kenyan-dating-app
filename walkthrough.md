# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Permissive CORS Reflection | `server.ts`, `api/index.ts` | 144, 21 | Any `Origin` header was echoed back in `Access-Control-Allow-Origin` and unknown origins received `*`. | High | Fixed | Replaced dynamic reflection with a strict domain allowlist (`www.pendo.website`, `pendo.website`, Vercel preview URLs, and localhost) via `applyStrictCorsHeaders` in `src/lib/backendSecurity.ts`. |
| Unbounded Dynamic AI Proxy Dispatch | `server.ts`, `api/index.ts` | 596, 306 | `/api/gemini/call` invoked exported module properties dynamically without an allowlist, argument length/byte bounds, or per-IP throttling. | High | Fixed | Added `ALLOWED_GEMINI_ACTIONS` allowlist, argument array/payload byte limits (`validateGeminiRequestBody`), and sliding-window rate limiting (`429`) across both Express and Vercel handlers. |
| Underage / Missing Age Default on Vibe Meetups | `server.ts`, `api/index.ts`, `src/db/ledger.ts` | 212, 345, 72 | Missing `userAge` on `/api/vibes/rsvp` silently defaulted to `18`, allowing unverified or underage requests to pass the 18+ age check. | High | Fixed | Enforced explicit integer `18–99` validation via `parseAdultAge` in both server entrypoints and in `toggleVibeMeetupRsvp`, returning HTTP `403` when missing or `< 18`. |
| Unvalidated Safety Check-In & Missing Moderation API | `server.ts`, `api/index.ts` | 294, 396 | `/api/safety/checkin` accepted arbitrary empty bodies and `/api/reports` + `/api/support` endpoints were missing on the backend. | Medium | Fixed | Added `validateSafetyCheckinPayload`, bounded stores in `src/db/ledger.ts`, rate-limited `POST /api/reports` & `POST /api/support`, and gated `GET`/`PATCH` moderation endpoints behind verified owner admin authentication. |
| Silent `<18` Age Clamping & PII Placement | `components/ProfileSetup.tsx`, `App.tsx`, `services/firebase.ts` | — | Underage onboarding inputs were silently bumped to `18` instead of rejected, and sensitive `email`/`birthYear` fields were stored on public user documents. | High | Fixed | Blocked `< 18` ages with an explicit rejection toast and prevented profile advancement; moved `email` and `birthYear` into the private subcollection `/users/{uid}/private/info`. |
| Open / Unbounded Firestore Rules & Queries | `firestore.rules`, `App.tsx`, `components/VoiceLounge.tsx` | — | Draft rules allowed broad reads/writes across `users`, `chatSessions`, `voiceRooms`, and unauthenticated collections, while client queries lacked `limit()` bounds. | High | Fixed | Rewrote `firestore.rules` with strict document ownership, 18+ invariants, immutable moderation flags, and zero cross-document `.get()` calls (`0` ESLint errors); added `limit(50)` / `limit(25)` bounds to listeners. |

### Safeguards Verified & Remaining Follow-Ups
| Area | File | Status | How It's Protected / Next Action |
|---|---|---|---|
| API Keys & Secrets | `services/geminiServerService.ts`, `vite.config.ts` | Verified | `GEMINI_API_KEY` and `AHREFS_API_KEY` are read solely in server routes (`process.env`) and never bundled into browser code. |
| Admin Route Isolation | `src/middleware/auth.ts`, `src/lib/adminAuth.ts` | Verified | All `/api/admin/*`, `GET/PATCH /api/reports`, and `GET/PATCH /api/support` routes verify Firebase ID tokens and require `email_verified === true` matching the verified owner account. |
| Firestore Rules Deployment | `firestore.rules` | Needs Follow-Up | Verified locally with `npx eslint firestore.rules` and `npx tsx --test firestore.rules.test.ts`; awaiting explicit owner confirmation before deploying to production Firebase. |
| Transitive Package Advisories | `package-lock.json` | Needs Follow-Up | `npm audit --omit=dev` flagged transitive advisories inside upstream SDK trees (`@google-cloud/storage` under `firebase-admin`, `body-parser`/`proxy-addr` under `express`, `ws` `<= 8.22.2`); upgrade minor/patch lockfile resolutions carefully when convenient. |

## PoC Verification

### 1. Strict Origin Allowlist on API Requests
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Origin Origin Reflection |
| Impact | High |
| Affected File | `src/lib/backendSecurity.ts:24`, `server.ts:143`, `api/index.ts:23` |
| Test Scenario | `OPTIONS /api/admin/seo-audit` with `Origin: https://evil.example.com` |

#### How It Was Fixed
Replaced header echo logic with an explicit exact-origin and `.vercel.app` regex allowlist check (`isAllowedOrigin`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request with `Origin: https://evil.example.com` hits Express / Vercel CORS middleware | Enters `applyStrictCorsHeaders` |
| 2 | `isAllowedOrigin('https://evil.example.com')` evaluates exact set and regex (`src/lib/backendSecurity.ts:17`) | Returns `false` |
| 3 | Middleware checks `req.method === 'OPTIONS'` (`src/lib/backendSecurity.ts:32`) | Returns HTTP `403` with no `Access-Control-Allow-Origin` header |

#### Conclusion
**Fix Verified** - Untrusted third-party origins can no longer receive credentialed or wildcard cross-origin headers from `/api/*`.

---

### 2. Strict Action Allowlist & Payload Bounds on AI Proxy
#### Summary
| Field | Value |
|---|---|
| Issue Type | Arbitrary Exported Function Lookup & Unbounded Payload |
| Impact | High |
| Affected File | `src/lib/backendSecurity.ts:43`, `server.ts:590`, `api/index.ts:303` |
| Test Scenario | `POST /api/gemini/call` with `{ "action": "constructor", "args": [] }` or 50+ rapid bursts |

#### How It Was Fixed
Added `ALLOWED_GEMINI_ACTIONS` `Set`, argument count/type checks, serialized byte caps, and a sliding-window per-IP rate limiter (`45` requests/minute).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/gemini/call` passes through `geminiRateLimiter` (`server.ts:590`) | Blocks bursts over 45 req/min with HTTP `429` |
| 2 | Handler calls `validateGeminiRequestBody(req.body)` (`src/lib/backendSecurity.ts:68`) | Checks `ALLOWED_GEMINI_ACTIONS.has(action)` and `Array.isArray(args)` |
| 3 | Prototype/unknown name `"constructor"` fails allowlist check | Returns HTTP `400 Unknown or unsupported action` before property lookup |

#### Conclusion
**Fix Verified** - Only the 22 explicitly listed AI actions can execute with bounded arguments and per-IP rate limits.

---

### 3. Adult-Only 18+ Enforcement on Vibe Meetup RSVPs
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing / Silent Default Age Validation |
| Impact | High |
| Affected File | `src/lib/backendSecurity.ts:137`, `server.ts:205`, `api/index.ts:337`, `src/db/ledger.ts:70` |
| Test Scenario | `POST /api/vibes/rsvp` omitting `userAge` or sending `userAge: 16` |

#### How It Was Fixed
Replaced `Number(userAge) || 18` with strict `parseAdultAge(userAge)` checking integer range `18..99`, backed by a matching check inside `toggleVibeMeetupRsvp`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `/api/vibes/rsvp` in `server.ts` or `api/index.ts` | Calls `parseAdultAge(userAge)` |
| 2 | `userAge === undefined` or `userAge = 16` fails `18..99` integer check (`src/lib/backendSecurity.ts:144`) | Returns `{ ok: false, status: 403 }` |
| 3 | Route immediately returns HTTP `403` without mutating RSVP state | **Blocked Safely** |

#### Conclusion
**Fix Verified** - Missing or underage ages are strictly blocked with HTTP `403` instead of defaulting to `18`.

---

### 4. Protected Moderation & Support Queue Endpoints
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Server Endpoints & Admin Access Boundary |
| Impact | Medium |
| Affected File | `server.ts:305`, `api/index.ts:406`, `src/middleware/auth.ts:31` |
| Test Scenario | Unauthenticated `GET /api/reports` and `PATCH /api/support/tkt_1` |

#### How It Was Fixed
Implemented rate-limited public submission routes (`POST /api/reports`, `POST /api/support`) with strict payload validation, while gating all queue read/update routes (`GET`/`PATCH`) with `requireVincentAdmin`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated caller requests `GET /api/reports` | Hits `requireVincentAdmin` middleware (`src/middleware/auth.ts:31`) |
| 2 | Missing or unverified `Bearer` Firebase token fails verification | Returns HTTP `401` or `403` immediately |
| 3 | Validated report/ticket submissions via `POST` run through `validateReportPayload` / `validateSupportPayload` | Invalid inputs return HTTP `400`; valid records store safely |

#### Conclusion
**Fix Verified** - Community members can submit safety reports and support tickets while queue triage remains strictly restricted to the verified administrator.
