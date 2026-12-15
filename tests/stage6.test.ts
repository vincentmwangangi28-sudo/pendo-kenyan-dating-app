import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  DEFAULT_STORAGE_CAP_BYTES,
  MAX_HASHTAGS_PER_POST,
  MAX_MENTIONS_PER_POST,
  STORY_TTL_MS,
  calculateTrendingHashtagsFromPosts,
  checkStorageQuota,
  extractHashtags,
  extractMentions,
  filterSearchAcrossEntities,
  isStoryExpired,
  rankSocialFeedPosts,
} from '../src/lib/socialHelpers.ts';
import { createStage3Router } from '../src/routes/stage3Router.ts';
import type {
  CircleCommunity,
  HashtagRecord,
  MatchProfile,
  SocialEvent,
  SocialPost,
  UserProfile,
} from '../types.ts';

test('Stage 6 Hashtag & Mention extraction: normalizes, deduplicates, and caps spam', () => {
  const tagsInput = [
    '#NairobiVibes',
    '#nairobiVibes',
    '#a',
    '#TechKE',
    '#CoffeeLovers',
    '#Weekend',
    '#Travel',
    '#Music',
    '#Culture',
    '#Foodie',
    '#Kenya',
    '#Community',
    '#ExtraTag11',
  ].join(' ');

  const extractedTags = extractHashtags(tagsInput);
  assert.equal(extractedTags.length, MAX_HASHTAGS_PER_POST);
  assert.equal(extractedTags[0], 'nairobivibes');
  assert.ok(!extractedTags.includes('a'), 'Single-char hashtag must be ignored');
  assert.ok(!extractedTags.includes('extratag11'), 'Must cap at MAX_HASHTAGS_PER_POST');

  const mentionsInput = Array.from({ length: 20 }, (_, i) => `@Member_${i}`).join(' ') + ' @member_0';
  const extractedMentions = extractMentions(mentionsInput);
  assert.equal(extractedMentions.length, MAX_MENTIONS_PER_POST);
  assert.equal(extractedMentions[0], 'member_0');
});

test('Stage 6 Stories & Storage Quota: enforces 24h expiration and 250MB user quota', () => {
  const baseNow = 1_750_000_000_000;
  assert.equal(STORY_TTL_MS, 24 * 60 * 60 * 1000);
  assert.equal(isStoryExpired({ expiresAt: baseNow + 1000 }, baseNow), false);
  assert.equal(isStoryExpired({ expiresAt: baseNow }, baseNow), true);
  assert.equal(isStoryExpired({ expiresAt: baseNow - 5000 }, baseNow), true);

  assert.equal(DEFAULT_STORAGE_CAP_BYTES, 250 * 1024 * 1024);
  const ok = checkStorageQuota(200 * 1024 * 1024, 40 * 1024 * 1024);
  assert.equal(ok.allowed, true);
  assert.equal(ok.remainingBytes, 50 * 1024 * 1024);

  const exactEdge = checkStorageQuota(250 * 1024 * 1024, 1);
  assert.equal(exactEdge.allowed, false);
  assert.equal(exactEdge.remainingBytes, 0);
});

test('Stage 6 Trending Hashtags: computes real counts strictly from active public posts', () => {
  const posts: SocialPost[] = [
    {
      id: 'p1',
      authorId: 'u1',
      authorName: 'Amani',
      content: 'Brunch #NairobiVibes #Coffee',
      hashtags: ['nairobivibes', 'coffee'],
      mentions: [],
      visibility: 'PUBLIC',
      likesCount: 3,
      commentsCount: 1,
      sharesCount: 0,
      createdAt: 1000,
    },
    {
      id: 'p2',
      authorId: 'u2',
      authorName: 'Kamau',
      content: 'Evening walk #NairobiVibes',
      hashtags: ['nairobivibes'],
      mentions: [],
      visibility: 'PUBLIC',
      likesCount: 1,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: 2000,
    },
    {
      id: 'p3_private',
      authorId: 'u3',
      authorName: 'Wanjiku',
      content: 'Connections only #PrivateTag #NairobiVibes',
      hashtags: ['privatetag', 'nairobivibes'],
      mentions: [],
      visibility: 'CONNECTIONS',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: 3000,
    },
    {
      id: 'p4_removed',
      authorId: 'u4',
      authorName: 'ModRemoved',
      content: 'Removed #RemovedTag',
      hashtags: ['removedtag'],
      mentions: [],
      visibility: 'PUBLIC',
      removed: true,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: 4000,
    },
  ];

  const trending = calculateTrendingHashtagsFromPosts(posts);
  assert.deepEqual(
    trending.map((h) => ({ tag: h.tag, count: h.postsCount })),
    [
      { tag: 'nairobivibes', count: 2 },
      { tag: 'coffee', count: 1 },
    ]
  );
  assert.ok(!trending.some((h) => h.tag === 'privatetag'));
  assert.ok(!trending.some((h) => h.tag === 'removedtag'));
});

