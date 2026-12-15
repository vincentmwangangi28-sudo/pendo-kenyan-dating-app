import type {
  CircleCommunity,
  HashtagRecord,
  MatchProfile,
  SocialEvent,
  SocialPost,
  PendoStory,
  UserProfile,
} from '../../types.ts';

export const MAX_HASHTAGS_PER_POST = 10;
export const MAX_MENTIONS_PER_POST = 15;
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_STORAGE_CAP_BYTES = 250 * 1024 * 1024; // 250 MB

export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[a-zA-Z0-9_]{2,36}/g) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of matches) {
    const normalized = raw.slice(1).toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (normalized.length < 2 || normalized.length > 36) continue;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
      if (out.length >= MAX_HASHTAGS_PER_POST) break;
    }
  }
  return out;
}

export function extractMentions(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/@[a-zA-Z0-9_.-]{2,40}/g) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of matches) {
    const handle = raw.slice(1).toLowerCase();
    if (!seen.has(handle)) {
      seen.add(handle);
      out.push(handle);
      if (out.length >= MAX_MENTIONS_PER_POST) break;
    }
  }
  return out;
}

export function isStoryExpired(story: Pick<PendoStory, 'expiresAt'>, now = Date.now()): boolean {
  return Number(story.expiresAt || 0) <= now;
}

export function checkStorageQuota(
  currentBytes: number,
  incomingBytes: number,
  capBytes = DEFAULT_STORAGE_CAP_BYTES
): { allowed: boolean; remainingBytes: number } {
  const safeCurrent = Math.max(0, Number(currentBytes || 0));
  const safeIncoming = Math.max(0, Number(incomingBytes || 0));
  const remainingBytes = Math.max(0, capBytes - safeCurrent);
  return {
    allowed: safeCurrent + safeIncoming <= capBytes,
    remainingBytes,
  };
}

