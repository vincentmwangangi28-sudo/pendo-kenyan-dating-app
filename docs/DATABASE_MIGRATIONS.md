# Pendo Database & Storage Architecture Migrations

## Overview
- **Project**: `lexical-apex-gqvh5`
- **Firestore Database ID**: `ai-studio-389731fa-e167-47fb-8cea-296d2b765f81` (named database)
- **Stage 6 Goal**: Extend Pendo's existing verified 18+ matchmaking schema into a complete social network ecosystem without breaking or deleting existing `users`, `private`, `swipes`, `matches`, `chatSessions`, `circles`, `verificationRequests`, or `notifications` collections.

---

## Collection Additions & Compatibility Strategy

| Collection Path | Purpose | Backward-Compatible Migration Notes |
|---|---|---|
| `/posts/{postId}` | Global social feed posts (`PUBLIC`, `CONNECTIONS`, `COMMUNITY`) | Additive collection; existing `/circles/{id}/posts` remain intact for legacy circle rooms while community posts link cleanly via `circleId`. |
| `/posts/{postId}/comments/{commentId}` | Threaded comments and nested replies (`parentCommentId`) | Owner/admin moderation & safe soft-removal support. |
| `/posts/{postId}/likes/{userId}` | Deterministic per-user post likes | Uses document ID `{userId}` to enforce 1-like-per-user at DB rule level. |
| `/posts/{postId}/comments/{commentId}/likes/{userId}` | Deterministic per-user comment likes | Uses document ID `{userId}` for duplicate prevention. |
| `/bookmarks/{userId}/items/{postId}` | Private user post bookmarks | Strictly readable/writable only by `userId`. |
| `/stories/{storyId}` | 24-hour expiring photo/video stories | Indexed by `expiresAt` and `authorId`; expired stories filtered in queries & purged by Cloud Function `cleanupExpiredStories`. |
| `/stories/{storyId}/views/{viewerId}` | Story viewer tracking & optional reaction | Readable by story owner & viewer (`viewerId == auth.uid`). |
| `/stories/{storyId}/likes/{userId}` | Story likes | Deterministic per-user doc ID `{userId}`. |
| `/albums/{albumId}` | Photo albums with `PUBLIC`, `CONNECTIONS`, or `PRIVATE` visibility | Supports cover images and strict owner-based write access. |
| `/albums/{albumId}/photos/{photoId}` | Ordered album photos with thumbnail URLs & byte sizing | Tracks `orderIndex` and `storagePath` for cleanup on delete. |
| `/follows/{followId}` | One-way social following (`{followerId}_{followingId}`) | Strictly decoupled from romantic `swipes` & `matches`. |
| `/connections/{connectionId}` | Two-way friend/social connection requests (`PENDING`/`ACCEPTED`/`REJECTED`) | Deterministic sorted pair ID; does NOT trigger romantic matching. |
| `/mutes/{userId}/users/{targetId}` | Silent user muting ledger | Owner-only collection used to filter feeds/stories without notifying muted user. |
| `/events/{eventId}` | Global Pendo social events & activities | General city/country locations only; never stores or exposes private user coordinates or makes fake physical venue safety guarantees. |
| `/events/{eventId}/rsvps/{userId}` | Event RSVP state (`GOING`/`INTERESTED`/`CANCELLED`) | Enforces one RSVP record per user. |
| `/events/{eventId}/invites/{inviteeId}` | Event invitations between connections | Host or inviter creates; invitee updates RSVP state. |
| `/circles/{circleId}/announcements/{annId}` | Community announcements | Writable by circle owner or moderators. |
| `/circles/{circleId}/joinRequests/{reqId}` | Membership requests for gated communities | Applicant submits `PENDING`; owner/moderator approves or rejects. |
| `/circles/{circleId}/photos/{photoId}` | Shared community photo gallery | Member upload, owner/moderator delete. |
| `/hashtags/{tag}` | Real DB-derived hashtag usage counters & velocity | Updated atomically as public posts are created; never fabricated. |
| `/hashtagFollows/{userId}/tags/{tag}` | User-followed hashtags for personalized discovery | Strictly owner-managed. |
| `/socialReports/{reportId}` | Unified content & entity reporting (`POST`, `COMMENT`, `STORY`, `EVENT`, `COMMUNITY`, `MEDIA`, `USER`) | Write-once by reporter; reviewed by Admin or authorized moderator. |
| `/storageUsage/{userId}` | Per-user media storage byte cap tracking | Owner & Admin readable; prevents quota abuse. |

---

## Privacy & Security Invariants Preserved
1. **Zero PII Leakage**: `/users/{uid}/private/{docId}` remains isolated for email, birthYear, and birthDate. Public posts, comments, stories, events, and search projections copy only `displayName`, `photoUrl`, `isVerified`, and general city/country.
2. **Follow != Match**: Social follows (`/follows`) and social connections (`/connections`) never create `/swipes` or `/matches` records.
3. **Private Media Protection**: Private albums (`visibility == 'PRIVATE'`), connection-only stories/posts, and `/verifications/*` are excluded from Service Worker caching via `NetworkOnly` rules in `vite.config.ts`.

---

## Rollout Checklist
1. Deploy composite indexes: `firebase deploy --only firestore:indexes`
2. Deploy security rules: `firebase deploy --only firestore:rules,storage`
3. Deploy scheduled & Firestore-triggered Cloud Functions: `cd functions && npm install && npm run build && firebase deploy --only functions`
4. Verify with `npx eslint firestore.rules && npx tsx --test firestore.rules.test.ts tests/stage6.test.ts`.