test('Stage 6 Social Feed Ranking: excludes muted/blocked, enforces CONNECTIONS privacy, provides reasons', () => {
  const viewer: Partial<UserProfile> = {
    uid: 'viewer_1',
    location: 'Nairobi',
    country: 'Kenya',
    interests: ['Coffee', 'Hiking'],
    followedHashtags: ['hikingke'],
    mutedUserIds: ['muted_user'],
    blockedUserIds: ['blocked_user'],
  };

  const posts: SocialPost[] = [
    {
      id: 'public_general',
      authorId: 'stranger_1',
      authorName: 'Zuri',
      content: 'Morning walk in Mombasa',
      hashtags: [],
      mentions: [],
      visibility: 'PUBLIC',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: Date.now() - 2 * 3_600_000,
    },
    {
      id: 'connection_post',
      authorId: 'friend_1',
      authorName: 'Kamau',
      content: 'Private update for connections #HikingKE',
      hashtags: ['hikingke'],
      mentions: [],
      visibility: 'CONNECTIONS',
      likesCount: 4,
      commentsCount: 2,
      sharesCount: 0,
      createdAt: Date.now() - 10_000,
    },
    {
      id: 'non_connection_private',
      authorId: 'stranger_2',
      authorName: 'Stranger',
      content: 'Should not be visible to non-connection',
      hashtags: [],
      mentions: [],
      visibility: 'CONNECTIONS',
      likesCount: 10,
      commentsCount: 5,
      sharesCount: 0,
      createdAt: Date.now(),
    },
    {
      id: 'muted_post',
      authorId: 'muted_user',
      authorName: 'Muted',
      content: 'Muted content',
      hashtags: [],
      mentions: [],
      visibility: 'PUBLIC',
      likesCount: 20,
      commentsCount: 5,
      sharesCount: 0,
      createdAt: Date.now(),
    },
    {
      id: 'blocked_post',
      authorId: 'blocked_user',
      authorName: 'Blocked',
      content: 'Blocked content',
      hashtags: [],
      mentions: [],
      visibility: 'PUBLIC',
      likesCount: 20,
      commentsCount: 5,
      sharesCount: 0,
      createdAt: Date.now(),
    },
  ];

  const ranked = rankSocialFeedPosts(posts, viewer, {
    connectionIds: ['friend_1'],
    followingIds: ['friend_1'],
  });

  assert.deepEqual(
    ranked.map((p) => p.id),
    ['connection_post', 'public_general']
  );
  assert.match(ranked[0].discoveryReason || '', /connection/i);
  assert.ok((ranked[1].discoveryReason || '').length > 0);
});

