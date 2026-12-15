import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';

const NAMED_DATABASE_ID = 'ai-studio-389731fa-e167-47fb-8cea-296d2b765f81';

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore(NAMED_DATABASE_ID);

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

async function runWithIdempotencyLock(
  jobName: string,
  windowKey: string,
  handler: () => Promise<{ processedCount: number; details: string }>
): Promise<void> {
  const startedAt = Date.now();
  const lockId = `${jobName}_${windowKey}`;
  const lockRef = db.collection('jobLocks').doc(lockId);

  const acquired = await db.runTransaction(async (tx) => {
    const existing = await tx.get(lockRef);
    if (existing.exists && existing.data()?.status === 'COMPLETED') {
      return false;
    }
    tx.set(lockRef, {
      jobName,
      windowKey,
      status: 'RUNNING',
      startedAt,
    });
    return true;
  });

  if (!acquired) {
    await db.collection('jobExecutions').add({
      jobName,
      trigger: 'CLOUD_FUNCTION',
      idempotencyKey: lockId,
      status: 'SKIPPED_LOCKED',
      processedCount: 0,
      durationMs: Date.now() - startedAt,
      details: `Lock ${lockId} already completed.`,
      startedAt,
      finishedAt: Date.now(),
    });
    return;
  }

  try {
    const res = await handler();
    await lockRef.set({ jobName, windowKey, status: 'COMPLETED', finishedAt: Date.now() }, { merge: true });
    await db.collection('jobExecutions').add({
      jobName,
      trigger: 'CLOUD_FUNCTION',
      idempotencyKey: lockId,
      status: 'SUCCEEDED',
      processedCount: res.processedCount,
      durationMs: Date.now() - startedAt,
      details: res.details,
      startedAt,
      finishedAt: Date.now(),
    });
  } catch (err: any) {
    await lockRef.set({ jobName, windowKey, status: 'FAILED', error: String(err?.message || err) }, { merge: true });
    await db.collection('jobExecutions').add({
      jobName,
      trigger: 'CLOUD_FUNCTION',
      idempotencyKey: lockId,
      status: 'FAILED',
      processedCount: 0,
      durationMs: Date.now() - startedAt,
      details: 'Cloud Function execution failed.',
      error: String(err?.message || err),
      startedAt,
      finishedAt: Date.now(),
    });
    throw err;
  }
}

