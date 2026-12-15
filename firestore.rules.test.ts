import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const storageRulesPath = path.resolve(process.cwd(), 'storage.rules');
const storageRulesText = fs.readFileSync(storageRulesPath, 'utf8');

test('Global safety net and Eight Pillars primitives are present', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /function isVincentAdmin\(\)/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.doesNotMatch(rulesText, /\.get\(/, 'Rules must not rely on implicit .get(field, default)');
});

test('Dirty Dozen 1-3: 18+ age gate, immutable suspended status, self-verification block, and strict profile allowlist', () => {
  assert.match(rulesText, /data\.age is number && data\.age >= 18 && data\.age <= 99/);
  assert.match(rulesText, /!\('suspended' in incoming\(\)\)/);
  assert.match(rulesText, /incoming\(\)\.suspended == existing\(\)\.suspended/);
  assert.match(rulesText, /!\('isVerified' in incoming\(\)\) \|\| incoming\(\)\.isVerified == false/);
  assert.match(rulesText, /data\.keys\(\)\.hasAll\(\['name', 'age', 'location', 'bio'\]\)/);
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
});

test('Dirty Dozen 4: Private PII isolated in /users/{userId}/private/{docId}', () => {
  const privateBlock = rulesText.match(/match \/private\/\{docId\} \{[\s\S]*?\n\s*\}/);
  assert.ok(privateBlock, 'Private PII subcollection block must exist');
  assert.match(privateBlock[0], /userId == request\.auth\.uid \|\| isVincentAdmin\(\)/);
  assert.doesNotMatch(privateBlock[0], /allow get:\s*if isSignedIn\(\);/);
});

test('Dirty Dozen 5: Admin checks require verified owner email', () => {
  const adminFn = rulesText.match(/function isVincentAdmin\(\) \{[\s\S]*?\}/);
  assert.ok(adminFn);
  assert.match(adminFn[0], /vincentmwangangi28@gmail\.com/);
  assert.match(adminFn[0], /request\.auth\.token\.email_verified == true/);
});

test('Dirty Dozen 6-9: Reports, blocks, and support tickets enforce ownership & admin moderation', () => {
  assert.match(rulesText, /match \/reports\/\{reportId\}[\s\S]*?allow get: if isVincentAdmin\(\)/);
  assert.match(rulesText, /match \/reports\/\{reportId\}[\s\S]*?allow list: if isVincentAdmin\(\);/);
  assert.match(rulesText, /data\.reporterId == request\.auth\.uid/);
  assert.match(rulesText, /data\.status == 'OPEN'/);
  assert.match(rulesText, /match \/blocks\/\{blockId\}[\s\S]*?existing\(\)\.blockerId == request\.auth\.uid/);
  assert.match(rulesText, /match \/supportTickets\/\{ticketId\}[\s\S]*?existing\(\)\.userId == request\.auth\.uid \|\| isVincentAdmin\(\)/);
});

