import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Globe,
  KeyRound,
  Layers,
  Lock,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  ArrowLeft,
  LogOut,
  AlertTriangle,
  ShieldAlert,
  LifeBuoy,
  Ban,
  Users,
  Activity,
  UserCheck,
  UserX,
  Eye,
  FileText,
  BarChart3,
  HeartPulse,
  Download,
  Play,
  Sliders,
  BellRing,
  Database,
  Flag,
  Hash,
  Trash2,
} from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  fetchModerationQueueFromFirestore,
  resolveVerificationImageUrl,
  updateReportStatusInFirestore,
  updateSupportTicketStatusInFirestore,
} from '../services/firebase';
import {
  adminSetUserSuspended,
  fetchAdminControlCenterData,
  reviewNgaoVerificationRequest,
} from '../services/pendoDataService';
import {
  decideModerationAppeal,
  decideModerationFlag,
  downloadAdminAnalyticsCsv,
  fetchAdminAiMetricsAndConfig,
  fetchAdminAnalyticsSummary,
  fetchAdminBackupManifest,
  fetchAdminHealthReport,
  fetchAdminJobsState,
  fetchAdminModerationAndAppeals,
  fetchAdminNotificationDeliveries,
  saveAdminAiConfig,
  triggerAdminJobRun,
  triggerAdminNotificationRetry,
} from '../services/stage3Service';
import {
  adminDeleteHashtag,
  fetchSocialModerationOverview,
  resolveSocialReportAndModerateTarget,
} from '../services/socialService';
import { safeStorage } from '../services/storage';
import { ADMIN_DISPLAY_NAME, ADMIN_EMAIL, AuthLikeUser, isVincentAdminUser } from '../src/lib/adminAuth';
import { GLOBAL_COUNTRIES } from '../src/lib/globalLocations';
import { useToast } from './ui/ToastProvider';
import type {
  AdminAuditLog,
  AiConfigSettings,
  AnalyticsDateRange,
  AnalyticsSummaryReport,
  BackupManifestReport,
  CircleCommunity,
  JobExecutionRecord,
  JobName,
  ModerationAppeal,
  ModerationDecisionLog,
  ModerationFlag,
  NotificationDeliveryRecord,
  SupportTicket,
  SystemErrorLog,
  SystemHealthReport,
  UserProfile,
  UserReport,
  VerificationRequest,
  HashtagRecord,
  PendoStory,
  SocialEvent,
  SocialPost,
  SocialReport,
} from '../types';
import {
  CANONICAL_URLS,
  LEGACY_REDIRECT_MAP,
  SITE_ORIGIN,
  generateSitemapIndexXml,
  generateSitemapXml,
  generateCitiesSitemapXml,
  generateCommunitiesSitemapXml,
  generateRobotsTxt,
} from '../src/lib/seoRoutes';

interface AdminDashboardProps {
  authUser: AuthLikeUser | null;
  onBackToApp: () => void;
  onSignOut: () => void;
}

type AdminTab =
  | 'GOOGLE_SEO'
  | 'APP_STORES'
  | 'CHECKLIST'
  | 'MODERATION'
  | 'SOCIAL_MOD'
  | 'USERS_VERIF'
  | 'CIRCLES_SYSTEM'
  | 'ANALYTICS'
  | 'AUTOMATION_HEALTH';
type StoreFeeFilter = 'ALL' | 'FREE' | 'PAID';

interface SeoAuditCheck {
  id: string;
  label: string;
  ok: boolean;
  url: string;
}

interface AhrefsIssueItem {
  issue_id?: string;
  name?: string;
  severity?: string;
  urls_count?: number;
  urls_diff?: number;
  [key: string]: unknown;
}

interface AhrefsReportResponse {
  configured: boolean;
  projectId: string;
  date: string;
  dateCompared: string;
  message?: string;
  error?: string;
  issues?: AhrefsIssueItem[];
}

interface StoreTarget {
  id: string;
  name: string;
  feeLabel: string;
  isFree: boolean;
  packageFormat: string;
  portalUrl: string;
  summary: string;
  steps: string[];
  copyPayload: string;
}

const SHORT_DESC = '100% free verified Kenyan dating in Nairobi, Mombasa, Kisumu & Diaspora.';
const LONG_DESC = `Pendo is Kenya's 100% free verified dating, matchmaking, and social discovery app connecting real Kenyan singles across Nairobi, Mombasa, Kisumu, Nakuru, Eldoret, Thika, Diani, Naivasha, Nanyuki, Nyeri, Machakos, and the Kenyan Diaspora (UK, USA, UAE, Canada & Australia).

WHY SINGLES CHOOSE PENDO KENYA:
• 100% Free Forever — Unlimited swipes, free Profile Boosts, free Virtual Zawadi gifts (Chai, Dawa, Nyama Choma), Vibe Circles, and live Voice Lounges with zero subscriptions or paywalls.
• Pendo Ngao Trust Shield (0–100% Score) — Live pose selfie checks, voice intros, and Google verification to stop catfishing.
• Kenyan Vibe Circles — Filter and connect with Kilimani Mums, Mama wa Harrier, Ben 10, Wababa, Soft Life, Sherehe Crew, Christian & Muslim singles, or Serious & Marriage matches.
• Live Date Safety Check-In — Share your curated public date venue and timed check-in beacon with a trusted emergency contact.
• Sheng AI Coach & Auntie Shosh Baraza — Fun Kenyan icebreakers, Swahili translations, and voice speed-dating lounges.
• Mobile Data Saver Mode — Fast, lightweight PWA built for Safaricom, Airtel & Telkom mobile networks.

Strictly 18+ adults only. Protected by community verification and real-time safety tools.`;

const STORE_KEYWORDS = 'Kenya dating, Nairobi singles, Mombasa dating, Kisumu singles, Kenyan diaspora, free dating app, African matchmaking, Kilimani singles, Eldoret singles, Nakuru dating';

const GOOGLE_SCHEMA_JSONLD = `{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "name": "Pendo Dating Kenya",
      "url": "https://www.pendo.website/",
      "applicationCategory": "SocialNetworkingApplication",
      "operatingSystem": "All",
      "inLanguage": ["en-KE", "sw-KE"],
      "areaServed": { "@type": "Country", "name": "Kenya" },
      "offers": { "@type": "Offer", "price": "0", "priceCurrency": "KES" }
    },
    {
      "@type": "Organization",
      "name": "Pendo Kenya",
      "url": "https://www.pendo.website/",
      "logo": "https://www.pendo.website/pwa-512x512.png"
    }
  ]
}`;

const CLEAN_ROBOTS_TXT = generateRobotsTxt().trim();

const INDEXNOW_PAYLOAD_JSON = JSON.stringify(
  {
    host: 'www.pendo.website',
    key: '8zvbpmffgtwz251x44qqw5h5ugnvyyva',
    keyLocation: 'https://www.pendo.website/8zvbpmffgtwz251x44qqw5h5ugnvyyva.txt',
    urlList: CANONICAL_URLS,
  },
  null,
  2
);

const AHREFS_AUDIT_CURL = `curl --request GET \\
  --header "Authorization: Bearer YOUR_API_KEY" \\
  --header "Content-Type: application/json" \\
  --url "https://api.ahrefs.com/v3/site-audit/issues" \\
  --get \\
  --data-urlencode 'project_id=10647395' \\
  --data-urlencode 'date=2026-11-25T21:29:43Z' \\
  --data-urlencode 'date_compared=2026-11-24T21:14:54Z'`;

const CHECKLIST_ITEMS = [
  { id: 'gsc_verify', group: 'Google Search & Indexing', label: 'Verify pendo.website / https://www.pendo.website/ in Google Search Console' },
  { id: 'gsc_sitemap', group: 'Google Search & Indexing', label: 'Submit https://www.pendo.website/sitemap.xml & sitemap_index.xml in Search Console' },
  { id: 'gsc_inspect', group: 'Google Search & Indexing', label: 'Request indexing on top priority URLs (/, /nairobi-dating, /mombasa-dating, /vibe-circles)' },
  { id: 'bing_verify', group: 'Google Search & Indexing', label: 'Verify Bing Webmaster Tools & confirm IndexNow ping returns HTTP 200/202' },
  { id: 'ms_store', group: 'Free App Stores', label: 'Package PWA on pwabuilder.com & submit to Microsoft Store (Windows)' },
  { id: 'samsung_store', group: 'Free App Stores', label: 'Submit signed Android APK to Samsung Galaxy Store (Free developer account)' },
  { id: 'huawei_store', group: 'Free App Stores', label: 'Submit Android APK / Quick App to Huawei AppGallery (Free developer account)' },
  { id: 'amazon_store', group: 'Free App Stores', label: 'Submit Android APK / Web App to Amazon Appstore (Free developer account)' },
  { id: 'indie_stores', group: 'Free App Stores', label: 'Submit to Free Android & PWA Directories (APKPure, Uptodown, Aptoide, Appscope)' },
  { id: 'google_play', group: 'Major Paid Stores', label: 'Generate Play App Signing SHA-256 -> assetlinks.json & upload .aab to Google Play' },
  { id: 'apple_store', group: 'Major Paid Stores', label: 'Build iOS Capacitor/PWABuilder package & submit to Apple App Store Connect' },
];

const LINK_OUTREACH_BLURB = `Pendo Kenya (https://www.pendo.website/) is Kenya's 100% free, anti-catfish dating and matchmaking platform featuring the 0–100% Pendo Ngao Trust Score, Live Date Safety Check-Ins, and vetted Nairobi/Mombasa public venues. Cite our 2026 Kenya Online Dating Trust Report at https://www.pendo.website/kenya-dating-statistics or our Pendo Ngao Safety Standard at https://www.pendo.website/dating-safety-kenya with descriptive anchor text such as "Pendo Kenya Free Matchmaking" or "2026 Kenya Online Dating Trust Report".`;
const LOCAL_ADMIN_STORAGE_KEY = 'pendo_vincent_admin_state_v1';