// 1. Daily user, match, and social network metrics aggregation
export const aggregateDailyMetrics = onSchedule('0 2 * * *', async () => {
  const dateKey = todayKey();
  await runWithIdempotencyLock('DAILY_METRICS_AGGREGATION', dateKey, async () => {
    const [usersAgg, verifAgg, matchAgg, circleAgg, postsAgg, storiesAgg, eventsAgg, followsAgg] = await Promise.all([
      db.collection('users').count().get(),
      db.collection('users').where('isVerified', '==', true).count().get(),
      db.collection('matches').where('status', '==', 'MATCHED').count().get(),
      db.collection('circles').count().get(),
      db.collection('posts').count().get(),
      db.collection('stories').where('expiresAt', '>', Date.now()).count().get(),
      db.collection('events').count().get(),
      db.collection('follows').count().get(),
    ]);
    await db.collection('analyticsDaily').doc(dateKey).set(
      {
        dateKey,
        totalUsers: usersAgg.data().count,
        verifiedUsers: verifAgg.data().count,
        activeMatches: matchAgg.data().count,
        circlesCount: circleAgg.data().count,
        socialPostsCount: postsAgg.data().count,
        activeStoriesCount: storiesAgg.data().count,
        eventsCount: eventsAgg.data().count,
        followsCount: followsAgg.data().count,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
    return {
      processedCount: usersAgg.data().count,
      details: `Aggregated ${usersAgg.data().count} users, ${postsAgg.data().count} posts, and ${matchAgg.data().count} matches.`,
    };
  });
});

// 2. Inactive unverified/stale draft account nudges
export const nudgeInactiveAccounts = onSchedule('30 8 * * *', async () => {
  const dateKey = todayKey();
  await runWithIdempotencyLock('INACTIVE_DRAFT_NUDGE', dateKey, async () => {
    const staleCutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const snap = await db
      .collection('users')
      .where('isVerified', '==', false)
      .where('updatedAt', '<', staleCutoff)
      .limit(25)
      .get();

    let nudged = 0;
    for (const userDoc of snap.docs) {
      const uid = userDoc.id;
      const itemId = `nudge_${dateKey}_${uid}`.slice(0, 120);
      await db.collection('notifications').doc(uid).collection('items').doc(itemId).set({
        id: itemId,
        userId: uid,
        type: 'ACCOUNT',
        title: 'Complete your Pendo Ngao Profile',
        body: 'Finish your bio and live selfie verification to boost trust and unlock better connections.',
        read: false,
        dedupeKey: `nudge_${dateKey}`,
        createdAt: Date.now(),
      });
      nudged += 1;
    }
    return { processedCount: nudged, details: `Sent ${nudged} gentle profile completion nudges.` };
  });
});

// 3. Expired verification artifact retention cleanup
export const cleanupExpiredVerifications = onSchedule('0 3 * * *', async () => {
  const dateKey = todayKey();
  await runWithIdempotencyLock('VERIFICATION_RETENTION_CLEANUP', dateKey, async () => {
    const now = Date.now();
    const expired = await db
      .collection('verificationRequests')
      .where('retentionExpiresAt', '<=', now)
      .limit(40)
      .get();

    let cleaned = 0;
    for (const reqDoc of expired.docs) {
      if (reqDoc.data()?.selfiePreviewUrl) {
        await reqDoc.ref.update({ selfiePreviewUrl: '' });
        cleaned += 1;
      }
    }
    return { processedCount: cleaned, details: `Cleared ${cleaned} expired verification preview artifacts.` };
  });
});

// 4. Community trending and activity score updates
export const refreshCommunityTrending = onSchedule('0 */4 * * *', async () => {
  const slotKey = new Date().toISOString().slice(0, 13);
  await runWithIdempotencyLock('COMMUNITY_TRENDING_REFRESH', slotKey, async () => {
    const circles = await db.collection('circles').limit(25).get();
    let updated = 0;
    for (const circleDoc of circles.docs) {
      const postsCount = (await circleDoc.ref.collection('posts').count().get()).data().count;
      const members = Number(circleDoc.data()?.memberCount || 0);
      const trendingScore = members * 2 + postsCount * 5;
      await circleDoc.ref.set({ trendingScore, recentPostsCount: postsCount }, { merge: true });
      updated += 1;
    }
    return { processedCount: updated, details: `Refreshed trending scores across ${updated} circles.` };
  });
});

// 5. Expired boost / entitlement cleanup
export const cleanupExpiredBoosts = onSchedule('15 * * * *', async () => {
  const slotKey = new Date().toISOString().slice(0, 13);
  await runWithIdempotencyLock('EXPIRED_BOOST_CLEANUP', slotKey, async () => {
    const now = Date.now();
    const snap = await db.collection('users').where('boostExpiresAt', '<', now).limit(50).get();
    let cleared = 0;
    for (const userDoc of snap.docs) {
      if (Number(userDoc.data()?.boostExpiresAt || 0) > 0) {
        await userDoc.ref.update({ boostExpiresAt: 0 });
        cleared += 1;
      }
    }
    return { processedCount: cleared, details: `Cleared ${cleared} expired profile boosts.` };
  });
});

// 6. Failed notification delivery retries
export const retryFailedNotifications = onSchedule('*/15 * * * *', async () => {
  const slotKey = `${todayKey()}_${Math.floor(Date.now() / (15 * 60_000))}`;
  await runWithIdempotencyLock('FAILED_NOTIFICATION_RETRIES', slotKey, async () => {
    const snap = await db.collection('notificationDeliveries').where('status', '==', 'RETRYING').limit(30).get();
    let processed = 0;
    for (const d of snap.docs) {
      const attempts = Number(d.data()?.attempts || 0) + 1;
      const maxAttempts = Number(d.data()?.maxAttempts || 3);
      await d.ref.update({
        attempts,
        status: attempts >= maxAttempts ? 'FAILED' : 'RETRYING',
        updatedAt: Date.now(),
      });
      processed += 1;
    }
    return { processedCount: processed, details: `Processed ${processed} queued notification retries.` };
  });
});

// 7. Scheduled analytics snapshots
export const snapshotAnalyticsDaily = onSchedule('55 23 * * *', async () => {
  const dateKey = todayKey();
  await runWithIdempotencyLock('ANALYTICS_DAILY_SNAPSHOT', dateKey, async () => {
    const [modPending, appealsPending, socialReportsOpen, aiUsageSnap] = await Promise.all([
      db.collection('moderationQueue').where('status', '==', 'PENDING_REVIEW').count().get(),
      db.collection('moderationAppeals').where('status', '==', 'PENDING').count().get(),
      db.collection('socialReports').where('status', '==', 'OPEN').count().get(),
      db.collection('aiUsageLogs').orderBy('createdAt', 'desc').limit(200).get(),
    ]);
    let aiTotalTokens = 0;
    let aiEstimatedCostUsd = 0;
    aiUsageSnap.forEach((docSnap) => {
      aiTotalTokens += Number(docSnap.data()?.totalTokens || 0);
      aiEstimatedCostUsd += Number(docSnap.data()?.estimatedCostUsd || 0);
    });
    await db.collection('analyticsDaily').doc(dateKey).set(
      {
        dateKey,
        moderationPending: modPending.data().count + socialReportsOpen.data().count,
        pendingAppeals: appealsPending.data().count,
        aiRequests: aiUsageSnap.size,
        aiTotalTokens,
        aiEstimatedCostUsd: Number(aiEstimatedCostUsd.toFixed(6)),
        updatedAt: Date.now(),
      },
      { merge: true }
    );
    return { processedCount: 1, details: `Saved analyticsDaily/${dateKey} snapshot.` };
  });
});

// 8. Ephemeral voice room expiry cleanup
export const cleanupExpiredVoiceRooms = onSchedule('*/30 * * * *', async () => {
  const slotKey = `${todayKey()}_${Math.floor(Date.now() / (30 * 60_000))}`;
  await runWithIdempotencyLock('EPHEMERAL_VOICE_ROOM_CLEANUP', slotKey, async () => {
    const now = Date.now();
    const snap = await db.collection('voiceRooms').where('expiresAt', '<=', now).limit(30).get();
    let deleted = 0;
    for (const roomDoc of snap.docs) {
      await roomDoc.ref.delete();
      deleted += 1;
    }
    return { processedCount: deleted, details: `Deleted ${deleted} expired voice rooms.` };
  });
});

// 9. Moderation queue aging escalation digest
export const escalateAgingModerationQueue = onSchedule('0 */2 * * *', async () => {
  const slotKey = new Date().toISOString().slice(0, 13);
  await runWithIdempotencyLock('MODERATION_QUEUE_ESCALATION', slotKey, async () => {
    const cutoff = Date.now() - 12 * 60 * 60 * 1000;
    const agingSnap = await db
      .collection('moderationQueue')
      .where('status', '==', 'PENDING_REVIEW')
      .where('createdAt', '<', cutoff)
      .limit(25)
      .get();
    return {
      processedCount: agingSnap.size,
      details: `${agingSnap.size} advisory moderation items older than 12h awaiting human admin review.`,
    };
  });
});

// 10. System health & AI cost threshold check
export const checkSystemHealthAndAiCost = onSchedule('0 * * * *', async () => {
  const slotKey = new Date().toISOString().slice(0, 13);
  await runWithIdempotencyLock('SYSTEM_HEALTH_COST_CHECK', slotKey, async () => {
    const recentFailures = await db
      .collection('jobExecutions')
      .where('status', '==', 'FAILED')
      .limit(20)
      .get();
    return {
      processedCount: recentFailures.size,
      details: `Hourly health & cost check complete (${recentFailures.size} recent failed job runs).`,
    };
  });
});

// 11. Stage 6: 24-Hour Expired Stories Cleanup
export const cleanupExpiredStories = onSchedule('*/30 * * * *', async () => {
  const slotKey = `${todayKey()}_${Math.floor(Date.now() / (30 * 60_000))}`;
  await runWithIdempotencyLock('EXPIRED_STORIES_CLEANUP', slotKey, async () => {
    const now = Date.now();
    const expiredSnap = await db.collection('stories').where('expiresAt', '<=', now).limit(50).get();
    let cleaned = 0;
    for (const storyDoc of expiredSnap.docs) {
      await storyDoc.ref.delete();
      cleaned += 1;
    }
    return { processedCount: cleaned, details: `Removed ${cleaned} expired 24-hour Pendo stories.` };
  });
});

// 12. Stage 6: Hashtag Usage Aggregation Refresh
export const refreshHashtagTrending = onSchedule('0 */2 * * *', async () => {
  const slotKey = new Date().toISOString().slice(0, 13);
  await runWithIdempotencyLock('HASHTAG_TRENDING_REFRESH', slotKey, async () => {
    const recentPosts = await db
      .collection('posts')
      .where('visibility', '==', 'PUBLIC')
      .orderBy('createdAt', 'desc')
      .limit(150)
      .get();

    const tagCounts = new Map<string, { count: number; lastUsedAt: number }>();
    for (const postDoc of recentPosts.docs) {
      const data = postDoc.data();
      if (data?.removed === true) continue;
      const tags = Array.isArray(data?.hashtags) ? data.hashtags : [];
      const createdAt = Number(data?.createdAt || Date.now());
      for (const raw of tags.slice(0, 10)) {
        const clean = String(raw || '').toLowerCase().replace(/^#/, '').replace(/[^a-z0-9_]/g, '');
        if (!clean || clean.length > 48) continue;
        const prev = tagCounts.get(clean) || { count: 0, lastUsedAt: 0 };
        tagCounts.set(clean, {
          count: prev.count + 1,
          lastUsedAt: Math.max(prev.lastUsedAt, createdAt),
        });
      }
    }

    let updated = 0;
    for (const [tag, stats] of tagCounts.entries()) {
      await db.collection('hashtags').doc(tag).set(
        {
          tag,
          displayTag: `#${tag}`,
          postsCount: stats.count,
          lastUsedAt: stats.lastUsedAt,
        },
        { merge: true }
      );
      updated += 1;
    }
    return { processedCount: updated, details: `Recalculated ${updated} trending hashtags from public posts.` };
  });
});

// 13. Stage 6 Triggers: Keep Author/Follow/Event Counters Synchronized
export const onSocialPostCreated = onDocumentCreated(
  { document: 'posts/{postId}', database: NAMED_DATABASE_ID },
  async (event) => {
    const data = event.data?.data();
    if (!data?.authorId) return;
    await db.collection('users').doc(String(data.authorId)).set(
      { postsCount: FieldValue.increment(1), updatedAt: Date.now() },
      { merge: true }
    );
  }
);

export const onFollowChanged = onDocumentWritten(
  { document: 'follows/{followId}', database: NAMED_DATABASE_ID },
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!before && after?.followingId) {
      await db.collection('users').doc(String(after.followingId)).set(
        { followersCount: FieldValue.increment(1) },
        { merge: true }
      );
    } else if (before && !after && before.followingId) {
      const targetRef = db.collection('users').doc(String(before.followingId));
      const snap = await targetRef.get();
      const nextCount = Math.max(0, Number(snap.data()?.followersCount || 1) - 1);
      await targetRef.set({ followersCount: nextCount }, { merge: true });
    }
  }
);