test('Dirty Dozen 10-12: Chat impersonation, voice room caps, and ID poisoning guards', () => {
  assert.match(rulesText, /function isValidChatMessage\(data\)[\s\S]*?data\.senderId == request\.auth\.uid/);
  assert.match(rulesText, /data\.timestamp == request\.time/);
  assert.match(rulesText, /data\.participants is list && data\.participants\.size\(\) <= 10;/);
  assert.match(rulesText, /id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
});

test('Stage 2 Rules: Mutual matching, Ngao verification queue, circles moderation, and storage rules', () => {
  assert.match(rulesText, /match \/matches\/\{matchId\}[\s\S]*?swipes\//);
  assert.match(rulesText, /match \/verificationRequests\/\{requestId\}[\s\S]*?allow update: if isVincentAdmin\(\)/);
  assert.match(rulesText, /data\.status == 'PENDING'/);
  assert.match(rulesText, /match \/circles\/\{circleId\}[\s\S]*?match \/posts\/\{postId\}/);
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*?allow list: if isSignedIn\(\) && \(isVincentAdmin\(\) \|\| existing\(\)\.isDiscoverable == true\);/);
  assert.match(rulesText, /match \/adminAuditLogs\/\{logId\}[\s\S]*?allow get: if isVincentAdmin\(\)[\s\S]*?allow list: if isVincentAdmin\(\);/);
  assert.match(storageRulesText, /match \/verifications\/\{userId\}\/\{fileName\}[\s\S]*?request\.auth\.uid == userId \|\| isVincentAdmin\(\)/);
  assert.match(storageRulesText, /5 \* 1024 \* 1024/);
});

test('Stage 3 Rules: AI advisory moderation cannot inspect private DMs, appeals & decisions enforce human admin review', () => {
  assert.match(rulesText, /match \/moderationQueue\/\{flagId\}[\s\S]*?incoming\(\)\.aiAdvisoryOnly == true/);
  assert.match(rulesText, /'BIO', 'CIRCLE_POST', 'CIRCLE_COMMENT', 'USER_REPORT', 'PUBLIC_PROFILE'/);
  assert.match(rulesText, /match \/moderationAppeals\/\{appealId\}[\s\S]*?incoming\(\)\.status == 'PENDING'/);
  assert.match(rulesText, /match \/moderationDecisions\/\{decisionId\}[\s\S]*?allow create: if isVincentAdmin\(\)/);
  assert.match(rulesText, /match \/aiUsageLogs\/\{logId\}[\s\S]*?existing\(\)\.userId == request\.auth\.uid \|\| isVincentAdmin\(\)/);
  assert.match(rulesText, /match \/notificationDeliveries\/\{deliveryId\}[\s\S]*?existing\(\)\.userId == request\.auth\.uid \|\| isVincentAdmin\(\)/);
  assert.match(rulesText, /match \/analyticsDaily\/\{dateKey\}[\s\S]*?allow list: if isVincentAdmin\(\);/);
});

test('Stage 5 Rules: Global country, prompts (<=3), preferredLanguage, and reminderFrequency allowlisted without PII leakage', () => {
  assert.match(rulesText, /'country'/);
  assert.match(rulesText, /'connectionIntent'/);
  assert.match(rulesText, /data\.prompts is list && data\.prompts\.size\(\) <= 3/);
  assert.match(rulesText, /data\.preferredLanguage in \['en', 'sw', 'sheng'\]/);
  assert.match(rulesText, /data\.reminderFrequency in \['INSTANT', 'DAILY', 'WEEKLY', 'OFF'\]/);
  assert.doesNotMatch(rulesText, /\.get\(/, 'Stage 5 rules update must not introduce .get()');
});

test('Stage 6 Rules: Posts, stories, albums, follows, connections, mutes, events, hashtags, and storage guards', () => {
  // Posts enforce authorId ownership on create/edit and allowlist fields cleanly
  assert.match(rulesText, /match \/posts\/\{postId\}[\s\S]*?isValidSocialPost\(incoming\(\), postId\)[\s\S]*?incoming\(\)\.authorId == request\.auth\.uid/);
  // Bookmarks and Mutes strictly scoped to owner or verified admin
  assert.match(rulesText, /match \/bookmarks\/\{userId\}\/items\/\{postId\}[\s\S]*?userId == request\.auth\.uid \|\| isVincentAdmin\(\)/);
  assert.match(rulesText, /match \/mutes\/\{userId\}\/users\/\{targetId\}[\s\S]*?userId == request\.auth\.uid \|\| isVincentAdmin\(\)/);
  // Stories enforce 24h expiresAt and authorId ownership
  assert.match(rulesText, /match \/stories\/\{storyId\}[\s\S]*?isValidPendoStory\(incoming\(\), storyId\)[\s\S]*?incoming\(\)\.authorId == request\.auth\.uid/);
  // Album photos use Master Gate check against parent /albums/{albumId}
  assert.match(rulesText, /match \/albums\/\{albumId\}[\s\S]*?match \/photos\/\{photoId\}[\s\S]*?canViewAlbumData\(get\(\/databases\/\$\(database\)\/documents\/albums\/\$\(albumId\)\)\.data\)/);
  // Follows enforce deterministic ID {followerId}_{followingId} & self-follow prevention
  assert.match(rulesText, /data\.followerId != data\.followingId/);
  assert.match(rulesText, /data\.id == data\.followerId \+ '_' \+ data\.followingId/);
  // Connections decouple social connections from dating matches and require participant membership
  assert.match(rulesText, /match \/connections\/\{connectionId\}[\s\S]*?request\.auth\.uid in existing\(\)\.participants/);
  // Events enforce hostId and non-negative counters
  assert.match(rulesText, /match \/events\/\{eventId\}[\s\S]*?isValidSocialEvent\(incoming\(\), eventId\)[\s\S]*?incoming\(\)\.hostId == request\.auth\.uid/);
  // Storage rules enforce social image 8MB and story video 15MB caps
  assert.match(storageRulesText, /8 \* 1024 \* 1024/);
  assert.match(storageRulesText, /15 \* 1024 \* 1024/);
  assert.match(storageRulesText, /match \/stories\/\{userId\}\/\{fileName\}/);
  assert.match(storageRulesText, /match \/albums\/\{userId\}\/\{albumId\}\/\{fileName\}/);
});

