import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

test('Global safety net and Eight Pillars primitives are present', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /function isVincentAdmin\(\)/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.doesNotMatch(rulesText, /\.get\(/, 'Rules must not rely on implicit .get(field, default)');
});

test('Dirty Dozen 1-3: 18+ age gate, immutable suspended status, and strict profile allowlist', () => {
  assert.match(rulesText, /data\.age is number && data\.age >= 18 && data\.age <= 99/);
  assert.match(rulesText, /!\('suspended' in incoming\(\)\)/);
  assert.match(rulesText, /incoming\(\)\.suspended == existing\(\)\.suspended/);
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
