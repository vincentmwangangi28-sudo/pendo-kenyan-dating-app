import type {
  CircleCommunity,
  CommunityInsight,
  MatchProfile,
  RankedMatchProfile,
  RecommendationFactor,
  RecommendationWeights,
  UserProfile,
} from '../../types.ts';
import { calculateProfileCompletion } from './trustScore.ts';

export const DEFAULT_RECOMMENDATION_WEIGHTS: RecommendationWeights = {
  interests: 30,
  languages: 20,
  location: 20,
  lookingFor: 15,
  completeness: 10,
  trust: 5,
};

const COOLDOWN_STORAGE_KEY = 'pendo_seen_cooldowns_v1';

export function loadSeenCooldownMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(COOLDOWN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markProfileSeenCooldown(profileId: string): Record<string, number> {
  const map = loadSeenCooldownMap();
  map[profileId] = Date.now();
  // Prune entries older than 7 days to keep storage tiny
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  for (const key of Object.keys(map)) {
    if (map[key] < cutoff) delete map[key];
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(map));
    } catch {}
  }
  return map;
}

export function clearSeenCooldowns(): Record<string, number> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(COOLDOWN_STORAGE_KEY);
    } catch {}
  }
  return {};
}

function normalizeToken(value?: string): string {
  return String(value || '').trim().toLowerCase();
}

function doesLookingForAlign(viewerLookingFor?: string, candidateGender?: string): boolean {
  const pref = normalizeToken(viewerLookingFor);
  const cand = normalizeToken(candidateGender);
  if (!pref || pref === 'everyone' || !cand) return true;
  if (pref === 'women' && (cand === 'female' || cand === 'woman' || cand === 'women')) return true;
  if (pref === 'men' && (cand === 'male' || cand === 'man' || cand === 'men')) return true;
  return pref === cand;
}

/**
 * Explainable, non-discriminatory profile recommendation scorer.
 * Evaluates ONLY user-chosen interests, languages, city/location preference,
 * mutual connection preference, profile completeness, and Ngao verification status.
 * Never uses or infers protected personal attributes.
 */
