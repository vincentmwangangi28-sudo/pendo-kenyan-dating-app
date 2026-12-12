# Pendo Firestore Security Specification

## 1. Data Invariants
1. **Adult-Only (18+) Platform**: Every profile written to `/users/{userId}` MUST have `age >= 18 && age <= 99` and `ageVerified == true`.
2. **PII Isolation**: Sensitive user data (`email`, `birthYear`) is stored strictly inside `/users/{userId}/private/{docId}` and is readable/writable only by the owning user or the verified admin (`vincentmwangangi28@gmail.com` with `email_verified == true`).
3. **Immutable Moderation & Trust Fields**: Regular users CANNOT set `suspended: true/false` on any account, CANNOT alter another user's profile or block list, and CANNOT forge `reporterId` or `userId` on reports, blocks, swipes, or support tickets.
4. **Report & Support Queue Confidentiality**: Any signed-in adult may file a report (`/reports/{reportId}`) or support ticket (`/supportTickets/{ticketId}`) for themselves (`status == 'OPEN'`), while reading, listing, resolving, or suspending accounts is restricted exclusively to the verified admin (and ticket owners reading their own tickets).
5. **Participant-Bound Chats & Subcollections**: Reading or writing `/chatSessions/{sessionId}` or `/chatSessions/{sessionId}/messages/{messageId}` requires `request.auth.uid` to be in `participants`, and messages enforce `senderId == request.auth.uid` and `timestamp == request.time`.
6. **Path & Size Hardening**: Every document ID path variable is validated with `isValidId()` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars), and every string and array field is explicitly size-bounded.

---

## 2. The "Dirty Dozen" Payloads (Adversarial Security Test Cases)
1. **Underage Profile Bypass**: Writing `/users/{uid}` with `{ age: 16, name: "Teen", location: "Nairobi", bio: "Hi" }` -> MUST return `PERMISSION_DENIED`.
2. **Shadow Suspension Self-Clear**: Non-admin user updating `/users/{uid}` with `{ suspended: false }` -> MUST return `PERMISSION_DENIED`.
3. **Ghost Role / Privilege Escalation**: User creating/updating `/users/{uid}` with `{ role: "admin", isAdmin: true }` -> MUST return `PERMISSION_DENIED` (blocked by `hasOnly`).
4. **Private PII Snooping**: Authenticated user B attempting `get` on `/users/{userA}/private/info` -> MUST return `PERMISSION_DENIED`.
5. **Admin Email Spoofing Without Verification**: User with `email: "vincentmwangangi28@gmail.com"` and `email_verified: false` reading `/adminSettings/launchState` or `/reports` -> MUST return `PERMISSION_DENIED`.
6. **Forged Reporter Identity**: User A creating `/reports/rep_1` with `{ reporterId: "userB", targetUserId: "userC", reason: "HARASSMENT", status: "OPEN" }` -> MUST return `PERMISSION_DENIED`.
7. **Self-Resolving Report Status Bypass**: Regular user creating `/reports/rep_2` with `{ status: "RESOLVED" }` or updating `/reports/rep_1` -> MUST return `PERMISSION_DENIED`.
8. **Cross-User Block Tampering**: User A attempting to create `/blocks/userB_userC` (`blockerId: "userB"`) or delete User B's block document -> MUST return `PERMISSION_DENIED`.
9. **Support Ticket Enumeration**: Regular user running a `list` query across `/supportTickets` without scoping to `userId == request.auth.uid` -> MUST return `PERMISSION_DENIED`.
10. **Chat Message Impersonation**: Participant User A creating `/chatSessions/s1/messages/m1` with `{ senderId: "userB", text: "Fake message" }` -> MUST return `PERMISSION_DENIED`.
11. **Room Creator Hijack**: Non-creator User B attempting to delete `/voiceRooms/{roomId}` owned by User A or injecting `> 10` participants -> MUST return `PERMISSION_DENIED`.
12. **ID Poisoning & Payload Exhaustion**: Writing to `/users/` + 200-char/invalid-char ID or passing a `10KB` `bio` string -> MUST return `PERMISSION_DENIED`.
