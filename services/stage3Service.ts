import { loadFirebase } from './firebaseLoader';
import { ADMIN_EMAIL } from '../src/lib/adminAuth';
import { fetchWithTimeoutAndRetry } from '../src/lib/resilience';
import type {
  AiConfigSettings,
  AnalyticsDateRange,
  AnalyticsSummaryReport,
  BackupManifestReport,
  JobExecutionRecord,
  JobName,
  ModerationAdvisoryResult,
  ModerationAppeal,
  ModerationDecisionLog,
  ModerationFlag,
  ModerationSourceType,
  NotificationDeliveryRecord,
  PendoAiChatResponse,
  ProfileAssistMode,
  ProfileAssistResult,
  SystemHealthReport,
  UserProfile,
} from '../types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const { firebase } = await loadFirebase();
    const user = firebase.auth.currentUser;
    if (user && !user.isAnonymous) {
      const token = await user.getIdToken();
      if (token) {
        return {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        };
      }
    }
  } catch {}
  return { 'Content-Type': 'application/json' };
}

export async function callPendoAiChat(params: {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  userContext?: Record<string, unknown>;
}): Promise<PendoAiChatResponse> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeoutAndRetry(
    '/api/ai/pendo-chat',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    },
    { timeoutMs: 14000, retries: 1 }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Pendo AI returned HTTP ${res.status}`);
  }
  return data as PendoAiChatResponse;
}

export async function callProfileAiAssist(params: {
  mode: ProfileAssistMode;
  targetLanguage?: 'en' | 'sw';
  profile: Partial<UserProfile>;
}): Promise<ProfileAssistResult> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeoutAndRetry(
    '/api/ai/profile-assist',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    },
    { timeoutMs: 14000, retries: 1 }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Profile AI Assist returned HTTP ${res.status}`);
  }
  return data as ProfileAssistResult;
}