export function scoreAndRankProfiles(
  viewer: Partial<UserProfile>,
  candidates: MatchProfile[],
  weights: RecommendationWeights = DEFAULT_RECOMMENDATION_WEIGHTS,
  options: {
    blockedIds?: string[];
    seenCooldownMap?: Record<string, number>;
    cooldownHours?: number;
  } = {}
): RankedMatchProfile[] {
  const blockedSet = new Set([...(viewer.blockedUserIds || []), ...(options.blockedIds || [])]);
  const viewerUid = viewer.uid || '';
  const cooldownMs = (options.cooldownHours ?? 24) * 60 * 60 * 1000;
  const now = Date.now();
  const seenMap = options.seenCooldownMap || {};

  const viewerInterests = new Set((viewer.interests || []).map(normalizeToken).filter(Boolean));
  const viewerLanguages = new Set((viewer.languages || []).map(normalizeToken).filter(Boolean));
  const viewerCity = normalizeToken(viewer.location);

  const totalWeight = Math.max(
    1,
    weights.interests +
      weights.languages +
      weights.location +
      weights.lookingFor +
      weights.completeness +
      weights.trust
  );

  const eligible = candidates.filter((c) => {
    const ext = c as MatchProfile & { suspended?: boolean; isDiscoverable?: boolean; accountStatus?: string };
    if (viewerUid && c.id === viewerUid) return false;
    if (blockedSet.has(c.id)) return false;
    if (typeof c.age === 'number' && c.age < 18) return false;
    if (ext.suspended === true) return false;
    if (ext.accountStatus === 'DEACTIVATED') return false;
    if (ext.isDiscoverable === false) return false;
    return true;
  });

  const ranked: RankedMatchProfile[] = eligible.map((profile) => {
    const factors: RecommendationFactor[] = [];

    // 1. Shared interests
    const candInterests = (profile.interests || []).map(normalizeToken).filter(Boolean);
    const sharedInterests = candInterests.filter((i) => viewerInterests.has(i));
    const interestRatio =
      viewerInterests.size > 0
        ? Math.min(1, sharedInterests.length / Math.min(3, viewerInterests.size))
        : candInterests.length >= 2
        ? 0.45
        : 0;
    const interestPoints = Math.round(((weights.interests / totalWeight) * 100) * interestRatio);
    if (sharedInterests.length > 0) {
      factors.push({
        key: 'interests',
        label: `${sharedInterests.length} shared interest${sharedInterests.length > 1 ? 's' : ''}`,
        points: interestPoints,
      });
    }

    // 2. Preferred languages
    const candLanguages = (profile.languages || []).map(normalizeToken).filter(Boolean);
    const sharedLangs = candLanguages.filter((l) => viewerLanguages.has(l));
    const langRatio =
      viewerLanguages.size > 0
        ? Math.min(1, sharedLangs.length / Math.min(2, viewerLanguages.size))
        : candLanguages.length > 0
        ? 0.5
        : 0;
    const langPoints = Math.round(((weights.languages / totalWeight) * 100) * langRatio);
    if (sharedLangs.length > 0) {
      const displayLang =
        profile.languages.find((l) => l.toLowerCase() === sharedLangs[0]) || sharedLangs[0];
      factors.push({
        key: 'languages',
        label: `Speaks ${displayLang}`,
        points: langPoints,
      });
    }

    // 3. Location proximity / same city or same country
    const candCity = normalizeToken(profile.location);
    const candCountry = normalizeToken(profile.country);
    const viewerCountry = normalizeToken(viewer.country);
    const sameCity = Boolean(viewerCity && candCity && viewerCity === candCity);
    const sameCountry = Boolean(viewerCountry && candCountry && viewerCountry === candCountry);
    const nearBy = typeof profile.distance === 'number' && profile.distance <= 35;
    const locRatio = sameCity ? 1 : nearBy ? 0.75 : sameCountry ? 0.55 : 0.25;
    const locPoints = Math.round(((weights.location / totalWeight) * 100) * locRatio);
    if (sameCity || nearBy || sameCountry) {
      factors.push({
        key: 'location',
        label: sameCity
          ? `In ${profile.location}`
          : nearBy
          ? `${profile.distance} km away`
          : `In ${profile.country}`,
        points: locPoints,
      });
    }

    // 4. Connection preference & intent alignment
    const alignedPref = doesLookingForAlign(viewer.lookingFor, profile.gender);
    const viewerIntent = normalizeToken(viewer.connectionIntent);
    const candIntent = normalizeToken(profile.connectionIntent);
    const sameIntent = Boolean(viewerIntent && candIntent && viewerIntent === candIntent);
    const prefRatio = alignedPref ? (sameIntent ? 1 : 0.85) : 0.1;
    const prefPoints = Math.round(((weights.lookingFor / totalWeight) * 100) * prefRatio);
    if ((alignedPref && viewer.lookingFor) || sameIntent) {
      factors.push({
        key: 'lookingFor',
        label: sameIntent
          ? `Shared intent: ${profile.connectionIntent}`
          : `Matches ${viewer.lookingFor} preference`,
        points: prefPoints,
      });
    }

    // 5. Profile completeness
    const comp = calculateProfileCompletion({
      name: profile.name,
      age: profile.age,
      location: profile.location,
      lookingFor: profile.lookingFor || viewer.lookingFor || 'Everyone',
      bio: profile.bio,
      interests: profile.interests,
      languages: profile.languages,
      photoUrl: profile.photoUrl,
      vibeCircle: profile.vibeCircle,
      voiceUrl: profile.voiceUrl,
    });
    const compPoints = Math.round(((weights.completeness / totalWeight) * 100) * (comp.percent / 100));
    if (comp.percent >= 70) {
      factors.push({
        key: 'completeness',
        label: `${comp.percent}% complete profile`,
        points: compPoints,
      });
    }

    // 6. Ngao trust / verification status
    const trustRatio = profile.isVerified ? 1 : Math.min(0.6, (profile.trustScore || 0) / 100);
    const trustPoints = Math.round(((weights.trust / totalWeight) * 100) * trustRatio);
    if (profile.isVerified) {
      factors.push({
        key: 'trust',
        label: 'Ngao Verified',
        points: trustPoints,
      });
    }

    // Active free boost gives a modest tie-breaker boost (+5 max, clamped <= 100)
    const boostBonus = profile.boostExpiresAt && profile.boostExpiresAt > now ? 5 : 0;
    const rawScore =
      interestPoints + langPoints + locPoints + prefPoints + compPoints + trustPoints + boostBonus;
    const score = Math.max(5, Math.min(99, rawScore));

    const lastSeenAt = seenMap[profile.id];
    const isOnCooldown = Boolean(lastSeenAt && now - lastSeenAt < cooldownMs);

    const topFactors = [...factors].sort((a, b) => b.points - a.points).slice(0, 3);
    const summaryText =
      topFactors.length > 0
        ? topFactors.map((f) => f.label).join(' · ')
        : `${profile.location} · Open to connect`;

    return {
      profile,
      score,
      factors: topFactors,
      summaryText,
      isOnCooldown,
    };
  });

  // Sort non-cooldown profiles first, then highest score
  ranked.sort((a, b) => {
    if (a.isOnCooldown !== b.isOnCooldown) {
      return a.isOnCooldown ? 1 : -1;
    }
    return b.score - a.score;
  });

  return ranked;
}