export function calculateTrendingHashtagsFromPosts(
  posts: SocialPost[],
  limit = 12
): HashtagRecord[] {
  const map = new Map<string, { postsCount: number; lastUsedAt: number }>();
  for (const post of posts) {
    if (post.removed) continue;
    if (post.visibility !== 'PUBLIC') continue;
    const tags = Array.isArray(post.hashtags) ? post.hashtags : [];
    for (const tag of tags.slice(0, MAX_HASHTAGS_PER_POST)) {
      const clean = String(tag || '').toLowerCase().replace(/^#/, '').replace(/[^a-z0-9_]/g, '');
      if (!clean) continue;
      const prev = map.get(clean) || { postsCount: 0, lastUsedAt: 0 };
      map.set(clean, {
        postsCount: prev.postsCount + 1,
        lastUsedAt: Math.max(prev.lastUsedAt, post.createdAt || 0),
      });
    }
  }

  const list: HashtagRecord[] = Array.from(map.entries()).map(([tag, stats]) => ({
    tag,
    displayTag: `#${tag}`,
    postsCount: stats.postsCount,
    lastUsedAt: stats.lastUsedAt,
  }));

  list.sort((a, b) => {
    if (b.postsCount !== a.postsCount) return b.postsCount - a.postsCount;
    return b.lastUsedAt - a.lastUsedAt;
  });

  return list.slice(0, limit);
}

/**
 * Transparent, privacy-safe social feed ranking.
 * Ranks strictly on user-selected interests, followed authors, joined communities,
 * followed hashtags, general city/country, and public engagement.
 */
export function rankSocialFeedPosts(
  posts: SocialPost[],
  viewer: Partial<UserProfile>,
  context: {
    followingIds?: string[];
    connectionIds?: string[];
    joinedCircleIds?: string[];
    followedHashtags?: string[];
    mutedUserIds?: string[];
    blockedUserIds?: string[];
  } = {}
): SocialPost[] {
  const followingSet = new Set(context.followingIds || []);
  const connectionSet = new Set(context.connectionIds || []);
  const joinedSet = new Set(context.joinedCircleIds || []);
  const followedTagSet = new Set((context.followedHashtags || viewer.followedHashtags || []).map((t) => t.toLowerCase()));
  const mutedSet = new Set([...(context.mutedUserIds || []), ...(viewer.mutedUserIds || [])]);
  const blockedSet = new Set([...(context.blockedUserIds || []), ...(viewer.blockedUserIds || [])]);
  const viewerInterests = new Set((viewer.interests || []).map((i) => i.toLowerCase()));
  const viewerCity = (viewer.location || '').trim().toLowerCase();
  const viewerCountry = (viewer.country || '').trim().toLowerCase();
  const now = Date.now();

  const visible = posts.filter((p) => {
    if (p.removed) return false;
    if (blockedSet.has(p.authorId) || mutedSet.has(p.authorId)) return false;
    if (p.visibility === 'CONNECTIONS' && p.authorId !== viewer.uid && !connectionSet.has(p.authorId)) {
      return false;
    }
    return true;
  });

  const scored = visible.map((post) => {
    let score = 0;
    const reasons: string[] = [];

    if (followingSet.has(post.authorId) || connectionSet.has(post.authorId)) {
      score += 35;
      reasons.push(connectionSet.has(post.authorId) ? 'From your connection' : 'From someone you follow');
    }

    if (post.circleId && joinedSet.has(post.circleId)) {
      score += 28;
      reasons.push(post.circleName ? `From ${post.circleName}` : 'From a community you joined');
    }

    const matchingTag = (post.hashtags || []).find((t) => followedTagSet.has(t.toLowerCase()));
    if (matchingTag) {
      score += 24;
      reasons.push(`Matches followed #${matchingTag}`);
    }

    const lowerContent = `${post.content} ${(post.hashtags || []).join(' ')}`.toLowerCase();
    for (const interest of viewerInterests) {
      if (interest && lowerContent.includes(interest)) {
        score += 14;
        if (reasons.length === 0) reasons.push(`Matches your interest in ${interest}`);
        break;
      }
    }

    if (viewerCity && post.authorLocation && post.authorLocation.toLowerCase() === viewerCity) {
      score += 12;
      if (reasons.length === 0) reasons.push(`Local in ${post.authorLocation}`);
    } else if (viewerCountry && post.authorCountry && post.authorCountry.toLowerCase() === viewerCountry) {
      score += 6;
    }

    // Engagement & recency decay
    const engagement = Math.min(25, (post.likesCount || 0) * 2 + (post.commentsCount || 0) * 3 + (post.sharesCount || 0) * 2);
    const hoursOld = Math.max(0, (now - (post.createdAt || now)) / 3_600_000);
    const recencyScore = Math.max(0, 30 - hoursOld * 0.6);
    score += engagement + recencyScore;

    if (reasons.length === 0) {
      reasons.push(post.likesCount > 0 ? 'Popular in Pendo public feed' : 'Recent public post');
    }

    return {
      post: { ...post, discoveryReason: reasons[0] },
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => item.post);
}

export function filterSearchAcrossEntities(params: {
  queryText: string;
  profiles: MatchProfile[];
  communities: CircleCommunity[];
  posts: SocialPost[];
  events: SocialEvent[];
  hashtags: HashtagRecord[];
  blockedIds?: string[];
  mutedIds?: string[];
}): {
  profiles: MatchProfile[];
  communities: CircleCommunity[];
  posts: SocialPost[];
  events: SocialEvent[];
  hashtags: HashtagRecord[];
} {
  const q = params.queryText.trim().toLowerCase();
  const cleanTagQuery = q.replace(/^#/, '');
  const blocked = new Set(params.blockedIds || []);
  const muted = new Set(params.mutedIds || []);

  if (!q) {
    return {
      profiles: [],
      communities: [],
      posts: [],
      events: [],
      hashtags: params.hashtags.slice(0, 10),
    };
  }

  const profiles = params.profiles.filter((p) => {
    const ext = p as MatchProfile & { suspended?: boolean; isDiscoverable?: boolean; accountStatus?: string };
    if (blocked.has(p.id)) return false;
    if (ext.suspended || ext.accountStatus === 'DEACTIVATED' || ext.isDiscoverable === false) return false;
    if (typeof p.age === 'number' && p.age < 18) return false;
    const hay = `${p.name} ${p.location} ${p.country || ''} ${p.bio} ${(p.interests || []).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });

  const communities = params.communities.filter((c) => {
    if (c.minAge && c.minAge < 18) return false;
    const hay = `${c.name} ${c.tagline} ${c.description} ${c.category}`.toLowerCase();
    return hay.includes(q);
  });

  const posts = params.posts.filter((p) => {
    if (p.removed || p.visibility !== 'PUBLIC') return false;
    if (blocked.has(p.authorId) || muted.has(p.authorId)) return false;
    const hay = `${p.authorName} ${p.content} ${(p.hashtags || []).map((t) => `#${t}`).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });

  const events = params.events.filter((e) => {
    if (e.removed || e.cancelled || e.visibility !== 'PUBLIC') return false;
    if (blocked.has(e.hostId)) return false;
    const hay = `${e.title} ${e.description} ${e.city} ${e.country} ${e.category || ''}`.toLowerCase();
    return hay.includes(q);
  });

  const hashtags = params.hashtags.filter((h) => h.tag.includes(cleanTagQuery));

  return { profiles, communities, posts, events, hashtags };
}