interface CopyFieldCardProps {
  id: string;
  label: string;
  hint?: string;
  value: string;
  multiline?: boolean;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

const CopyFieldCard: React.FC<CopyFieldCardProps> = ({
  id,
  label,
  hint,
  value,
  multiline = false,
  copiedId,
  onCopy,
}) => {
  const isCopied = copiedId === id;
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-slate-900">{label}</p>
          {hint && <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>}
        </div>
        <button
          type="button"
          onClick={() => onCopy(id, value)}
          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 border transition-colors cursor-pointer ${
            isCopied
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
          }`}
        >
          {isCopied ? <Check size={14} /> : <ClipboardCopy size={14} />}
          <span>{isCopied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      {multiline ? (
        <pre className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] font-mono text-slate-800 whitespace-pre-wrap break-all max-h-48 overflow-y-auto select-all">
          {value}
        </pre>
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-[11px] font-mono text-slate-800 break-all select-all">
          {value}
        </div>
      )}
    </div>
  );
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  authUser,
  onBackToApp,
  onSignOut,
}) => {
  const isAuthorized = isVincentAdminUser(authUser);
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('GOOGLE_SEO');
  const [storeFilter, setStoreFilter] = useState<StoreFeeFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [androidSha256, setAndroidSha256] = useState(
    'REPLACE_WITH_YOUR_ANDROID_SIGNING_SHA256_FINGERPRINT'
  );
  const [appleTeamId, setAppleTeamId] = useState('TEAMID');
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState('');
  const [savingChecklist, setSavingChecklist] = useState(false);

  const [auditLoading, setAuditLoading] = useState(false);
  const [auditChecks, setAuditChecks] = useState<SeoAuditCheck[] | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [indexNowStatus, setIndexNowStatus] = useState<string | null>(null);
  const [indexNowLoading, setIndexNowLoading] = useState(false);
  const [ahrefsLoading, setAhrefsLoading] = useState(false);
  const [ahrefsReport, setAhrefsReport] = useState<AhrefsReportResponse | null>(null);
  const [ahrefsError, setAhrefsError] = useState<string | null>(null);
  const [moderationLoading, setModerationLoading] = useState(false);
  const [reportsQueue, setReportsQueue] = useState<UserReport[]>([]);
  const [ticketsQueue, setTicketsQueue] = useState<SupportTicket[]>([]);

  const [controlLoading, setControlLoading] = useState(false);
  const [adminUsers, setAdminUsers] = useState<(UserProfile & { uid: string })[]>([]);
  const [verifRequests, setVerifRequests] = useState<VerificationRequest[]>([]);
  const [verifResolvedUrls, setVerifResolvedUrls] = useState<Record<string, string>>({});
  const [verifReasons, setVerifReasons] = useState<Record<string, string>>({});
  const [reviewingReqId, setReviewingReqId] = useState<string | null>(null);
  const [suspendingUid, setSuspendingUid] = useState<string | null>(null);
  const [adminCircles, setAdminCircles] = useState<CircleCommunity[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [systemErrors, setSystemErrors] = useState<SystemErrorLog[]>([]);
  const [controlCounts, setControlCounts] = useState({
    totalUsers: 0,
    verifiedUsers: 0,
    suspendedUsers: 0,
    activeMatches: 0,
    totalCircles: 0,
    pendingVerifications: 0,
  });
  const [userSearchTerm, setUserSearchTerm] = useState('');

  // Stage 3: AI Advisory Triage, Appeals, Analytics, Health, AI Config, Jobs & Notifications
  const [aiFlags, setAiFlags] = useState<ModerationFlag[]>([]);
  const [appealsQueue, setAppealsQueue] = useState<ModerationAppeal[]>([]);
  const [decisionLogs, setDecisionLogs] = useState<ModerationDecisionLog[]>([]);
  const [flagReasons, setFlagReasons] = useState<Record<string, string>>({});
  const [appealNotes, setAppealNotes] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const [analyticsPeriod, setAnalyticsPeriod] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const [analyticsDateRange, setAnalyticsDateRange] = useState<AnalyticsDateRange>('30d');
  const [analyticsCountry, setAnalyticsCountry] = useState<string>('ALL');
  const [analyticsDateFilter, setAnalyticsDateFilter] = useState('');
  const [analyticsReport, setAnalyticsReport] = useState<AnalyticsSummaryReport | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const [healthReport, setHealthReport] = useState<SystemHealthReport | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [backupManifest, setBackupManifest] = useState<BackupManifestReport | null>(null);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [aiConfig, setAiConfig] = useState<AiConfigSettings | null>(null);
  const [aiMetrics, setAiMetrics] = useState<AnalyticsSummaryReport['aiMetrics'] | null>(null);
  const [savingAiConfig, setSavingAiConfig] = useState(false);
  const [scheduledJobs, setScheduledJobs] = useState<Array<{ jobName: JobName; scheduleCron: string; description: string }>>([]);
  const [jobExecutions, setJobExecutions] = useState<JobExecutionRecord[]>([]);
  const [runningJobName, setRunningJobName] = useState<JobName | null>(null);
  const [notificationDeliveries, setNotificationDeliveries] = useState<NotificationDeliveryRecord[]>([]);
  const [retryingDeliveries, setRetryingDeliveries] = useState(false);

  // Stage 6 Social Moderation State
  const [socialModLoading, setSocialModLoading] = useState(false);
  const [socialReports, setSocialReports] = useState<SocialReport[]>([]);
  const [socialRecentPosts, setSocialRecentPosts] = useState<SocialPost[]>([]);
  const [socialRecentStories, setSocialRecentStories] = useState<PendoStory[]>([]);
  const [socialRecentEvents, setSocialRecentEvents] = useState<SocialEvent[]>([]);
  const [socialHashtags, setSocialHashtags] = useState<HashtagRecord[]>([]);
  const [socialCounts, setSocialCounts] = useState({
    posts: 0,
    stories: 0,
    events: 0,
    follows: 0,
    openReports: 0,
  });
  const [socialActionId, setSocialActionId] = useState<string | null>(null);
  const [socialModNote, setSocialModNote] = useState<Record<string, string>>({});

  const sitemapXml = useMemo(() => generateSitemapXml(), []);
  const sitemapIndexXml = useMemo(() => generateSitemapIndexXml(), []);
  const citiesSitemapXml = useMemo(() => generateCitiesSitemapXml(), []);
  const communitiesSitemapXml = useMemo(() => generateCommunitiesSitemapXml(), []);

  const assetLinksJson = useMemo(
    () =>
      JSON.stringify(
        [
          {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
              namespace: 'android_app',
              package_name: 'com.pendo.kenyandating',
              sha256_cert_fingerprints: [androidSha256.trim() || 'REPLACE_WITH_YOUR_ANDROID_SIGNING_SHA256_FINGERPRINT'],
            },
          },
        ],
        null,
        2
      ),
    [androidSha256]
  );

  const appleAssocJson = useMemo(
    () =>
      JSON.stringify(
        {
          applinks: {
            apps: [],
            details: [
              {
                appID: `${appleTeamId.trim() || 'TEAMID'}.com.pendo.kenyandating`,
                paths: ['/', '/nairobi-dating', '/mombasa-dating', '/kisumu-dating', '/kenyan-diaspora', '/vibe-circles', '/*'],
              },
            ],
          },
          webcredentials: {
            apps: [`${appleTeamId.trim() || 'TEAMID'}.com.pendo.kenyandating`],
          },
        },
        null,
        2
      ),
    [appleTeamId]
  );

  useEffect(() => {
    if (!isAuthorized) return;
    let mounted = true;

    const loadState = async () => {
      const localRaw = safeStorage.getItem(LOCAL_ADMIN_STORAGE_KEY);
      if (localRaw) {
        try {
          const parsed = JSON.parse(localRaw);
          if (mounted) {
            if (parsed.completedSteps) setCompletedSteps(parsed.completedSteps);
            if (parsed.androidSha256) setAndroidSha256(parsed.androidSha256);
            if (parsed.appleTeamId) setAppleTeamId(parsed.appleTeamId);
            if (typeof parsed.notes === 'string') setNotes(parsed.notes);
          }
        } catch {}
      }

      if (auth.currentUser) {
        try {
          const snap = await getDoc(doc(db, 'adminSettings', 'launchState'));
          if (snap.exists() && mounted) {
            const data = snap.data() as any;
            if (data.completedSteps) setCompletedSteps(data.completedSteps);
            if (data.androidSha256) setAndroidSha256(data.androidSha256);
            if (data.appleTeamId) setAppleTeamId(data.appleTeamId);
            if (typeof data.notes === 'string') setNotes(data.notes);
          }
        } catch {
          // Offline / emulator fallback silently preserves local state
        }
      }
    };

    loadState();
    return () => {
      mounted = false;
    };
  }, [isAuthorized]);

  const persistAdminState = async (
    nextSteps: Record<string, boolean>,
    nextSha: string,
    nextTeam: string,
    nextNotes: string
  ) => {
    const payload = {
      ownerEmail: ADMIN_EMAIL,
      updatedAt: Date.now(),
      completedSteps: nextSteps,
      androidSha256: nextSha.slice(0, 128),
      appleTeamId: nextTeam.slice(0, 32),
      notes: nextNotes.slice(0, 2000),
    };
    safeStorage.setItem(LOCAL_ADMIN_STORAGE_KEY, JSON.stringify(payload));
    if (auth.currentUser) {
      setSavingChecklist(true);
      try {
        await setDoc(doc(db, 'adminSettings', 'launchState'), payload);
      } catch {
        // Silent local storage fallback
      } finally {
        setSavingChecklist(false);
      }
    }
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedId(id);
        setTimeout(() => {
          setCopiedId((prev) => (prev === id ? null : prev));
        }, 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const runLiveSeoAudit = async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const res = await fetch('/api/admin/seo-audit', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setAuditChecks(data.checks || []);
    } catch (err: any) {
      setAuditError(err?.message || 'Unable to run live server audit.');
    } finally {
      setAuditLoading(false);
    }
  };

  const triggerAdminIndexNow = async () => {
    setIndexNowLoading(true);
    setIndexNowStatus(null);
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const res = await fetch('/api/admin/indexnow', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setIndexNowStatus(data.message || 'IndexNow ping sent cleanly.');
    } catch (err: any) {
      setIndexNowStatus(`IndexNow error: ${err?.message || 'Failed to ping'}`);
    } finally {
      setIndexNowLoading(false);
    }
  };

  const fetchAhrefsSiteAudit = async () => {
    setAhrefsLoading(true);
    setAhrefsError(null);
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const res = await fetch(
        '/api/admin/ahrefs-issues?project_id=10647395&date=2026-11-25T21%3A29%3A43Z&date_compared=2026-11-24T21%3A14%3A54Z',
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      const data = (await res.json()) as AhrefsReportResponse;
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setAhrefsReport(data);
    } catch (err: any) {
      setAhrefsError(err?.message || 'Unable to query Ahrefs Site Audit proxy.');
    } finally {
      setAhrefsLoading(false);
    }
  };

  const loadModerationQueue = async () => {
    setModerationLoading(true);
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [reportsRes, ticketsRes, fbData, stage3Mod] = await Promise.all([
        fetch('/api/reports', { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/support', { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetchModerationQueueFromFirestore().catch(() => ({ reports: [] as UserReport[], tickets: [] as SupportTicket[] })),
        fetchAdminModerationAndAppeals().catch(() => ({ flags: [] as ModerationFlag[], appeals: [] as ModerationAppeal[], decisions: [] as ModerationDecisionLog[] })),
      ]);

      const mergedReportsMap = new Map<string, UserReport>();
      for (const item of [...(fbData.reports || []), ...((reportsRes?.reports || []) as UserReport[])]) {
        mergedReportsMap.set(item.id, item);
      }
      const mergedTicketsMap = new Map<string, SupportTicket>();
      for (const item of [...(fbData.tickets || []), ...((ticketsRes?.tickets || []) as SupportTicket[])]) {
        mergedTicketsMap.set(item.id, item);
      }

      setReportsQueue(Array.from(mergedReportsMap.values()).sort((a, b) => b.createdAt - a.createdAt));
      setTicketsQueue(Array.from(mergedTicketsMap.values()).sort((a, b) => b.createdAt - a.createdAt));
      setAiFlags(stage3Mod.flags);
      setAppealsQueue(stage3Mod.appeals);
      setDecisionLogs(stage3Mod.decisions);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load moderation queue.');
    } finally {
      setModerationLoading(false);
    }
  };

  const loadAnalyticsTab = async (
    period: 'DAILY' | 'WEEKLY' | 'MONTHLY' = analyticsPeriod,
    dateRange: AnalyticsDateRange = analyticsDateRange,
    country: string = analyticsCountry
  ) => {
    setAnalyticsLoading(true);
    try {
      const report = await fetchAdminAnalyticsSummary(period, dateRange, country);
      setAnalyticsReport(report);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load server analytics summary.');
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const loadAutomationAndHealthTab = async () => {
    setHealthLoading(true);
    try {
      const [health, aiState, jobsState, deliveries, ctrl, manifest] = await Promise.all([
        fetchAdminHealthReport().catch(() => null),
        fetchAdminAiMetricsAndConfig().catch(() => null),
        fetchAdminJobsState().catch(() => null),
        fetchAdminNotificationDeliveries().catch(() => [] as NotificationDeliveryRecord[]),
        fetchAdminControlCenterData().catch(() => null),
        fetchAdminBackupManifest().catch(() => null),
      ]);
      if (health) setHealthReport(health);
      if (aiState) {
        setAiConfig(aiState.config);
        setAiMetrics(aiState.metrics);
      }
      if (jobsState) {
        setScheduledJobs(jobsState.jobs);
        setJobExecutions(jobsState.executions);
      }
      setNotificationDeliveries(deliveries);
      if (ctrl) setSystemErrors(ctrl.systemErrors);
      if (manifest) setBackupManifest(manifest);
    } finally {
      setHealthLoading(false);
    }
  };

  const handleDownloadBackupManifest = async () => {
    setDownloadingBackup(true);
    try {
      const manifest = await fetchAdminBackupManifest();
      setBackupManifest(manifest);
      const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pendo-backup-manifest-${manifest.migrationVersion}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Backup & schema manifest downloaded (zero secrets included).');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to download backup manifest.');
    } finally {
      setDownloadingBackup(false);
    }
  };

  const loadControlCenter = async () => {
    setControlLoading(true);
    try {
      const data = await fetchAdminControlCenterData();
      setAdminUsers(data.users);
      setVerifRequests(data.verificationRequests);
      setAdminCircles(data.circles);
      setAuditLogs(data.auditLogs);
      setSystemErrors(data.systemErrors);
      setControlCounts(data.counts);

      // Resolve Firebase Storage URLs for verification selfies when available
      const pathsToResolve = data.verificationRequests.filter((r) => r.selfieStoragePath && !verifResolvedUrls[r.id]);
      if (pathsToResolve.length > 0) {
        const pairs = await Promise.all(
          pathsToResolve.map(async (r) => {
            const url = await resolveVerificationImageUrl(r.selfieStoragePath).catch(() => null);
            return [r.id, url] as const;
          })
        );
        setVerifResolvedUrls((prev) => {
          const next = { ...prev };
          for (const [id, url] of pairs) {
            if (url) next[id] = url;
          }
          return next;
        });
      }
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load admin control center data.');
    } finally {
      setControlLoading(false);
    }
  };

  const loadSocialModerationTab = async () => {
    setSocialModLoading(true);
    try {
      const overview = await fetchSocialModerationOverview();
      setSocialReports(overview.reports);
      setSocialRecentPosts(overview.recentPosts);
      setSocialRecentStories(overview.recentStories);
      setSocialRecentEvents(overview.recentEvents);
      setSocialHashtags(overview.hashtags);
      setSocialCounts(overview.counts);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load social moderation overview.');
    } finally {
      setSocialModLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthorized) return;
    if (activeTab === 'MODERATION') {
      loadModerationQueue();
    } else if (activeTab === 'SOCIAL_MOD') {
      loadSocialModerationTab();
    } else if (activeTab === 'USERS_VERIF' || activeTab === 'CIRCLES_SYSTEM') {
      loadControlCenter();
    } else if (activeTab === 'ANALYTICS') {
      loadAnalyticsTab(analyticsPeriod);
    } else if (activeTab === 'AUTOMATION_HEALTH') {
      loadAutomationAndHealthTab();
    }
  }, [isAuthorized, activeTab]);

  const handleReviewVerification = async (
    req: VerificationRequest,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    if (reviewingReqId) return;
    const reason = (verifReasons[req.id] || '').trim() || (
      decision === 'APPROVED' ? 'Verified by Pendo Admin.' : 'Please submit a clear well-lit selfie.'
    );
    setReviewingReqId(req.id);
    try {
      await reviewNgaoVerificationRequest({
        requestId: req.id,
        targetUserId: req.userId,
        decision,
        reason,
        adminUid: authUser?.uid || auth.currentUser?.uid || 'admin',
        adminEmail: authUser?.email || ADMIN_EMAIL,
      });
      setVerifRequests((prev) =>
        prev.map((item) =>
          item.id === req.id
            ? { ...item, status: decision, reviewerReason: reason, reviewedAt: Date.now() }
            : item
        )
      );
      setAdminUsers((prev) =>
        prev.map((u) =>
          u.uid === req.userId
            ? { ...u, isVerified: decision === 'APPROVED', verificationStatus: decision }
            : u
        )
      );
      setControlCounts((prev) => ({
        ...prev,
        pendingVerifications: Math.max(0, prev.pendingVerifications - (req.status === 'PENDING' ? 1 : 0)),
        verifiedUsers: decision === 'APPROVED' ? prev.verifiedUsers + 1 : prev.verifiedUsers,
      }));
      toast.success(
        decision === 'APPROVED'
          ? `Approved Ngao Verification for ${req.userName}.`
          : `Rejected Ngao Verification for ${req.userName}.`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save verification review.');
    } finally {
      setReviewingReqId(null);
    }
  };

  const handleToggleUserSuspended = async (targetUser: UserProfile & { uid: string }) => {
    if (suspendingUid) return;
    const nextSuspended = !Boolean(targetUser.suspended);
    setSuspendingUid(targetUser.uid);
    try {
      await adminSetUserSuspended({
        targetUid: targetUser.uid,
        suspended: nextSuspended,
        reason: nextSuspended
          ? 'Suspended by Trust & Safety Admin review.'
          : 'Restored by Trust & Safety Admin review.',
        adminUid: authUser?.uid || auth.currentUser?.uid || 'admin',
        adminEmail: authUser?.email || ADMIN_EMAIL,
      });
      setAdminUsers((prev) =>
        prev.map((u) =>
          u.uid === targetUser.uid
            ? { ...u, suspended: nextSuspended, isDiscoverable: !nextSuspended }
            : u
        )
      );
      setControlCounts((prev) => ({
        ...prev,
        suspendedUsers: Math.max(0, prev.suspendedUsers + (nextSuspended ? 1 : -1)),
      }));
      toast.success(
        nextSuspended
          ? `${targetUser.name} suspended from Discovery and Messaging.`
          : `${targetUser.name} account restored.`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update user suspension.');
    } finally {
      setSuspendingUid(null);
    }
  };

  const handleModerationReportAction = async (
    report: UserReport,
    status: UserReport['status'],
    suspendUser = false
  ) => {
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      await fetch(`/api/reports/${encodeURIComponent(report.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status, suspendUser }),
      }).catch(() => null);

      await updateReportStatusInFirestore(
        report.id,
        status,
        suspendUser ? report.targetUserId : undefined
      ).catch(() => {});

      setReportsQueue((prev) => prev.map((r) => (r.id === report.id ? { ...r, status } : r)));
      toast.success(
        suspendUser
          ? `${report.targetUserName} suspended and report marked resolved.`
          : `Report marked as ${status.toLowerCase()}.`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Could not update report status.');
    }
  };

  const handleSupportTicketAction = async (ticket: SupportTicket, status: SupportTicket['status']) => {
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      await fetch(`/api/support/${encodeURIComponent(ticket.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status }),
      }).catch(() => null);

      await updateSupportTicketStatusInFirestore(ticket.id, status).catch(() => {});
      setTicketsQueue((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, status } : t)));
      toast.success(`Ticket updated to ${status.toLowerCase()}.`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not update support ticket.');
    }
  };

  const allStores: StoreTarget[] = useMemo(
    () => [
      {
        id: 'ms_store',
        name: 'Microsoft Store (Windows PWA)',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'PWA / .msixbundle via PWABuilder',
        portalUrl: 'https://www.pwabuilder.com/?url=https://www.pendo.website',
        summary: 'Zero developer fee option via PWABuilder Individual registration for Windows 10 & 11 Store.',
        steps: [
          'Open PWABuilder with https://www.pendo.website/',
          'Choose Windows Package -> Package for Store',
          'Paste Store Listing fields below into Partner Center',
        ],
        copyPayload: `App Name: Pendo - Kenyan Dating\nPackage ID: com.pendo.kenyandating\nStart URL: https://www.pendo.website/\nManifest URL: https://www.pendo.website/manifest.webmanifest\nCategory: Social\nAge Rating: 18+\nPricing: Free (KES 0 / $0)\nShort Description: ${SHORT_DESC}\n\nFull Description:\n${LONG_DESC}\n\nKeywords: ${STORE_KEYWORDS}\nPrivacy URL: https://www.pendo.website/serious-relationships-kenya\nSupport Email: ${ADMIN_EMAIL}`,
      },
      {
        id: 'samsung_galaxy',
        name: 'Samsung Galaxy Store',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'Signed Android .apk / .aab',
        portalUrl: 'https://seller.samsungapps.com/',
        summary: '100% free developer registration with massive reach on Samsung Galaxy phones across Kenya.',
        steps: [
          'Run npm run android:sync and export signed APK/AAB',
          'Register free Samsung Seller Portal account',
          'Paste title, descriptions, 512x512 icon URL, and Kenya + Global countries',
        ],
        copyPayload: `App Title: Pendo - Kenyan Dating\nPackage Name: com.pendo.kenyandating\nDefault Language: English\nCategory: Social Networking\nAge Restriction: 18+\nPrice: Free\nShort Description (<=80): ${SHORT_DESC}\n\nDescription:\n${LONG_DESC}\n\nApp Icon (512x512): https://www.pendo.website/pwa-512x512.png\nWebsite: https://www.pendo.website/\nSupport Email: ${ADMIN_EMAIL}\nPrivacy Policy URL: https://www.pendo.website/serious-relationships-kenya`,
      },
      {
        id: 'huawei_appgallery',
        name: 'Huawei AppGallery',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'Android .apk / Quick App',
        portalUrl: 'https://developer.huawei.com/consumer/en/console',
        summary: '100% free registration reaching millions of Huawei & HarmonyOS Android users in East Africa.',
        steps: [
          'Create free HUAWEI ID Developer account',
          'Create App -> App Type: APK or Quick App (HTML5 URL: https://www.pendo.website/)',
          'Paste Store Listing & Privacy declaration below',
        ],
        copyPayload: `App Name: Pendo - Kenyan Dating\nPackage Name: com.pendo.kenyandating\nQuick App URL: https://www.pendo.website/\nCategory: Social -> Dating\nRelease Countries: Kenya, Uganda, Tanzania, UK, USA, UAE, Global\nAge Rating: 18+\nOne-line Intro: ${SHORT_DESC}\n\nFull Introduction:\n${LONG_DESC}\n\nPrivacy Statement URL: https://www.pendo.website/serious-relationships-kenya\nCustomer Service Email: ${ADMIN_EMAIL}`,
      },
      {
        id: 'amazon_appstore',
        name: 'Amazon Appstore',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'Android .apk or Hosted Web App URL',
        portalUrl: 'https://developer.amazon.com/apps-and-games/console/apps/list.html',
        summary: 'Free developer account supporting both Android APK and Hosted HTML5 Web App submission.',
        steps: [
          'Sign into Amazon Developer Console (Free)',
          'Choose Add New App -> Android or Mobile Web',
          'Paste App URL https://www.pendo.website/ & copy metadata',
        ],
        copyPayload: `App Title: Pendo - Kenyan Dating\nApp SKU: com.pendo.kenyandating\nCategory: Social Networking\nWeb App URL: https://www.pendo.website/\nPricing: Base List Price Free ($0.00)\nShort Description: ${SHORT_DESC}\nLong Description:\n${LONG_DESC}\n\nKeywords: ${STORE_KEYWORDS}\nProduct Support Email: ${ADMIN_EMAIL}\nPrivacy Policy URL: https://www.pendo.website/serious-relationships-kenya`,
      },
      {
        id: 'pwa_directories',
        name: 'PWA Store / Appscope / Store.app',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'Direct Manifest URL (Zero Build Needed)',
        portalUrl: 'https://store.app/',
        summary: 'Instant 100% free indexing on web app & PWA stores directly from your manifest.webmanifest.',
        steps: [
          'Open Store.app / PWA Directories',
          'Paste https://www.pendo.website/ or https://www.pendo.website/manifest.webmanifest',
          'Submit with no APK packaging needed',
        ],
        copyPayload: `PWA URL: https://www.pendo.website/\nManifest URL: https://www.pendo.website/manifest.webmanifest\nApp Name: Pendo - Kenyan Dating\nTagline: ${SHORT_DESC}\nCategory: Dating & Social\nIcon URL: https://www.pendo.website/pwa-512x512.png\nMaskable Icon URL: https://www.pendo.website/pwa-maskable-512x512.png\nContact: ${ADMIN_EMAIL}`,
      },
      {
        id: 'apkpure',
        name: 'APKPure Developer Console',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'Signed Android .apk',
        portalUrl: 'https://apkpure.com/developer',
        summary: 'High organic Android traffic in Kenya; 100% free developer APK submission.',
        steps: [
          'Upload signed com.pendo.kenyandating APK',
          'Paste store metadata and Kenya keywords below',
        ],
        copyPayload: `App Name: Pendo - Kenyan Dating\nPackage Name: com.pendo.kenyandating\nDeveloper Name: ${ADMIN_DISPLAY_NAME}\nOfficial Website: https://www.pendo.website/\nContact Email: ${ADMIN_EMAIL}\nCategory: Dating\nShort Summary: ${SHORT_DESC}\nFull Description:\n${LONG_DESC}\nTags: ${STORE_KEYWORDS}`,
      },
      {
        id: 'uptodown',
        name: 'Uptodown App Store',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'Signed Android .apk',
        portalUrl: 'https://developer.uptodown.com/',
        summary: 'Free global multi-region Android marketplace with high mobile browser conversion.',
        steps: [
          'Register free on Uptodown Developer Zone',
          'Upload Android APK & paste listing copy',
        ],
        copyPayload: `App Title: Pendo - Kenyan Dating\nPackage ID: com.pendo.kenyandating\nAuthor: ${ADMIN_DISPLAY_NAME}\nLicense: Free\nOfficial URL: https://www.pendo.website/\nSupport Email: ${ADMIN_EMAIL}\nDescription:\n${SHORT_DESC}\n\n${LONG_DESC}`,
      },
      {
        id: 'aptoide',
        name: 'Aptoide App Store',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'Signed Android .apk',
        portalUrl: 'https://www.aptoide.com/en/developers',
        summary: 'Free alternative Android store popular across African & emerging mobile markets.',
        steps: [
          'Register Aptoide Store publisher account (Free)',
          'Upload APK and claim package com.pendo.kenyandating',
        ],
        copyPayload: `App Name: Pendo - Kenyan Dating\nPackage ID: com.pendo.kenyandating\nStore Category: Dating / Social\nAge Rating: Mature 18+\nWebsite: https://www.pendo.website/\nSummary: ${SHORT_DESC}\nDescription:\n${LONG_DESC}`,
      },
      {
        id: 'fdroid_izzy',
        name: 'F-Droid / IzzyOnDroid Metadata',
        feeLabel: 'FREE · $0',
        isFree: true,
        packageFormat: 'Android .apk + YAML Metadata',
        portalUrl: 'https://f-droid.org/docs/Submitting_to_F-Droid_Quick_Start_Guide/',
        summary: 'Free privacy-respecting Android catalog metadata ready to copy.',
        steps: [
          'Use metadata YAML below if publishing APK to open catalogs',
        ],
        copyPayload: `Categories:\n  - Internet\n  - Connectivity\nLicense: Proprietary-Free\nAuthorName: ${ADMIN_DISPLAY_NAME}\nAuthorEmail: ${ADMIN_EMAIL}\nWebSite: https://www.pendo.website/\nName: Pendo - Kenyan Dating\nSummary: ${SHORT_DESC}\nDescription: |\n  ${LONG_DESC.replace(/\n/g, '\n  ')}`,
      },
      {
        id: 'google_play',
        name: 'Google Play Console',
        feeLabel: '$25 ONE-TIME',
        isFree: false,
        packageFormat: 'Android .aab (Capacitor or Bubblewrap TWA)',
        portalUrl: 'https://play.google.com/console',
        summary: 'Flagship Android store. Pair Capacitor or Bubblewrap TWA with /.well-known/assetlinks.json so Chrome URL bar disappears.',
        steps: [
          'Build release .aab via Bubblewrap or Capacitor (com.pendo.kenyandating)',
          'Copy Play App Signing SHA-256 into the SHA-256 generator above -> deploy assetlinks.json',
          'Paste Store Listing fields & 100% Free / 18+ Data Safety answers',
        ],
        copyPayload: `App Name (<=30 chars): Pendo - Kenyan Dating\nShort Description (<=80 chars): ${SHORT_DESC}\nFull Description (<=4000 chars):\n${LONG_DESC}\n\nPackage Name: com.pendo.kenyandating\nCategory: Dating\nTags: Dating, Singles, Kenya, Matchmaking\nFree or Paid: Free (No paid in-app products)\nTarget Audience: 18 and over\nPrivacy Policy URL: https://www.pendo.website/serious-relationships-kenya\nSupport Email: ${ADMIN_EMAIL}\nApp Website: https://www.pendo.website/\nAsset Links URL: https://www.pendo.website/.well-known/assetlinks.json`,
      },
      {
        id: 'apple_app_store',
        name: 'Apple App Store Connect',
        feeLabel: '$99 / YEAR',
        isFree: false,
        packageFormat: 'iOS IPA (Capacitor iOS or PWABuilder iOS)',
        portalUrl: 'https://appstoreconnect.apple.com/',
        summary: 'Flagship iOS distribution with Apple Universal Links via /.well-known/apple-app-site-association.',
        steps: [
          'Set your 10-char Apple Team ID above to generate apple-app-site-association',
          'Archive & upload via Xcode / PWABuilder iOS',
          'Paste App Store Connect metadata below',
        ],
        copyPayload: `Name (<=30 chars): Pendo - Kenyan Dating\nSubtitle (<=30 chars): Free Verified Kenya Dating\nBundle ID: com.pendo.kenyandating\nPromotional Text (<=170 chars): ${SHORT_DESC}\nKeywords (<=100 chars): ${STORE_KEYWORDS.slice(0, 99)}\nPrimary Category: Social Networking\nAge Rating: 17+ / 18+ Unrestricted Dating\nPrice Schedule: Free ($0.00)\nSupport URL: https://www.pendo.website/\nMarketing URL: https://www.pendo.website/\nPrivacy Policy URL: https://www.pendo.website/serious-relationships-kenya\nDescription:\n${LONG_DESC}`,
      },
    ],
    []
  );

  if (!isAuthorized) {
    return (
      <main id="main-content" className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
            <Lock size={22} />
          </div>
          <h1 className="text-lg font-extrabold tracking-tight">Restricted Workspace</h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            This route is exclusively restricted to the verified Pendo owner account ({ADMIN_DISPLAY_NAME}).
          </p>
          <button
            type="button"
            onClick={onBackToApp}
            className="min-h-[44px] w-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
          >
            Return to Pendo
          </button>
        </div>
      </main>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredStores = allStores.filter((store) => {
    if (storeFilter === 'FREE' && !store.isFree) return false;
    if (storeFilter === 'PAID' && store.isFree) return false;
    if (!normalizedQuery) return true;
    return (
      store.name.toLowerCase().includes(normalizedQuery) ||
      store.summary.toLowerCase().includes(normalizedQuery) ||
      store.copyPayload.toLowerCase().includes(normalizedQuery)
    );
  });

  const completedCount = CHECKLIST_ITEMS.filter((item) => Boolean(completedSteps[item.id])).length;

  return (
    <main id="main-content" className="min-h-screen bg-[#FAF8F5] text-slate-900 pb-16">
      {/* Top Operator Bar */}
      <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[40px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>App</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-black tracking-tight">
                  Pendo Copy &amp; Paste Launch Center
                </h1>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                  <ShieldCheck size={11} />
                  Vincent Only
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                {ADMIN_DISPLAY_NAME} · {authUser?.email || ADMIN_EMAIL}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[40px] px-3 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {/* Metric Summary Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Canonical URLs</p>
            <p className="text-2xl font-black font-mono tabular-nums text-slate-900 mt-1">{CANONICAL_URLS.length}</p>
            <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">Root + {CANONICAL_URLS.length - 1} Kenya SEO Hubs</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Free App Stores</p>
            <p className="text-2xl font-black font-mono tabular-nums text-emerald-700 mt-1">
              {allStores.filter((s) => s.isFree).length}
            </p>
            <p className="text-[11px] text-slate-500 font-semibold mt-0.5">$0 registration catalogs</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Package ID</p>
            <p className="text-sm font-extrabold font-mono text-slate-900 mt-2 truncate">com.pendo.kenyandating</p>
            <p className="text-[11px] text-slate-500 font-semibold mt-1">Capacitor + TWA Ready</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Launch Progress</p>
            <p className="text-2xl font-black font-mono tabular-nums text-rose-600 mt-1">
              {completedCount}/{CHECKLIST_ITEMS.length}
            </p>
            <p className="text-[11px] text-slate-500 font-semibold mt-0.5">
              {savingChecklist ? 'Syncing...' : 'Saved privately'}
            </p>
          </div>
        </section>

        {/* Primary Mode Navigation + Quick Filter */}
        <section className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('GOOGLE_SEO')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'GOOGLE_SEO'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Globe size={15} />
              <span>Google Search &amp; Indexing</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('APP_STORES')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'APP_STORES'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Smartphone size={15} />
              <span>All App Stores (Free + Paid)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CHECKLIST')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'CHECKLIST'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <CheckCircle2 size={15} />
              <span>Submission Checklist</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('MODERATION')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'MODERATION'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <ShieldAlert size={15} />
              <span>Safety &amp; Support Queue</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('USERS_VERIF')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'USERS_VERIF'
                  ? 'bg-indigo-700 text-white border-indigo-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Users size={15} />
              <span>Users &amp; Ngao Verification</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CIRCLES_SYSTEM')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'CIRCLES_SYSTEM'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Activity size={15} />
              <span>Circles, Audit &amp; Logs</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ANALYTICS')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'ANALYTICS'
                  ? 'bg-sky-700 text-white border-sky-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <BarChart3 size={15} />
              <span>Analytics &amp; CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('AUTOMATION_HEALTH')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'AUTOMATION_HEALTH'
                  ? 'bg-purple-700 text-white border-purple-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <HeartPulse size={15} />
              <span>AI, Jobs &amp; Health</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SOCIAL_MOD')}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition-colors ${
                activeTab === 'SOCIAL_MOD'
                  ? 'bg-rose-700 text-white border-rose-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Flag size={15} />
              <span>Social &amp; Content</span>
            </button>
          </div>

          <div className="relative w-full md:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter stores or snippets..."
              aria-label="Filter stores or snippets"
              className="w-full min-h-[40px] pl-8 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-slate-400"
            />
          </div>
        </section>

        {/* TAB 1: GOOGLE SEARCH & INDEXING COPY CENTER */}
        {activeTab === 'GOOGLE_SEO' && (
          <div className="space-y-6">
            {/* Live Diagnostic Runner */}
            <section className="bg-slate-900 text-white rounded-xl p-4 sm:p-5 border border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black flex items-center gap-2">
                    <Sparkles size={16} className="text-amber-300" />
                    Live Google Sitemap &amp; Indexing Verification
                  </h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Checks your sitemap XML, sitemap index, clean robots.txt (no invalid directives), verification files, and store links.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={runLiveSeoAudit}
                    disabled={auditLoading}
                    className="min-h-[42px] px-3.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw size={14} className={auditLoading ? 'animate-spin' : ''} />
                    <span>{auditLoading ? 'Auditing...' : 'Run Live Indexing Audit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerAdminIndexNow}
                    disabled={indexNowLoading}
                    className="min-h-[42px] px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Send size={14} />
                    <span>{indexNowLoading ? 'Pinging...' : 'Ping IndexNow Now'}</span>
                  </button>
                </div>
              </div>

              {auditError && (
                <div className="bg-rose-950/60 border border-rose-500/40 rounded-lg p-3 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle size={15} />
                  <span>{auditError}</span>
                </div>
              )}

              {indexNowStatus && (
                <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-lg p-3 text-xs text-emerald-200">
                  {indexNowStatus}
                </div>
              )}

              {auditChecks && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {auditChecks.map((chk) => (
                    <div
                      key={chk.id}
                      className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{chk.label}</p>
                        <p className="text-[10px] font-mono text-slate-400 truncate">{chk.url}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold shrink-0 ${
                          chk.ok
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {chk.ok ? 'PASS' : 'CHECK'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Ahrefs Site Audit (Project 10647395) Integration */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Search size={16} className="text-rose-600" />
                    Ahrefs Site Audit Sync (Project 10647395)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Server-authenticated Ahrefs v3 issue check comparing 2026-11-25 against 2026-11-24 (uses server AHREFS_API_KEY env var).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchAhrefsSiteAudit}
                  disabled={ahrefsLoading}
                  className="min-h-[42px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                >
                  <RefreshCw size={14} className={ahrefsLoading ? 'animate-spin' : ''} />
                  <span>{ahrefsLoading ? 'Syncing Ahrefs...' : 'Fetch Ahrefs Project 10647395 Issues'}</span>
                </button>
              </div>

              {ahrefsError && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-800 flex items-center gap-2">
                  <AlertTriangle size={15} />
                  <span>{ahrefsError}</span>
                </div>
              )}

              {ahrefsReport && !ahrefsReport.configured && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
                  {ahrefsReport.message}
                </div>
              )}

              {ahrefsReport && ahrefsReport.configured && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-emerald-800">
                    Synced Ahrefs Project {ahrefsReport.projectId}: {(ahrefsReport.issues || []).length} issue entries returned.
                  </p>
                  {(ahrefsReport.issues || []).length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                      {(ahrefsReport.issues || []).map((iss, idx) => (
                        <div key={String(iss.issue_id || idx)} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs">
                          <p className="font-bold text-slate-900">{String(iss.name || iss.issue_id || `Issue #${idx + 1}`)}</p>
                          <p className="text-[11px] font-mono text-slate-600 mt-0.5">
                            Severity: {String(iss.severity || 'notice')} · URLs: {String(iss.urls_count ?? 0)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <CopyFieldCard
                id="ahrefs_curl_cmd"
                label="Ahrefs Site Audit v3 Issues Command (Project 10647395)"
                hint="Set AHREFS_API_KEY in server environment variables to fetch inside Admin, or run in terminal."
                value={AHREFS_AUDIT_CURL}
                multiline
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </section>

            {/* Quick Links to Search Consoles */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <a
                href="https://search.google.com/search-console"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white border border-slate-200 hover:border-slate-400 rounded-xl p-3.5 flex items-center justify-between transition-colors"
              >
                <div>
                  <p className="text-xs font-black text-slate-900">Google Search Console</p>
                  <p className="text-[11px] text-slate-500">Submit Sitemaps &amp; Inspect URLs</p>
                </div>
                <ExternalLink size={15} className="text-slate-400" />
              </a>
              <a
                href="https://www.bing.com/webmasters"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white border border-slate-200 hover:border-slate-400 rounded-xl p-3.5 flex items-center justify-between transition-colors"
              >
                <div>
                  <p className="text-xs font-black text-slate-900">Bing Webmaster Tools</p>
                  <p className="text-[11px] text-slate-500">Submit Sitemap &amp; IndexNow</p>
                </div>
                <ExternalLink size={15} className="text-slate-400" />
              </a>
              <a
                href="https://search.google.com/test/rich-results?url=https%3A%2F%2Fwww.pendo.website%2F"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white border border-slate-200 hover:border-slate-400 rounded-xl p-3.5 flex items-center justify-between transition-colors"
              >
                <div>
                  <p className="text-xs font-black text-slate-900">Google Rich Results Test</p>
                  <p className="text-[11px] text-slate-500">Verify FAQ &amp; App JSON-LD</p>
                </div>
                <ExternalLink size={15} className="text-slate-400" />
              </a>
            </section>

            {/* Google Search Console Copy Blocks */}
            <section className="space-y-3">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <KeyRound size={16} className="text-rose-600" />
                What to Paste in Google Search Console, Bing &amp; Search Engines
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <CopyFieldCard
                  id="gsc_url_prefix"
                  label="Google Search Console — URL Prefix Property"
                  hint="Paste when adding a new URL-prefix property in Google Search Console."
                  value={`${SITE_ORIGIN}/`}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="gsc_domain"
                  label="Google Search Console — Domain Property"
                  hint="Paste when adding a DNS Domain property (covers all subdomains)."
                  value="pendo.website"
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="gsc_sitemap_url"
                  label="Google Search Console -> Sitemaps (Master Sitemap URL)"
                  hint="Paste into Search Console -> Indexing -> Sitemaps -> Add a new sitemap."
                  value={`${SITE_ORIGIN}/sitemap.xml`}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="gsc_sitemap_index_url"
                  label="Google Search Console -> Sitemaps (Dynamic Sitemap Index URL)"
                  hint="Auto-generated sitemap index linking /sitemaps/cities.xml, diaspora.xml, communities.xml & guides.xml."
                  value={`${SITE_ORIGIN}/sitemap_index.xml`}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="gsc_sitemap_cities_url"
                  label="Google Search Console -> Sitemaps (Dynamic Cities Sitemap)"
                  hint="Auto-generated Kenyan Cities & Regional Dating Hubs sitemap."
                  value={`${SITE_ORIGIN}/sitemaps/cities.xml`}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="gsc_sitemap_communities_url"
                  label="Google Search Console -> Sitemaps (Dynamic Communities & Guides)"
                  hint="Auto-generated Kenyan Vibe Circles, Campus & Faith Communities sitemap."
                  value={`${SITE_ORIGIN}/sitemaps/communities.xml`}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="gsc_meta_tag"
                  label="Google Site Verification HTML Meta Tag"
                  hint="Already embedded inside index.html <head>."
                  value='<meta name="google-site-verification" content="google00332d67777e965d" />'
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="gsc_html_file"
                  label="Google Verification HTML File Content & URL"
                  hint={`Hosted at ${SITE_ORIGIN}/google00332d67777e965d.html`}
                  value="google-site-verification: google00332d67777e965d.html"
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="bing_meta"
                  label="Bing Webmaster Verification Meta Tag & XML URL"
                  hint={`Bing XML hosted at ${SITE_ORIGIN}/BingSiteAuth.xml`}
                  value='<meta name="msvalidate.01" content="1A704EBF4AD6B5D3CFBA2F15F6D5689E" />'
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="indexnow_key"
                  label="IndexNow API Key & Key File Location"
                  hint="Used by Bing, Yandex, Naver & Ahrefs instant indexing."
                  value={`Key: 8zvbpmffgtwz251x44qqw5h5ugnvyyva\nLocation: ${SITE_ORIGIN}/8zvbpmffgtwz251x44qqw5h5ugnvyyva.txt\nAlt Key: cguyxqk3krxuvjeesrp67h8cmz7cvvmn`}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <CopyFieldCard
                  id="clean_robots"
                  label="Clean robots.txt Contents"
                  hint="Hosted at /robots.txt (blocks /admin & /api/, no unknown Agentmap directive)."
                  value={CLEAN_ROBOTS_TXT}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="indexnow_json"
                  label="IndexNow Bulk POST JSON Payload"
                  hint="POST https://api.indexnow.org/indexnow (Content-Type: application/json)"
                  value={INDEXNOW_PAYLOAD_JSON}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="full_sitemap_xml"
                  label={`Full Generated Google Sitemap XML (All ${CANONICAL_URLS.length} Canonical URLs)`}
                  hint="Hosted live at /sitemap.xml in clean Sitemap 0.9 XML."
                  value={sitemapXml}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="sitemap_index_xml"
                  label="Generated Sitemap Index XML + Segmented Sitemaps"
                  hint="Hosted at /sitemap_index.xml (links /sitemap-cities.xml & /sitemap-communities.xml)."
                  value={`${sitemapIndexXml}\n\n<!-- /sitemap-cities.xml -->\n${citiesSitemapXml}\n\n<!-- /sitemap-communities.xml -->\n${communitiesSitemapXml}`}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="schema_json_ld"
                  label="Schema.org Structured Data JSON-LD + AI Discovery URLs"
                  hint={`llms.txt: ${SITE_ORIGIN}/llms.txt · catalog: ${SITE_ORIGIN}/ai-catalog.json`}
                  value={GOOGLE_SCHEMA_JSONLD}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>

              {/* Ahrefs Content Gap, Link Intersect & Unlinked Brand Mention Copy Kit */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <CopyFieldCard
                  id="backlink_outreach_kit"
                  label="Link Intersect & Unlinked Brand Mention Outreach Kit"
                  hint="Paste when reclaiming unlinked mentions or pitching directories & Kenyan lifestyle blogs (descriptive anchors)."
                  value={LINK_OUTREACH_BLURB}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="legacy_redirects_map"
                  label={`Active 301 Broken-Link & Legacy URL Redirects (${Object.keys(LEGACY_REDIRECT_MAP).length} Rules)`}
                  hint="Reclaims guessed/broken 404 paths via clean HTTP 301 redirects."
                  value={Object.entries(LEGACY_REDIRECT_MAP).map(([src, dest]) => `${src} -> ${dest}`).join('\n')}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>

              {/* All Canonical URLs Inspection Batch */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black text-slate-900">
                      All {CANONICAL_URLS.length} Canonical URLs for Google Search Console URL Inspection
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Paste any URL below into the top search bar of Google Search Console -&gt; Request Indexing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('all_25_urls', CANONICAL_URLS.join('\n'))}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'all_25_urls' ? <Check size={14} /> : <ClipboardCopy size={14} />}
                    <span>{copiedId === 'all_25_urls' ? `Copied All ${CANONICAL_URLS.length}` : `Copy All ${CANONICAL_URLS.length} URLs`}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                  {CANONICAL_URLS.map((url, idx) => {
                    const id = `url_${idx}`;
                    return (
                      <div
                        key={url}
                        className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="text-[11px] font-mono text-slate-800 truncate">{url}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(id, url)}
                          className="px-2 py-1 rounded bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-bold text-slate-800 shrink-0 cursor-pointer"
                        >
                          {copiedId === id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: ALL APP STORES (FREE + PAID) COPY CENTER */}
        {activeTab === 'APP_STORES' && (
          <div className="space-y-6">
            {/* Store Fee Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setStoreFilter('ALL')}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                    storeFilter === 'ALL'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  All Stores ({allStores.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStoreFilter('FREE')}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                    storeFilter === 'FREE'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  100% Free Stores ({allStores.filter((s) => s.isFree).length})
                </button>
                <button
                  type="button"
                  onClick={() => setStoreFilter('PAID')}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                    storeFilter === 'PAID'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                  }`}
                >
                  Major Paid Stores ({allStores.filter((s) => !s.isFree).length})
                </button>
              </div>
              <p className="text-xs font-semibold text-slate-500">
                Includes free PWA, Samsung, Huawei, Amazon, Android catalogs + Google Play &amp; Apple App Store.
              </p>
            </div>

            {/* Universal Store Listing Copy Kit */}
            <section className="space-y-3">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Layers size={16} className="text-rose-600" />
                Universal Store Listing Form Fields (Copy &amp; Paste Into Any Store Console)
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <CopyFieldCard
                  id="store_app_name"
                  label="App Name / Title"
                  hint="Matches capacitor.config.ts and manifest.webmanifest."
                  value="Pendo - Kenyan Dating"
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="store_pkg_id"
                  label="Package Name / Bundle ID"
                  hint="Universal identifier across Google Play, Samsung, Huawei, Amazon & Apple."
                  value="com.pendo.kenyandating"
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="store_short_desc"
                  label="Short Description / Promotional Text (74 chars)"
                  hint="Fits Google Play 80-char and Microsoft/Samsung short summary limits."
                  value={SHORT_DESC}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="store_keywords"
                  label="Store Keywords / Search Tags"
                  hint="Paste into Apple Keywords, Amazon Search Terms, and PWA Store tags."
                  value={STORE_KEYWORDS}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="store_urls"
                  label="App URLs, Manifest & Developer Contact"
                  hint="Website, Privacy Policy, Manifest & Support Email."
                  value={`Website / Start URL: ${SITE_ORIGIN}/\nManifest URL: ${SITE_ORIGIN}/manifest.webmanifest\nPrivacy / Safety Policy URL: ${SITE_ORIGIN}/serious-relationships-kenya\nDeveloper Name: ${ADMIN_DISPLAY_NAME}\nSupport Email: ${ADMIN_EMAIL}`}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="store_assets"
                  label="App Icon & Graphic Asset URLs"
                  hint="All icons served directly (excluded from SPA HTML rewrite)."
                  value={`Icon 512x512: ${SITE_ORIGIN}/pwa-512x512.png\nMaskable 512x512: ${SITE_ORIGIN}/pwa-maskable-512x512.png\nIcon 192x192: ${SITE_ORIGIN}/pwa-192x192.png\nApple Touch Icon: ${SITE_ORIGIN}/apple-touch-icon.png\nVector SVG Icon: ${SITE_ORIGIN}/icon.svg`}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>

              <CopyFieldCard
                id="store_long_desc"
                label="Full Store Description (Play Store, Apple, Microsoft, Samsung, Huawei, Amazon)"
                hint={`${LONG_DESC.length} / 4000 characters · 100% Free & 18+ Safety compliant`}
                value={LONG_DESC}
                multiline
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </section>

            {/* Technical Store Verification: AssetLinks, Universal Links & Packaging CLI */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Terminal size={16} className="text-slate-700" />
                    Deep Links &amp; App Store Packaging Commands
                  </h3>
                  <p className="text-xs text-slate-500">
                    Paste your Play Console SHA-256 fingerprint or Apple Team ID to generate live verification JSON files.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sha256-input" className="block text-[11px] font-bold text-slate-700 mb-1">
                    Android Signing SHA-256 Fingerprint (for Google Play TWA / App Links)
                  </label>
                  <input
                    id="sha256-input"
                    type="text"
                    value={androidSha256}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAndroidSha256(v);
                      persistAdminState(completedSteps, v, appleTeamId, notes);
                    }}
                    placeholder="AA:BB:CC:..."
                    className="w-full min-h-[40px] px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="apple-team-input" className="block text-[11px] font-bold text-slate-700 mb-1">
                    Apple Developer 10-Char Team ID (for Universal Links)
                  </label>
                  <input
                    id="apple-team-input"
                    type="text"
                    value={appleTeamId}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAppleTeamId(v);
                      persistAdminState(completedSteps, androidSha256, v, notes);
                    }}
                    placeholder="TEAMID"
                    className="w-full min-h-[40px] px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                <CopyFieldCard
                  id="well_known_android"
                  label="/.well-known/assetlinks.json"
                  hint="Paste into public/.well-known/assetlinks.json"
                  value={assetLinksJson}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="well_known_apple"
                  label="/.well-known/apple-app-site-association"
                  hint="Paste into public/.well-known/apple-app-site-association"
                  value={appleAssocJson}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
                <CopyFieldCard
                  id="cli_build_commands"
                  label="TWA Bubblewrap & Capacitor CLI Commands"
                  hint="Build .aab / .apk packages for free & paid Android stores."
                  value={`# Capacitor Android sync\nnpm run android:sync\n\n# Or Google Bubblewrap TWA from PWA manifest\nnpx @bubblewrap/cli init --manifest=${SITE_ORIGIN}/manifest.webmanifest\nnpx @bubblewrap/cli build`}
                  multiline
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>
            </section>

            {/* All 11 Store Submission Cards */}
            <section className="space-y-3">
              <h2 className="text-sm font-black text-slate-900">
                Store-by-Store Submission Packs ({filteredStores.length} shown)
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredStores.map((store) => {
                  const copyKey = `store_card_${store.id}`;
                  const isCopied = copiedId === copyKey;
                  return (
                    <article
                      key={store.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 shadow-2xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-black text-slate-900">{store.name}</h3>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                  store.isFree
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {store.feeLabel}
                              </span>
                            </div>
                            <p className="text-[11px] font-mono text-slate-500 mt-0.5">{store.packageFormat}</p>
                          </div>
                          <a
                            href={store.portalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${store.name} Developer Console`}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold flex items-center gap-1 shrink-0"
                          >
                            <span>Open Console</span>
                            <ExternalLink size={12} />
                          </a>
                        </div>

                        <p className="text-xs text-slate-600 leading-relaxed">{store.summary}</p>

                        <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          {store.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>

                      <div className="pt-1 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopy(copyKey, store.copyPayload)}
                          className={`min-h-[42px] w-full rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
                            isCopied
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
                          }`}
                        >
                          {isCopied ? <Check size={14} /> : <ClipboardCopy size={14} />}
                          <span>{isCopied ? 'Copied Full Store Pack!' : `Copy ${store.name} Listing Pack`}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: SUBMISSION & INDEXING CHECKLIST */}
        {activeTab === 'CHECKLIST' && (
          <section className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-slate-900">
                    Launch &amp; Store Readiness Tracker
                  </h2>
                  <p className="text-xs text-slate-500">
                    Saved securely to Firestore (/adminSettings/launchState) strictly for {ADMIN_EMAIL}.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-mono font-bold tabular-nums">
                  {completedCount} / {CHECKLIST_ITEMS.length} Done
                </span>
              </div>

              <div className="space-y-2">
                {CHECKLIST_ITEMS.map((item) => {
                  const checked = Boolean(completedSteps[item.id]);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-900'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = { ...completedSteps, [item.id]: !checked };
                          setCompletedSteps(next);
                          persistAdminState(next, androidSha256, appleTeamId, notes);
                        }}
                        className="w-4 h-4 accent-emerald-600 rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs font-bold ${checked ? 'line-through opacity-75' : ''}`}>
                          {item.label}
                        </p>
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mt-0.5">
                          {item.group}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="pt-2">
                <label htmlFor="admin-launch-notes" className="block text-xs font-bold text-slate-800 mb-1.5">
                  Private Release Notes (Play / App Store / Search Console)
                </label>
                <textarea
                  id="admin-launch-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onBlur={() => persistAdminState(completedSteps, androidSha256, appleTeamId, notes)}
                  placeholder="Track build numbers, review status, or SHA-256 fingerprint notes..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-slate-400"
                />
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: SAFETY REPORTS & SUPPORT QUEUE */}
        {activeTab === 'MODERATION' && (
          <section className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <ShieldAlert size={16} className="text-rose-600" />
                  Safety Reports &amp; Member Support Queue
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review abuse reports, suspected underage accounts, and user support requests.
                </p>
              </div>
              <button
                type="button"
                onClick={loadModerationQueue}
                disabled={moderationLoading}
                className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={moderationLoading ? 'animate-spin' : ''} />
                <span>{moderationLoading ? 'Refreshing...' : 'Refresh Queue'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Safety Reports Column */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center justify-between">
                  <span>Safety Reports ({reportsQueue.length})</span>
                  <span className="text-[11px] font-mono text-rose-600">
                    {reportsQueue.filter((r) => r.status === 'OPEN').length} Open
                  </span>
                </h3>
                {reportsQueue.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-4">
                    No safety reports in the queue right now.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                    {reportsQueue.map((report) => (
                      <div key={report.id} className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/70">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            {report.targetUserName} · {report.reason.replace(/_/g, ' ')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              report.status === 'OPEN'
                                ? 'bg-rose-100 text-rose-800'
                                : report.status === 'RESOLVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {report.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Reported by <strong>{report.reporterName}</strong> · {new Date(report.createdAt).toLocaleString()}
                        </p>
                        {report.details && (
                          <p className="text-xs text-slate-800 bg-white border border-slate-200 rounded-lg p-2.5">
                            {report.details}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleModerationReportAction(report, 'RESOLVED', false)}
                            className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Mark Resolved
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerationReportAction(report, 'DISMISSED', false)}
                            className="min-h-[34px] px-3 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer"
                          >
                            Dismiss
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerationReportAction(report, 'RESOLVED', true)}
                            className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Ban size={12} />
                            <span>Suspend Profile</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Support Tickets Column */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <LifeBuoy size={13} className="text-indigo-600" />
                    Support Tickets ({ticketsQueue.length})
                  </span>
                  <span className="text-[11px] font-mono text-indigo-600">
                    {ticketsQueue.filter((t) => t.status !== 'RESOLVED').length} Active
                  </span>
                </h3>
                {ticketsQueue.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-4">
                    No open support tickets at the moment.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                    {ticketsQueue.map((ticket) => (
                      <div key={ticket.id} className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/70">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            [{ticket.category}] {ticket.subject}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              ticket.status === 'OPEN'
                                ? 'bg-amber-100 text-amber-800'
                                : ticket.status === 'IN_PROGRESS'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {ticket.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          From <strong>{ticket.email}</strong> · {new Date(ticket.createdAt).toLocaleString()}
                        </p>
                        <p className="text-xs text-slate-800 bg-white border border-slate-200 rounded-lg p-2.5 whitespace-pre-wrap">
                          {ticket.message}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleSupportTicketAction(ticket, 'IN_PROGRESS')}
                            className="min-h-[34px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            In Progress
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSupportTicketAction(ticket, 'RESOLVED')}
                            className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Resolve
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Stage 3: AI Advisory Content Queue + Member Appeals Queue */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* AI Advisory Content Queue */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Sparkles size={13} className="text-amber-600" />
                    AI Advisory Content Queue ({aiFlags.length})
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                    Advisory Only · No Auto-Ban
                  </span>
                </h3>
                {aiFlags.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-4">
                    No public posts, profiles, or photos currently flagged for advisory review.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                    {aiFlags.map((flag) => {
                      const isPending = flag.status === 'PENDING_REVIEW';
                      return (
                        <div key={flag.id} className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/70">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-slate-900">
                              {flag.authorName} · {flag.sourceType} · {flag.severity}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                flag.status === 'PENDING_REVIEW'
                                  ? 'bg-amber-100 text-amber-800'
                                  : flag.status === 'APPROVED_CLEAR'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : flag.status === 'REMOVED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-indigo-100 text-indigo-800'
                              }`}
                            >
                              {flag.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600">
                            Categories: {flag.categories.join(', ') || 'Safety Check'} · Recommended: {flag.recommendedAction}
                          </p>
                          <p className="text-xs text-slate-800 bg-white border border-slate-200 rounded-lg p-2.5">
                            “{flag.excerpt}”
                          </p>
                          <p className="text-[11px] text-slate-500">{flag.summary}</p>
                          {isPending && (
                            <div className="space-y-2 pt-1">
                              <input
                                type="text"
                                value={flagReasons[flag.id] || ''}
                                onChange={(e) => setFlagReasons((prev) => ({ ...prev, [flag.id]: e.target.value }))}
                                placeholder="Reviewer note / audit reason..."
                                className="w-full min-h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs"
                              />
                              <div className="flex flex-wrap gap-2">
                                {(['APPROVED_CLEAR', 'REMOVED', 'ESCALATED'] as const).map((nextStatus) => (
                                  <button
                                    key={nextStatus}
                                    type="button"
                                    disabled={decidingId === flag.id}
                                    onClick={async () => {
                                      setDecidingId(flag.id);
                                      try {
                                        const note =
                                          (flagReasons[flag.id] || '').trim() ||
                                          `Reviewed by Pendo Trust & Safety (${nextStatus}).`;
                                        await decideModerationFlag({ flag, status: nextStatus, reason: note });
                                        setAiFlags((prev) =>
                                          prev.map((item) =>
                                            item.id === flag.id
                                              ? {
                                                  ...item,
                                                  status: nextStatus,
                                                  reviewerNote: note,
                                                  reviewedAt: Date.now(),
                                                }
                                              : item
                                          )
                                        );
                                        toast.success(`Advisory flag updated to ${nextStatus}.`);
                                      } catch (err: any) {
                                        toast.error(err?.message || 'Unable to save moderation decision.');
                                      } finally {
                                        setDecidingId(null);
                                      }
                                    }}
                                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                                      nextStatus === 'APPROVED_CLEAR'
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                        : nextStatus === 'REMOVED'
                                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                        : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                    }`}
                                  >
                                    {nextStatus === 'APPROVED_CLEAR'
                                      ? 'Approve & Clear'
                                      : nextStatus === 'REMOVED'
                                      ? 'Remove Content'
                                      : 'Escalate'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Member Appeals Queue */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <ShieldAlert size={13} className="text-indigo-600" />
                    Member Appeals Queue ({appealsQueue.length})
                  </span>
                  <span className="text-[11px] font-mono text-indigo-600">
                    {appealsQueue.filter((a) => a.status === 'PENDING' || a.status === 'UNDER_REVIEW').length} Open
                  </span>
                </h3>
                {appealsQueue.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-4">
                    No member moderation or verification appeals awaiting review.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                    {appealsQueue.map((appeal) => {
                      const canAct = appeal.status === 'PENDING' || appeal.status === 'UNDER_REVIEW';
                      return (
                        <div key={appeal.id} className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/70">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-slate-900">
                              {appeal.userName} · {appeal.appealType.replace(/_/g, ' ')}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                appeal.status === 'PENDING'
                                  ? 'bg-amber-100 text-amber-800'
                                  : appeal.status === 'UNDER_REVIEW'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : appeal.status === 'OVERTURNED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {appeal.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600">
                            {appeal.userEmail || appeal.userId} · {new Date(appeal.createdAt).toLocaleString()}
                          </p>
                          <p className="text-xs text-slate-800 bg-white border border-slate-200 rounded-lg p-2.5 whitespace-pre-wrap">
                            {appeal.reason}
                          </p>
                          {appeal.adminNote && (
                            <p className="text-[11px] text-indigo-700 bg-indigo-50 rounded px-2.5 py-1.5">
                              Admin Note: {appeal.adminNote}
                            </p>
                          )}
                          {canAct && (
                            <div className="space-y-2 pt-1">
                              <input
                                type="text"
                                value={appealNotes[appeal.id] || ''}
                                onChange={(e) => setAppealNotes((prev) => ({ ...prev, [appeal.id]: e.target.value }))}
                                placeholder="Official response shown to member..."
                                className="w-full min-h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs"
                              />
                              <div className="flex flex-wrap gap-2">
                                {(['UNDER_REVIEW', 'UPHELD', 'OVERTURNED'] as const).map((nextStatus) => (
                                  <button
                                    key={nextStatus}
                                    type="button"
                                    disabled={decidingId === appeal.id}
                                    onClick={async () => {
                                      setDecidingId(appeal.id);
                                      try {
                                        const note =
                                          (appealNotes[appeal.id] || '').trim() ||
                                          (nextStatus === 'OVERTURNED'
                                            ? 'Appeal overturned after human Trust & Safety review.'
                                            : `Appeal marked ${nextStatus.replace(/_/g, ' ')}.`);
                                        await decideModerationAppeal({ appeal, status: nextStatus, adminNote: note });
                                        setAppealsQueue((prev) =>
                                          prev.map((item) =>
                                            item.id === appeal.id
                                              ? {
                                                  ...item,
                                                  status: nextStatus,
                                                  adminNote: note,
                                                  reviewedAt: Date.now(),
                                                }
                                              : item
                                          )
                                        );
                                        toast.success(`Appeal updated to ${nextStatus}.`);
                                      } catch (err: any) {
                                        toast.error(err?.message || 'Failed to update appeal.');
                                      } finally {
                                        setDecidingId(null);
                                      }
                                    }}
                                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                                      nextStatus === 'OVERTURNED'
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                        : nextStatus === 'UNDER_REVIEW'
                                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                        : 'bg-slate-700 hover:bg-slate-800 text-white'
                                    }`}
                                  >
                                    {nextStatus === 'UNDER_REVIEW'
                                      ? 'Mark Under Review'
                                      : nextStatus === 'UPHELD'
                                      ? 'Uphold Decision'
                                      : 'Overturn & Restore'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Human Moderation Decision Logs */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <FileText size={13} className="text-slate-600" />
                Recent Human Moderation Decision Logs ({decisionLogs.length})
              </h3>
              {decisionLogs.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-4">
                  No recorded human moderation decisions yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
                  {decisionLogs.slice(0, 20).map((log) => (
                    <div key={log.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="truncate text-slate-700">
                        <strong className="text-slate-900">{log.targetType}</strong> ({log.targetId}) →{' '}
                        <span className="font-bold">{log.decision}</span> · {log.reason}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 5: USERS MANAGEMENT & PENDO NGAO VERIFICATION QUEUE */}
        {activeTab === 'USERS_VERIF' && (
          <section className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <ShieldCheck size={16} className="text-indigo-600" />
                  Live Platform KPIs, Users &amp; Ngao Verification Queue
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verify identity selfies before awarding Pendo Ngao badges, and manage member suspensions.
                </p>
              </div>
              <button
                type="button"
                onClick={loadControlCenter}
                disabled={controlLoading}
                className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={controlLoading ? 'animate-spin' : ''} />
                <span>{controlLoading ? 'Refreshing...' : 'Refresh Live Data'}</span>
              </button>
            </div>

            {/* Live KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-slate-500 uppercase">Total Users</p>
                <p className="text-2xl font-black font-mono text-slate-900 mt-1">{controlCounts.totalUsers}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-slate-500 uppercase">Verified</p>
                <p className="text-2xl font-black font-mono text-emerald-700 mt-1">{controlCounts.verifiedUsers}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-slate-500 uppercase">Pending Ngao</p>
                <p className="text-2xl font-black font-mono text-amber-600 mt-1">{controlCounts.pendingVerifications}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-slate-500 uppercase">Active Matches</p>
                <p className="text-2xl font-black font-mono text-rose-600 mt-1">{controlCounts.activeMatches}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-slate-500 uppercase">Circles</p>
                <p className="text-2xl font-black font-mono text-indigo-700 mt-1">{controlCounts.totalCircles}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-slate-500 uppercase">Suspended</p>
                <p className="text-2xl font-black font-mono text-slate-700 mt-1">{controlCounts.suspendedUsers}</p>
              </div>
            </div>

            {/* Ngao Verification Requests */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                  Pendo Ngao Identity Verification Queue ({verifRequests.length})
                </h3>
                <span className="text-[11px] font-mono font-bold text-amber-700">
                  {verifRequests.filter((r) => r.status === 'PENDING').length} Pending Review
                </span>
              </div>

              {verifRequests.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-4">
                  No verification requests found yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {verifRequests.map((req) => {
                    const imgSrc = verifResolvedUrls[req.id] || req.selfiePreviewUrl;
                    const isBusy = reviewingReqId === req.id;
                    return (
                      <div key={req.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-extrabold text-slate-900">{req.userName}</p>
                            <p className="text-[11px] font-mono text-slate-500">
                              UID: {req.userId} · {req.method.replace('_', ' ')}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Submitted {new Date(req.submittedAt).toLocaleString()}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold shrink-0 ${
                              req.status === 'PENDING'
                                ? 'bg-amber-100 text-amber-800'
                                : req.status === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>

                        {imgSrc && (
                          <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-900 max-h-48 flex items-center justify-center">
                            <img src={imgSrc} alt={`${req.userName} verification`} className="max-h-48 object-contain" />
                          </div>
                        )}

                        {req.aiLivenessNote && (
                          <p className="text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-700">
                            <span className="font-bold">AI Liveness Pre-Check: </span>
                            {req.aiLivenessPassed ? 'Pass' : 'Flagged'} — {req.aiLivenessNote}
                          </p>
                        )}

                        {req.status === 'PENDING' ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={verifReasons[req.id] || ''}
                              onChange={(e) => setVerifReasons((prev) => ({ ...prev, [req.id]: e.target.value }))}
                              placeholder="Optional reviewer note / rejection reason..."
                              className="w-full min-h-[36px] px-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-900"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleReviewVerification(req, 'APPROVED')}
                                className="flex-1 min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <UserCheck size={14} />
                                <span>{isBusy ? 'Saving...' : 'Approve Ngao'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleReviewVerification(req, 'REJECTED')}
                                className="flex-1 min-h-[38px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <UserX size={14} />
                                <span>{isBusy ? 'Saving...' : 'Reject'}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          req.reviewerReason && (
                            <p className="text-[11px] text-slate-600">
                              <strong>Review Note:</strong> {req.reviewerReason}
                            </p>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Users Management Directory */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                  Member Directory ({adminUsers.length})
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={userSearchTerm}
                    onChange={(e) => setUserSearchTerm(e.target.value)}
                    placeholder="Search name, city, or UID..."
                    className="w-full min-h-[36px] pl-8 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                {adminUsers
                  .filter((u) => {
                    const q = userSearchTerm.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (u.name || '').toLowerCase().includes(q) ||
                      (u.location || '').toLowerCase().includes(q) ||
                      u.uid.toLowerCase().includes(q)
                    );
                  })
                  .map((u) => (
                    <div key={u.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-extrabold text-slate-900">
                            {u.name || 'Unnamed'} ({u.age || '18+'})
                          </span>
                          <span className="text-[11px] text-slate-500">{u.location || 'Kenya'}</span>
                          {u.isVerified && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Ngao Verified
                            </span>
                          )}
                          {u.suspended && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                              Suspended
                            </span>
                          )}
                          {u.accountStatus === 'DEACTIVATED' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Deactivated
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                          UID: {u.uid} · Trust: {u.trustScore ?? 0}%
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={suspendingUid === u.uid}
                        onClick={() => handleToggleUserSuspended(u)}
                        className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-60 ${
                          u.suspended
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-rose-600 hover:bg-rose-700 text-white'
                        }`}
                      >
                        {suspendingUid === u.uid
                          ? 'Updating...'
                          : u.suspended
                          ? 'Restore Account'
                          : 'Suspend'}
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 6: CIRCLES, AUDIT LOGS & SYSTEM ERRORS */}
        {activeTab === 'CIRCLES_SYSTEM' && (
          <section className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Activity size={16} className="text-teal-600" />
                  Community Circles, Admin Audit Trail &amp; System Logs
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Monitor Kenyan Vibe Circles, inspect moderation audit history, and review captured runtime errors.
                </p>
              </div>
              <button
                type="button"
                onClick={loadControlCenter}
                disabled={controlLoading}
                className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={controlLoading ? 'animate-spin' : ''} />
                <span>{controlLoading ? 'Refreshing...' : 'Refresh Logs'}</span>
              </button>
            </div>

            {/* Circles Overview */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Active Community Circles ({adminCircles.length})
              </h3>
              {adminCircles.length === 0 ? (
                <p className="text-xs text-slate-500">No Firestore circles recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {adminCircles.map((circle) => (
                    <div key={circle.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-900 truncate">{circle.name}</p>
                        <span className="text-[10px] font-mono font-bold text-slate-600 shrink-0">
                          {circle.memberCount || 0} members
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-2">{circle.tagline || circle.description}</p>
                      <p className="text-[10px] font-mono text-slate-400">
                        {circle.isOfficial ? 'Official Circle' : 'Member Circle'} · Min Trust {circle.minTrustScore}%
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Admin Audit Logs */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <FileText size={14} className="text-indigo-600" />
                  <span>Admin Audit Logs ({auditLogs.length})</span>
                </h3>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-4">No audit entries logged yet.</p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">{log.action}</span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700">{log.details}</p>
                        <p className="text-[10px] font-mono text-slate-400">
                          {log.targetType} · {log.targetId}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* System Error Logs */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <Eye size={14} className="text-rose-600" />
                  <span>System Error Logs ({systemErrors.length})</span>
                </h3>
                {systemErrors.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-4">No system errors captured.</p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {systemErrors.map((errLog) => (
                      <div key={errLog.id} className="p-3 rounded-xl border border-rose-200 bg-rose-50/50 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-rose-900">
                            {errLog.source} ({errLog.code})
                          </span>
                          <span className="text-[10px] font-mono text-rose-700">
                            {new Date(errLog.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-rose-950">{errLog.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 7: ANALYTICS & CSV EXPORTS */}
        {activeTab === 'ANALYTICS' && (
          <section className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <BarChart3 size={16} className="text-sky-600" />
                  Platform Growth, Global Reach, AI Cost &amp; Safety Analytics
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Computed from real Firestore &amp; server metrics without fabricated totals.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => {
                      setAnalyticsPeriod(period);
                      loadAnalyticsTab(period, analyticsDateRange, analyticsCountry);
                    }}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold cursor-pointer ${
                      analyticsPeriod === period
                        ? 'bg-sky-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {period}
                  </button>
                ))}
                <label className="sr-only" htmlFor="admin-analytics-range">Date Range</label>
                <select
                  id="admin-analytics-range"
                  value={analyticsDateRange}
                  onChange={(e) => {
                    const nextRange = e.target.value as AnalyticsDateRange;
                    setAnalyticsDateRange(nextRange);
                    loadAnalyticsTab(analyticsPeriod, nextRange, analyticsCountry);
                  }}
                  className="min-h-[38px] px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                >
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="90d">Last 90 Days</option>
                </select>
                <label className="sr-only" htmlFor="admin-analytics-country">Filter Country</label>
                <select
                  id="admin-analytics-country"
                  value={analyticsCountry}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    setAnalyticsCountry(nextCountry);
                    loadAnalyticsTab(analyticsPeriod, analyticsDateRange, nextCountry);
                  }}
                  className="min-h-[38px] px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                >
                  <option value="ALL">All Countries</option>
                  {GLOBAL_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.name}>{c.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    downloadAdminAnalyticsCsv(
                      analyticsPeriod,
                      analyticsDateRange,
                      analyticsCountry
                    ).catch((e) => toast.error(e.message))
                  }
                  className="min-h-[38px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {analyticsLoading && !analyticsReport ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                Loading analytics snapshots...
              </div>
            ) : analyticsReport ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <p className="text-[10px] font-bold text-slate-500 uppercase">Total / Verified Users</p>
                    <p className="text-2xl font-black font-mono text-slate-900 mt-1">
                      {analyticsReport.latest.totalUsers}{' '}
                      <span className="text-sm text-emerald-700">/ {analyticsReport.latest.verifiedUsers}</span>
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <p className="text-[10px] font-bold text-slate-500 uppercase">Profile Completion</p>
                    <p className="text-2xl font-black font-mono text-indigo-700 mt-1">
                      {analyticsReport.latest.avgCompletionPercent ?? 0}%{' '}
                      <span className="text-xs text-slate-500 font-semibold">
                        ({analyticsReport.latest.completedProfiles ?? 0} ≥80%)
                      </span>
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <p className="text-[10px] font-bold text-slate-500 uppercase">Matches / Circles</p>
                    <p className="text-2xl font-black font-mono text-rose-600 mt-1">
                      {analyticsReport.latest.activeMatches}{' '}
                      <span className="text-sm text-indigo-700">/ {analyticsReport.latest.circlesCount}</span>
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <p className="text-[10px] font-bold text-slate-500 uppercase">AI Requests / Cost</p>
                    <p className="text-2xl font-black font-mono text-slate-900 mt-1">
                      {analyticsReport.aiMetrics.requestsTotal}{' '}
                      <span className="text-sm text-emerald-700">
                        (${analyticsReport.aiMetrics.estimatedMonthlyCostUsd.toFixed(4)})
                      </span>
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <p className="text-[10px] font-bold text-slate-500 uppercase">Moderation / Appeals</p>
                    <p className="text-2xl font-black font-mono text-amber-700 mt-1">
                      {analyticsReport.latest.moderationPending} / {analyticsReport.latest.pendingAppeals}
                    </p>
                  </div>
                </div>

                {/* Country Breakdown Table */}
                {analyticsReport.countryBreakdown && analyticsReport.countryBreakdown.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <Globe size={14} className="text-sky-600" />
                      Active Members by Country ({analyticsReport.countryBreakdown.length})
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {analyticsReport.countryBreakdown.map((item) => (
                        <div key={item.country} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800 truncate">{item.country}</span>
                          <span className="text-xs font-mono font-bold text-slate-900 shrink-0">
                            {item.users} <span className="text-[10px] text-emerald-700">({item.verified}✓)</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Visual Progress Breakdown Bars */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Efficiency &amp; Trust Ratios
                  </h3>
                  {[
                    {
                      label: 'Ngao Verified Member Share',
                      pct:
                        analyticsReport.latest.totalUsers > 0
                          ? Math.round((analyticsReport.latest.verifiedUsers / analyticsReport.latest.totalUsers) * 100)
                          : 0,
                      color: 'bg-emerald-600',
                    },
                    {
                      label: 'AI Response Cache Hit Rate',
                      pct: analyticsReport.aiMetrics.cacheHitRatePercent,
                      color: 'bg-indigo-600',
                    },
                    {
                      label: 'Monthly AI Budget Used',
                      pct: analyticsReport.aiMetrics.budgetUtilizationPercent,
                      color: 'bg-amber-600',
                    },
                  ].map((bar) => (
                    <div key={bar.label} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-700">
                        <span>{bar.label}</span>
                        <span className="font-mono">{bar.pct}%</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${Math.min(100, bar.pct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Snapshot Table + Date Filter */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Daily Snapshots ({analyticsReport.snapshots.length}) · {analyticsReport.countryFilter || 'ALL'} ({analyticsReport.dateRange || '30d'})
                    </h3>
                    <input
                      type="text"
                      value={analyticsDateFilter}
                      onChange={(e) => setAnalyticsDateFilter(e.target.value)}
                      placeholder="Filter date (YYYY-MM-DD)..."
                      className="min-h-[34px] px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Users</th>
                          <th className="py-2 pr-3">Verified</th>
                          <th className="py-2 pr-3">Matches</th>
                          <th className="py-2 pr-3">AI Reqs</th>
                          <th className="py-2 pr-3">AI Cost</th>
                          <th className="py-2">Failed Jobs</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {analyticsReport.snapshots
                          .filter((s) => !analyticsDateFilter.trim() || s.dateKey.includes(analyticsDateFilter.trim()))
                          .map((s) => (
                            <tr key={s.dateKey}>
                              <td className="py-2 pr-3">{s.dateKey}</td>
                              <td className="py-2 pr-3">{s.totalUsers}</td>
                              <td className="py-2 pr-3 text-emerald-700">{s.verifiedUsers}</td>
                              <td className="py-2 pr-3">{s.activeMatches}</td>
                              <td className="py-2 pr-3">{s.aiRequests}</td>
                              <td className="py-2 pr-3">${s.aiEstimatedCostUsd.toFixed(4)}</td>
                              <td className="py-2">{s.failedJobs}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : null}
          </section>
        )}

        {/* TAB 8: AI CONFIG, SCHEDULED JOBS, NOTIFICATION RETRIES & SYSTEM HEALTH */}
        {activeTab === 'AUTOMATION_HEALTH' && (
          <section className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <HeartPulse size={16} className="text-purple-600" />
                  System Health, AI Budget Controls, Background Jobs &amp; Notification Retries
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real runtime probe, Gemini quota/budget switches, all 10 scheduled jobs, and delivery retry status.
                </p>
              </div>
              <button
                type="button"
                onClick={loadAutomationAndHealthTab}
                disabled={healthLoading}
                className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={healthLoading ? 'animate-spin' : ''} />
                <span>{healthLoading ? 'Checking...' : 'Run Health Check'}</span>
              </button>
            </div>

            {/* Health Subsystems */}
            {healthReport && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Infrastructure Subsystems ({healthReport.environment})
                  </h3>
                  <span
                    className={`px-2.5 py-1 rounded text-xs font-extrabold ${
                      healthReport.overallStatus === 'HEALTHY'
                        ? 'bg-emerald-100 text-emerald-800'
                        : healthReport.overallStatus === 'DEGRADED'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    Overall: {healthReport.overallStatus} · Uptime {healthReport.uptimeSeconds}s
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {healthReport.subsystems.map((sub) => (
                    <div key={sub.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900">{sub.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                            sub.status === 'HEALTHY'
                              ? 'bg-emerald-100 text-emerald-800'
                              : sub.status === 'UNCONFIGURED' || sub.status === 'DEGRADED'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">{sub.detail}</p>
                      {typeof sub.latencyMs === 'number' && (
                        <p className="text-[10px] font-mono text-slate-400">Latency: {sub.latencyMs}ms</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Cost Controls & Config */}
            {aiConfig && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Sliders size={14} className="text-indigo-600" />
                    AI Model, Quota, Cache &amp; Monthly Budget Controls
                  </h3>
                  {aiMetrics && (
                    <span className="text-xs font-mono text-slate-600">
                      Cache Hits: {aiMetrics.cacheHitRatePercent}% · Spend ${aiMetrics.estimatedMonthlyCostUsd.toFixed(4)} / ${aiMetrics.monthlyBudgetUsd}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Gemini Model</label>
                    <select
                      value={aiConfig.model}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, model: e.target.value as AiConfigSettings['model'] })
                      }
                      className="w-full min-h-[38px] px-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Daily User Quota</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={aiConfig.dailyUserQuota}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, dailyUserQuota: Math.max(1, parseInt(e.target.value, 10) || 1) })
                      }
                      className="w-full min-h-[38px] px-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Monthly Budget (USD)</label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={aiConfig.monthlyBudgetUsd}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, monthlyBudgetUsd: Math.max(1, parseFloat(e.target.value) || 1) })
                      }
                      className="w-full min-h-[38px] px-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Response Cache TTL (ms)</label>
                    <input
                      type="number"
                      min={0}
                      step={60000}
                      value={aiConfig.cacheTtlMs}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, cacheTtlMs: Math.max(0, parseInt(e.target.value, 10) || 0) })
                      }
                      className="w-full min-h-[38px] px-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-3 text-xs">
                    {(
                      [
                        { key: 'assistantEnabled', label: 'Pendo AI Chat' },
                        { key: 'profileAssistEnabled', label: 'Profile Studio' },
                        { key: 'advisoryModerationEnabled', label: 'Advisory Moderation' },
                      ] as const
                    ).map((tog) => (
                      <label key={tog.key} className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={aiConfig[tog.key]}
                          onChange={(e) => setAiConfig({ ...aiConfig, [tog.key]: e.target.checked })}
                          className="accent-indigo-600"
                        />
                        <span>{tog.label}</span>
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={savingAiConfig}
                    onClick={async () => {
                      setSavingAiConfig(true);
                      try {
                        const updated = await saveAdminAiConfig(aiConfig);
                        setAiConfig(updated);
                        toast.success('AI cost & model settings saved.');
                      } catch (err: any) {
                        toast.error(err?.message || 'Failed to save AI config.');
                      } finally {
                        setSavingAiConfig(false);
                      }
                    }}
                    className="min-h-[38px] px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                  >
                    {savingAiConfig ? 'Saving...' : 'Save AI Settings'}
                  </button>
                </div>
              </div>
            )}

            {/* 10 Scheduled Background Jobs */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Scheduled Background Jobs ({scheduledJobs.length}) &amp; Idempotent Runner
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {scheduledJobs.map((job) => {
                  const lastExec = jobExecutions.find((e) => e.jobName === job.jobName);
                  const isRunning = runningJobName === job.jobName;
                  return (
                    <div key={job.jobName} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 truncate">{job.jobName}</p>
                          <p className="text-[11px] text-slate-600">{job.description}</p>
                          <p className="text-[10px] font-mono text-slate-400 mt-0.5">Cron: {job.scheduleCron}</p>
                        </div>
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={async () => {
                            setRunningJobName(job.jobName);
                            try {
                              const exec = await triggerAdminJobRun(job.jobName);
                              setJobExecutions((prev) => [exec, ...prev]);
                              toast.success(`${job.jobName}: ${exec.status}`);
                            } catch (err: any) {
                              toast.error(err?.message || 'Job failed.');
                            } finally {
                              setRunningJobName(null);
                            }
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Play size={11} />
                          <span>{isRunning ? 'Running...' : 'Run Now'}</span>
                        </button>
                      </div>
                      {lastExec && (
                        <p className="text-[10px] font-mono text-slate-600 bg-white border border-slate-200 rounded px-2 py-1">
                          Last: {lastExec.status} ({lastExec.processedCount} items, {lastExec.durationMs}ms) — {lastExec.details}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Notification Deliveries & Retries */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <BellRing size={14} className="text-rose-600" />
                  Notification Delivery Ledger ({notificationDeliveries.length})
                </h3>
                <button
                  type="button"
                  disabled={retryingDeliveries}
                  onClick={async () => {
                    setRetryingDeliveries(true);
                    try {
                      const res = await triggerAdminNotificationRetry();
                      setNotificationDeliveries(res.deliveries);
                      toast.success(`Retried ${res.retried} delivery record(s) · Succeeded: ${res.succeeded}`);
                    } catch (err: any) {
                      toast.error(err?.message || 'Retry failed.');
                    } finally {
                      setRetryingDeliveries(false);
                    }
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {retryingDeliveries ? 'Retrying...' : 'Retry Failed Deliveries'}
                </button>
              </div>
              {notificationDeliveries.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-4">
                  No notification delivery records logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
                  {notificationDeliveries.slice(0, 15).map((d) => (
                    <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="truncate">
                        <strong>{d.channel}</strong> · {d.category} · {d.userId}
                        {d.lastError ? ` (${d.lastError})` : ''}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono font-bold shrink-0">
                        {d.status} ({d.attempts}/{d.maxAttempts})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Backup & Disaster Recovery Readiness */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Database size={14} className="text-emerald-600" />
                    Backup &amp; Disaster Recovery Readiness
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Schema migration <span className="font-mono font-bold">{backupManifest?.migrationVersion || 'stage5-v5.0.0'}</span> · Runbook: <span className="font-mono">docs/BACKUP_AND_DISASTER_RECOVERY.md</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={downloadingBackup}
                  onClick={handleDownloadBackupManifest}
                  className="min-h-[38px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} />
                  <span>{downloadingBackup ? 'Exporting...' : 'Download Backup Manifest (JSON)'}</span>
                </button>
              </div>
              {backupManifest && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Project / Database</p>
                    <p className="font-mono font-bold text-slate-900 truncate mt-0.5">{backupManifest.projectId}</p>
                    <p className="font-mono text-[10px] text-slate-500 truncate">{backupManifest.databaseId}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Protected Collections</p>
                    <p className="font-mono font-bold text-emerald-700 mt-0.5">{backupManifest.collectionsCount} collections tracked</p>
                    <p className="text-[10px] text-slate-500">Excludes API keys &amp; secrets</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Safeguards</p>
                    <p className="text-[11px] font-bold text-slate-800 mt-0.5">
                      PITR Recommended · Rules Verified
                    </p>
                    <p className="font-mono text-[10px] text-slate-500">{backupManifest.safeguards.rulesTestSuite}</p>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 9: STAGE 6 SOCIAL & CONTENT MODERATION */}
        {activeTab === 'SOCIAL_MOD' && (
          <section className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Flag size={16} className="text-rose-600" />
                  Social Feed, Stories, Events &amp; Hashtags Moderation
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real counts from Firestore. Review member reports and remove violating public content or tags.
                </p>
              </div>
              <button
                type="button"
                onClick={loadSocialModerationTab}
                disabled={socialModLoading}
                className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={socialModLoading ? 'animate-spin' : ''} />
                <span>{socialModLoading ? 'Refreshing...' : 'Refresh Social Metrics'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: 'Recent Posts', value: socialCounts.posts },
                { label: 'Active Stories', value: socialCounts.stories },
                { label: 'Upcoming Events', value: socialCounts.events },
                { label: 'Follows Graph', value: socialCounts.follows },
                { label: 'Open Reports', value: socialCounts.openReports },
              ].map((stat) => (
                <div key={stat.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <p className="text-[11px] font-bold text-slate-500">{stat.label}</p>
                  <p className="text-xl font-black font-mono text-slate-900 mt-0.5">{stat.value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Social Content Reports ({socialReports.length})
                </h3>
                {socialReports.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-4">
                    No social reports queued right now.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                    {socialReports.map((rep) => (
                      <div key={rep.id} className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/70">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            {rep.targetType} · {rep.reason.replace(/_/g, ' ')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              rep.status === 'OPEN'
                                ? 'bg-rose-100 text-rose-800'
                                : rep.status === 'RESOLVED_REMOVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {rep.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Reporter: <strong>{rep.reporterName}</strong> · {new Date(rep.createdAt).toLocaleString()}
                        </p>
                        {rep.targetExcerpt && (
                          <p className="text-xs text-slate-800 bg-white border border-slate-200 rounded-lg p-2.5">
                            “{rep.targetExcerpt}”
                          </p>
                        )}
                        <p className="text-[11px] text-slate-700">{rep.details}</p>
                        {rep.status === 'OPEN' && (
                          <div className="space-y-2 pt-1">
                            <input
                              type="text"
                              value={socialModNote[rep.id] || ''}
                              onChange={(e) => setSocialModNote((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                              placeholder="Moderation audit note..."
                              className="w-full min-h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={socialActionId === rep.id}
                                onClick={async () => {
                                  setSocialActionId(rep.id);
                                  try {
                                    await resolveSocialReportAndModerateTarget({
                                      report: rep,
                                      action: 'REMOVE_CONTENT',
                                      adminUid: authUser?.uid || 'admin',
                                      adminEmail: authUser?.email || ADMIN_EMAIL,
                                      note: socialModNote[rep.id] || 'Removed by Trust & Safety moderation',
                                    });
                                    setSocialReports((prev) =>
                                      prev.map((r) => (r.id === rep.id ? { ...r, status: 'RESOLVED_REMOVED' } : r))
                                    );
                                    toast.success('Content removed and report resolved.');
                                  } catch (err: any) {
                                    toast.error(err?.message || 'Action failed.');
                                  } finally {
                                    setSocialActionId(null);
                                  }
                                }}
                                className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                              >
                                Remove Content
                              </button>
                              <button
                                type="button"
                                disabled={socialActionId === rep.id}
                                onClick={async () => {
                                  setSocialActionId(rep.id);
                                  try {
                                    await resolveSocialReportAndModerateTarget({
                                      report: rep,
                                      action: 'DISMISS',
                                      adminUid: authUser?.uid || 'admin',
                                      adminEmail: authUser?.email || ADMIN_EMAIL,
                                      note: socialModNote[rep.id] || 'Dismissed after review',
                                    });
                                    setSocialReports((prev) =>
                                      prev.map((r) => (r.id === rep.id ? { ...r, status: 'DISMISSED' } : r))
                                    );
                                    toast.success('Report dismissed.');
                                  } catch (err: any) {
                                    toast.error(err?.message || 'Action failed.');
                                  } finally {
                                    setSocialActionId(null);
                                  }
                                }}
                                className="min-h-[34px] px-3 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                              >
                                Dismiss
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Hash size={14} className="text-rose-600" />
                    Trending Hashtags Moderation ({socialHashtags.length})
                  </h3>
                  {socialHashtags.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-4">No active hashtags indexed yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                      {socialHashtags.map((tag) => (
                        <div key={tag.tag} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-bold text-slate-900">{tag.displayTag}</span>
                            <span className="ml-2 text-[11px] text-slate-500">{tag.postsCount} posts</span>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminDeleteHashtag(
                                  tag.tag,
                                  authUser?.uid || 'admin',
                                  authUser?.email || ADMIN_EMAIL
                                );
                                setSocialHashtags((prev) => prev.filter((t) => t.tag !== tag.tag));
                                toast.success(`Removed ${tag.displayTag}`);
                              } catch (err: any) {
                                toast.error(err?.message || 'Unable to remove hashtag.');
                              }
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 size={12} />
                            <span>Remove Tag</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                    Recent Public Posts &amp; Events Snapshot
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Posts loaded: <strong>{socialRecentPosts.length}</strong> · Stories loaded: <strong>{socialRecentStories.length}</strong> · Events loaded: <strong>{socialRecentEvents.length}</strong>
                  </p>
                  {socialRecentPosts.slice(0, 4).map((p) => (
                    <div key={p.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <span className="font-bold text-slate-900">{p.authorName}</span>
                      <span className="ml-2 text-[10px] text-slate-500">{p.visibility}{p.removed ? ' (Removed)' : ''}</span>
                      <p className="text-[11px] text-slate-700 truncate mt-0.5">{p.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
};

export default AdminDashboard;