/**
 * Intelligent Community Recommendation & Trending scorer driven strictly by
 * real Circle member counts, real post/comment timestamps, and user profile alignment.
 */
export function rankCommunitiesWithExplanations(
  circles: CircleCommunity[],
  user: Partial<UserProfile>,
  activityByCircle: Record<string, { recentPosts: number; lastActivityAt: number }> = {}
): CommunityInsight[] {
  const userInterests = (user.interests || []).map(normalizeToken).filter(Boolean);
  const userCity = normalizeToken(user.location);
  const userVibe = normalizeToken(user.vibeCircle || user.recommendedVibeCircle);
  const now = Date.now();

  return circles
    .filter((c) => !c.minAge || c.minAge >= 18)
    .map((circle) => {
      const activity = activityByCircle[circle.id] || {
        recentPosts: Number((circle as any).recentPostsCount || 0),
        lastActivityAt: circle.createdAt || 0,
      };
      const haystack = `${circle.name} ${circle.tagline} ${circle.description} ${circle.category}`.toLowerCase();

      const reasons: string[] = [];
      let recScore = 20;

      if (userVibe && haystack.includes(userVibe)) {
        recScore += 40;
        reasons.push(`Matches your ${user.vibeCircle || user.recommendedVibeCircle} vibe`);
      }

      const matchedInterests = userInterests.filter((tag) => haystack.includes(tag));
      if (matchedInterests.length > 0) {
        recScore += Math.min(30, matchedInterests.length * 15);
        reasons.push(`Fits ${matchedInterests[0]}`);
      }

      if (userCity && haystack.includes(userCity)) {
        recScore += 15;
        reasons.push(`Active in ${user.location}`);
      }

      const memberCount = Number(circle.memberCount || 0);
      const recentActivityCount = Number(activity.recentPosts || 0);
      const lastActivityAt = Math.max(circle.createdAt || 0, activity.lastActivityAt || 0);
      const hoursSinceActivity = Math.max(0, (now - lastActivityAt) / 3_600_000);
      const recencyBonus = hoursSinceActivity <= 24 ? 20 : hoursSinceActivity <= 72 ? 10 : 0;

      const trendingScore = memberCount * 2 + recentActivityCount * 5 + recencyBonus;
      recScore = Math.min(99, recScore + (recentActivityCount > 0 ? 10 : 0));

      if (reasons.length === 0) {
        if (recentActivityCount > 0) {
          reasons.push(`${recentActivityCount} recent discussion${recentActivityCount > 1 ? 's' : ''}`);
        } else if (memberCount > 0) {
          reasons.push(`${memberCount} member${memberCount > 1 ? 's' : ''} connected`);
        } else {
          reasons.push(`${circle.category} community`);
        }
      }

      return {
        circle,
        recommendationScore: recScore,
        trendingScore,
        recentActivityCount,
        lastActivityAt,
        reason: reasons.slice(0, 2).join(' · '),
      };
    });
}
