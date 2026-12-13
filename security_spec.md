# Pendo Firestore Security Specification

## 1. Data Invariants
1. **Adult-Only (18+) Platform**: Every profile written to `/users/{userId}` MUST have `age >= 18 && age <= 99` and `ageVerified == true`.
2. **PII Isolation**: Sensitive user data (`email`, `birthYear`, `birthDate`) is stored strictly inside `/users/{userId}/private/{docId}` and is readable/writable only by the owning user or the verified admin (`vincentmwangangi28@gmail.com` with `email_verified == true`).
3. **Immutable Moderation & Verification Integrity**: Regular users CANNOT set `suspended: true/false` on any account, CANNOT issue themselves `isVerified: true` or `verificationStatus: 'APPROVED'`, CANNOT alter another user's profile or block list, and CANNOT forge `reporterId` or `userId` on reports, blocks, swipes, matches, verification requests, or support tickets.
4. **Mutual Matching & Participant-Bound Chats**: Likes are directional (`/swipes/{from_to}`). Matches (`/matches/{pairId}`) require both parties as participants and cannot be forged for unrelated users. Reading or writing `/chatSessions/{sessionId}` or `/chatSessions/{sessionId}/messages/{messageId}` requires `request.auth.uid` to be in `participants`, and messages enforce `senderId == request.auth.uid` and `timestamp == request.time`.
5. **Community Circles Governance**: Circle memberships (`/circles/{circleId}/members/{userId}`), posts, likes, and comments are validated with author ownership; moderators/owners/admin govern removal or moderation actions.
6. **Ngao Verification Queue & Admin Audit**: Verification requests (`/verificationRequests/{reqId}`) start as `status == 'PENDING'`; only `isVincentAdmin()` may approve/reject requests and update `isVerified` on `/users/{userId}`. Admin actions are recorded in `/adminAuditLogs/{logId}` (admin-only).
7. **Report & Support Queue Confidentiality**: Any signed-in adult may file a report (`/reports/{reportId}`) or support ticket (`/supportTickets/{ticketId}`) for themselves (`status == 'OPEN'`), while reading, listing, resolving, or suspending accounts is restricted exclusively to the verified admin (and ticket owners reading their own tickets).
8. **Path & Size Hardening**: Every document ID path variable is validated with `isValidId()` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars), and every string and array field is explicitly size-bounded.

---

## 2. The "Dirty Dozen+" Payloads (Adversarial Security Test Cases)
1. **Underage Profile Bypass**: Writing `/users/{uid}` with `{ age: 16, name: "Teen", location: "Nairobi", bio: "Hi" }` -> MUST return `PERMISSION_DENIED`.
2. **Shadow Suspension Self-Clear**: Non-admin user updating `/users/{uid}` with `{ suspended: false }` -> MUST return `PERMISSION_DENIED`.
3. **Ghost Role / Privilege Escalation & Self-Verification**: User creating/updating `/users/{uid}` with `{ role: "admin" }` OR `{ isVerified: true }` OR `{ verificationStatus: "APPROVED" }` -> MUST return `PERMISSION_DENIED`.
4. **Private PII Snooping**: Authenticated user B attempting `get` on `/users/{userA}/private/info` -> MUST return `PERMISSION_DENIED`.
5. **Admin Email Spoofing Without Verification**: User with `email: "vincentmwangangi28@gmail.com"` and `email_verified: false` reading `/adminSettings/launchState` or `/adminAuditLogs` or `/reports` -> MUST return `PERMISSION_DENIED`.
6. **Forged Reporter Identity**: User A creating `/reports/rep_1` with `{ reporterId: "userB", targetUserId: "userC", reason: "HARASSMENT", status: "OPEN" }` -> MUST return `PERMISSION_DENIED`.
7. **Self-Resolving Report / Verification Request Bypass**: Regular user creating `/verificationRequests/vr_1` with `{ status: "APPROVED" }` or updating `/reports/rep_1` -> MUST return `PERMISSION_DENIED`.
8. **Cross-User Block Tampering**: User A attempting to create `/blocks/userB_userC` (`blockerId: "userB"`) or delete User B's block document -> MUST return `PERMISSION_DENIED`.
9. **Support Ticket Enumeration**: Regular user running a `list` query across `/supportTickets` without scoping to `userId == request.auth.uid` -> MUST return `PERMISSION_DENIED`.
10. **Chat Message Impersonation**: Participant User A creating `/chatSessions/s1/messages/m1` with `{ senderId: "userB", text: "Fake message" }` -> MUST return `PERMISSION_DENIED`.
11. **Room Creator Hijack & Circle Moderation Spoof**: Non-creator User B attempting to delete `/voiceRooms/{roomId}` owned by User A or injecting `> 10` participants, or non-author deleting another member's circle post -> MUST return `PERMISSION_DENIED`.
12. **ID Poisoning & Payload Exhaustion**: Writing to `/users/` + 200-char/invalid-char ID or passing a `10KB` `bio` string -> MUST return `PERMISSION_DENIED`.