test('Stage 6 Global Search Filter: excludes suspended, deactivated, underage, blocked/muted & private entities', () => {
  const profiles: (MatchProfile & { suspended?: boolean; isDiscoverable?: boolean; accountStatus?: string })[] = [
    {
      id: 'u_valid',
      name: 'Wanjiku',
      age: 26,
      location: 'Nairobi',
      country: 'Kenya',
      distance: 4,
      bio: 'Coffee & Afrobeats',
      interests: ['Coffee'],
      languages: ['English'],
      photoUrl: '/p.jpg',
      isVerified: true,
      trustScore: 90,
    },
    {
      id: 'u_suspended',
      name: 'Wanjiku Suspended',
      age: 28,
      location: 'Nairobi',
      distance: 4,
      bio: 'Hidden',
      interests: [],
      languages: ['English'],
      photoUrl: '/p.jpg',
      isVerified: false,
      trustScore: 0,
      suspended: true,
    },
    {
      id: 'u_deactivated',
      name: 'Wanjiku Deactivated',
      age: 28,
      location: 'Nairobi',
      distance: 4,
      bio: 'Hidden',
      interests: [],
      languages: ['English'],
      photoUrl: '/p.jpg',
      isVerified: false,
      trustScore: 50,
      accountStatus: 'DEACTIVATED',
    },
    {
      id: 'u_minor',
      name: 'Wanjiku Minor',
      age: 17,
      location: 'Nairobi',
      distance: 4,
      bio: 'Blocked underage',
      interests: [],
      languages: ['English'],
      photoUrl: '/p.jpg',
      isVerified: false,
      trustScore: 0,
    },
    {
      id: 'u_hidden',
      name: 'Wanjiku Private',
      age: 29,
      location: 'Nairobi',
      distance: 4,
      bio: 'Hidden profile',
      interests: [],
      languages: ['English'],
      photoUrl: '/p.jpg',
      isVerified: true,
      trustScore: 80,
      isDiscoverable: false,
    },
    {
      id: 'u_blocked',
      name: 'Wanjiku Blocked',
      age: 29,
      location: 'Nairobi',
      distance: 4,
      bio: 'Blocked user',
      interests: [],
      languages: ['English'],
      photoUrl: '/p.jpg',
      isVerified: true,
      trustScore: 80,
    },
  ];

  const communities: CircleCommunity[] = [
    {
      id: 'c_nairobi',
      name: 'Nairobi Coffee Club',
      tagline: 'Meet coffee lovers',
      description: 'Weekly meetups',
      category: 'Lifestyle',
      memberCount: 120,
      minAge: 18,
    },
  ];

  const posts: SocialPost[] = [
    {
      id: 'post_pub',
      authorId: 'u_valid',
      authorName: 'Wanjiku',
      content: 'Great coffee in #nairobi',
      hashtags: ['nairobi'],
      mentions: [],
      visibility: 'PUBLIC',
      likesCount: 2,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: 1000,
    },
    {
      id: 'post_priv',
      authorId: 'u_valid',
      authorName: 'Wanjiku',
      content: 'Nairobi secret',
      hashtags: [],
      mentions: [],
      visibility: 'CONNECTIONS',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: 1000,
    },
  ];

  const events: SocialEvent[] = [
    {
      id: 'ev_pub',
      hostId: 'u_valid',
      hostName: 'Wanjiku',
      title: 'Nairobi Brunch Meetup',
      description: 'Public brunch',
      city: 'Nairobi',
      country: 'Kenya',
      startsAt: Date.now() + 86_400_000,
      visibility: 'PUBLIC',
      attendeeCount: 5,
      interestedCount: 2,
      createdAt: 1000,
    },
  ];

  const hashtags: HashtagRecord[] = [
    { tag: 'nairobi', displayTag: '#nairobi', postsCount: 4, lastUsedAt: 1000 },
  ];

  const res = filterSearchAcrossEntities({
    queryText: 'nairobi',
    profiles,
    communities,
    posts,
    events,
    hashtags,
    blockedIds: ['u_blocked'],
    mutedIds: [],
  });

  assert.deepEqual(res.profiles.map((p) => p.id), ['u_valid']);
  assert.deepEqual(res.communities.map((c) => c.id), ['c_nairobi']);
  assert.deepEqual(res.posts.map((p) => p.id), ['post_pub']);
  assert.deepEqual(res.events.map((e) => e.id), ['ev_pub']);
  assert.deepEqual(res.hashtags.map((h) => h.tag), ['nairobi']);
});

test('Stage 6 Migrations, Rules coverage & Cron endpoint authentication guard', async () => {
  const migrations = fs.readFileSync(
    path.resolve(process.cwd(), 'docs/DATABASE_MIGRATIONS.md'),
    'utf8'
  );
  assert.match(migrations, /Stage 6 Goal/);
  assert.match(migrations, /\/posts\/\{postId\}/);

  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rules, /match \/posts\/\{postId\}/);
  assert.match(rules, /match \/stories\/\{storyId\}/);
  assert.match(rules, /match \/albums\/\{albumId\}/);
  assert.match(rules, /match \/events\/\{eventId\}/);
  assert.match(rules, /match \/socialReports\/\{reportId\}/);
  assert.match(rules, /match \/storageUsage\/\{userId\}/);

  const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');
  assert.match(storageRules, /8 \* 1024 \* 1024/);
  assert.match(storageRules, /15 \* 1024 \* 1024/);
  assert.match(storageRules, /video\/\(mp4\|webm\)/);

  const app = express();
  app.use(express.json());
  app.use(createStage3Router());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${address.port}/api/cron/expired-stories`, {
      method: 'POST',
    });
    assert.ok(res.status === 401 || res.status === 403, `Expected 401/403, got ${res.status}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