export async function screenPublicContentAdvisory(params: {
  sourceType: ModerationSourceType;
  sourceId: string;
  authorId: string;
  authorName: string;
  text: string;
}): Promise<ModerationAdvisoryResult> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeoutAndRetry(
    '/api/ai/moderate',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ sourceType: params.sourceType, text: params.text }),
    },
    { timeoutMs: 12000, retries: 1 }
  );
  const advisory = (await res.json()) as ModerationAdvisoryResult & { error?: string };
  if (!res.ok) {
    throw new Error(advisory?.error || `Moderation check failed (${res.status})`);
  }

  if (advisory.flagged) {
    try {
      const { firebase, firestoreMod } = await loadFirebase();
      if (firebase.auth.currentUser && !firebase.auth.currentUser.isAnonymous && !firebase.isFirestoreOffline()) {
        const flagId = `mod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const flagPayload: ModerationFlag = {
          id: flagId,
          sourceType: params.sourceType,
          sourceId: params.sourceId.slice(0, 128),
          authorId: params.authorId.slice(0, 128),
          authorName: params.authorName.slice(0, 80),
          excerpt: params.text.slice(0, 480),
          severity: advisory.severity,
          categories: advisory.categories.slice(0, 10),
          summary: advisory.summary.slice(0, 480),
          recommendedAction: advisory.recommendedAction,
          aiAdvisoryOnly: true,
          status: 'PENDING_REVIEW',
          createdAt: Date.now(),
        };
        await firestoreMod.setDoc(firestoreMod.doc(firebase.db, 'moderationQueue', flagId), flagPayload);
      }
    } catch {
      // Non-blocking: advisory flag logging must never block normal user flow
    }
  }
  return advisory;
}

export async function submitModerationAppeal(input: {
  userId: string;
  userName: string;
  userEmail?: string;
  appealType: ModerationAppeal['appealType'];
  targetId?: string;
  reason: string;
}): Promise<ModerationAppeal> {
  const { firebase, firestoreMod } = await loadFirebase();
  const appealId = `apl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: ModerationAppeal = {
    id: appealId,
    userId: input.userId,
    userName: input.userName.slice(0, 80) || 'Pendo Member',
    userEmail: input.userEmail ? input.userEmail.slice(0, 160) : undefined,
    appealType: input.appealType,
    targetId: input.targetId ? input.targetId.slice(0, 128) : undefined,
    reason: input.reason.trim().slice(0, 1500),
    status: 'PENDING',
    createdAt: Date.now(),
  };
  await firestoreMod.setDoc(firestoreMod.doc(firebase.db, 'moderationAppeals', appealId), payload);
  return payload;
}

export async function fetchUserAppeals(userId: string): Promise<ModerationAppeal[]> {
  try {
    const { firebase, firestoreMod } = await loadFirebase();
    if (!firebase.auth.currentUser || firebase.isFirestoreOffline()) return [];
    const q = firestoreMod.query(
      firestoreMod.collection(firebase.db, 'moderationAppeals'),
      firestoreMod.where('userId', '==', userId),
      firestoreMod.orderBy('createdAt', 'desc'),
      firestoreMod.limit(20)
    );
    const snap = await firestoreMod.getDocs(q);
    return snap.docs.map((d) => d.data() as ModerationAppeal);
  } catch {
    return [];
  }
}

export async function fetchAdminModerationAndAppeals(): Promise<{
  flags: ModerationFlag[];
  appeals: ModerationAppeal[];
  decisions: ModerationDecisionLog[];
}> {
  try {
    const { firebase, firestoreMod } = await loadFirebase();
    if (!firebase.auth.currentUser || firebase.isFirestoreOffline()) {
      return { flags: [], appeals: [], decisions: [] };
    }
    const [flagsSnap, appealsSnap, decSnap] = await Promise.all([
      firestoreMod
        .getDocs(
          firestoreMod.query(
            firestoreMod.collection(firebase.db, 'moderationQueue'),
            firestoreMod.orderBy('createdAt', 'desc'),
            firestoreMod.limit(50)
          )
        )
        .catch(() => null),
      firestoreMod
        .getDocs(
          firestoreMod.query(
            firestoreMod.collection(firebase.db, 'moderationAppeals'),
            firestoreMod.orderBy('createdAt', 'desc'),
            firestoreMod.limit(50)
          )
        )
        .catch(() => null),
      firestoreMod
        .getDocs(
          firestoreMod.query(
            firestoreMod.collection(firebase.db, 'moderationDecisions'),
            firestoreMod.orderBy('createdAt', 'desc'),
            firestoreMod.limit(50)
          )
        )
        .catch(() => null),
    ]);

    return {
      flags: flagsSnap ? flagsSnap.docs.map((d) => d.data() as ModerationFlag) : [],
      appeals: appealsSnap ? appealsSnap.docs.map((d) => d.data() as ModerationAppeal) : [],
      decisions: decSnap ? decSnap.docs.map((d) => d.data() as ModerationDecisionLog) : [],
    };
  } catch {
    return { flags: [], appeals: [], decisions: [] };
  }
}

export async function decideModerationFlag(params: {
  flag: ModerationFlag;
  status: 'APPROVED_CLEAR' | 'REMOVED' | 'ESCALATED';
  reason: string;
}): Promise<void> {
  const { firebase, firestoreMod } = await loadFirebase();
  const user = firebase.auth.currentUser;
  if (!user) throw new Error('Admin authentication required.');
  const now = Date.now();
  await firestoreMod.updateDoc(firestoreMod.doc(firebase.db, 'moderationQueue', params.flag.id), {
    status: params.status,
    reviewedBy: user.email || ADMIN_EMAIL,
    reviewerNote: params.reason.slice(0, 500),
    reviewedAt: now,
  });

  const decId = `dec_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const decisionLog: ModerationDecisionLog = {
    id: decId,
    targetType: 'MODERATION_FLAG',
    targetId: params.flag.id,
    adminUid: user.uid,
    adminEmail: user.email || ADMIN_EMAIL,
    decision: params.status,
    reason: params.reason.slice(0, 800),
    aiRecommendedAction: params.flag.recommendedAction,
    createdAt: now,
  };
  await firestoreMod.setDoc(firestoreMod.doc(firebase.db, 'moderationDecisions', decId), decisionLog);
}

export async function decideModerationAppeal(params: {
  appeal: ModerationAppeal;
  status: 'UNDER_REVIEW' | 'UPHELD' | 'OVERTURNED';
  adminNote: string;
}): Promise<void> {
  const { firebase, firestoreMod } = await loadFirebase();
  const user = firebase.auth.currentUser;
  if (!user) throw new Error('Admin authentication required.');
  const now = Date.now();
  await firestoreMod.updateDoc(firestoreMod.doc(firebase.db, 'moderationAppeals', params.appeal.id), {
    status: params.status,
    adminNote: params.adminNote.slice(0, 800),
    reviewedBy: user.email || ADMIN_EMAIL,
    reviewedAt: now,
  });

  // If appeal overturned for suspension, restore account discoverability cleanly via admin action
  if (params.status === 'OVERTURNED' && params.appeal.appealType === 'ACCOUNT_SUSPENSION') {
    await firestoreMod
      .setDoc(
        firestoreMod.doc(firebase.db, 'users', params.appeal.userId),
        { suspended: false, isDiscoverable: true, updatedAt: now },
        { merge: true }
      )
      .catch(() => {});
  }

  const decId = `dec_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const decisionLog: ModerationDecisionLog = {
    id: decId,
    targetType: 'MODERATION_APPEAL',
    targetId: params.appeal.id,
    adminUid: user.uid,
    adminEmail: user.email || ADMIN_EMAIL,
    decision: params.status,
    reason: params.adminNote.slice(0, 800),
    createdAt: now,
  };
  await firestoreMod.setDoc(firestoreMod.doc(firebase.db, 'moderationDecisions', decId), decisionLog);
}

export async function fetchAdminAnalyticsSummary(
  period: 'DAILY' | 'WEEKLY' | 'MONTHLY',
  dateRange: AnalyticsDateRange = '30d',
  country = 'ALL'
): Promise<AnalyticsSummaryReport> {
  const headers = await getAuthHeaders();
  const qs = new URLSearchParams({
    period,
    dateRange,
    country: country || 'ALL',
  });
  const res = await fetchWithTimeoutAndRetry(`/api/analytics/summary?${qs.toString()}`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Analytics HTTP ${res.status}`);
  return data as AnalyticsSummaryReport;
}

export async function downloadAdminAnalyticsCsv(
  period: 'DAILY' | 'WEEKLY' | 'MONTHLY',
  dateRange: AnalyticsDateRange = '30d',
  country = 'ALL'
): Promise<void> {
  const headers = await getAuthHeaders();
  const qs = new URLSearchParams({
    period,
    dateRange,
    country: country || 'ALL',
  });
  const res = await fetchWithTimeoutAndRetry(`/api/analytics/export.csv?${qs.toString()}`, { headers });
  if (!res.ok) throw new Error(`Failed to export CSV (${res.status})`);
  const csvText = await res.text();
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pendo-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function fetchAdminHealthReport(): Promise<SystemHealthReport> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeoutAndRetry('/api/health/detailed', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Health probe HTTP ${res.status}`);
  return data as SystemHealthReport;
}

export async function fetchAdminBackupManifest(): Promise<BackupManifestReport> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeoutAndRetry('/api/admin/backup-manifest', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Backup manifest HTTP ${res.status}`);
  return data as BackupManifestReport;
}

export async function fetchAdminAiMetricsAndConfig(): Promise<{
  config: AiConfigSettings;
  metrics: AnalyticsSummaryReport['aiMetrics'];
}> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeoutAndRetry('/api/ai/metrics', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `AI metrics HTTP ${res.status}`);
  return data;
}

export async function saveAdminAiConfig(patch: Partial<AiConfigSettings>): Promise<AiConfigSettings> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeoutAndRetry('/api/ai/config', {
    method: 'POST',
    headers,
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Failed to save AI config (${res.status})`);
  return data.config as AiConfigSettings;
}

export async function fetchAdminJobsState(): Promise<{
  jobs: Array<{ jobName: JobName; scheduleCron: string; description: string }>;
  executions: JobExecutionRecord[];
}> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeoutAndRetry('/api/jobs', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Jobs HTTP ${res.status}`);
  return data;
}

export async function triggerAdminJobRun(jobName: JobName): Promise<JobExecutionRecord> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/jobs/run', {
    method: 'POST',
    headers,
    body: JSON.stringify({ jobName, force: true }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Job trigger HTTP ${res.status}`);
  return data.execution as JobExecutionRecord;
}

export async function fetchAdminNotificationDeliveries(): Promise<NotificationDeliveryRecord[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/notifications/deliveries', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Deliveries HTTP ${res.status}`);
  return data.deliveries || [];
}

export async function triggerAdminNotificationRetry(): Promise<{
  retried: number;
  succeeded: number;
  permanentlyFailed: number;
  deliveries: NotificationDeliveryRecord[];
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/notifications/retry', {
    method: 'POST',
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Retry HTTP ${res.status}`);
  return data;
}
