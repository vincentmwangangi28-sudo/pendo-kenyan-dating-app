export type AppLanguage = 'en' | 'sw' | 'sheng';

export type ReminderFrequency = 'INSTANT' | 'DAILY' | 'WEEKLY' | 'OFF';

export interface ProfilePromptItem {
  question: string;
  answer: string;
}

export interface UserProfile {
  uid?: string;
  name: string;
  age: number;
  birthYear?: number;
  birthDate?: string; // Stored strictly in /users/{uid}/private/info, never public discovery
  ageAttested18Plus?: boolean;
  country?: string;
  location: string;
  neighborhood?: string;
  zodiacSign?: string;
  bio: string;
  interests: string[];
  languages: string[];
  gender: string;
  lookingFor: string;
  connectionIntent?: string;
  prompts?: ProfilePromptItem[];
  preferredLanguage?: AppLanguage;
  reminderFrequency?: ReminderFrequency;
  photoUrl: string;
  photoUrls?: string[];
  voiceUrl?: string; // Audio intro
  boostExpiresAt?: number; // Timestamp for when profile boost expires
  isVerified?: boolean; // Admin-approved Ngao verification badge ONLY
  verificationStatus?: 'UNVERIFIED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  verificationMethod?: string;
  verificationNote?: string;
  verificationSubmittedAt?: number;
  verificationReviewedAt?: number;
  trustScore?: number; // Explainable 0-100 profile completeness + trust score
  profileCompletionPercent?: number;
  subscriptionTier?: 'FREE';
  vibeCircle?: string;
  recommendedVibeCircle?: string;
  vibeQuizCompleted?: boolean;
  ageVerified?: boolean;
  emailVerified?: boolean;
  authProvider?: 'google' | 'password' | 'guest';
  dataSaverEnabled?: boolean;
  isDiscoverable?: boolean;
  locationPrivacyMode?: 'CITY_ONLY' | 'PRECISE';
  notificationsEnabled?: boolean;
  accountStatus?: 'ACTIVE' | 'DEACTIVATED';
  blockedUserIds?: string[];
  suspended?: boolean;
  giftsSent?: number;
  giftsReceived?: number;
  createdAt?: number;
  updatedAt?: number;
  recommendationWeights?: RecommendationWeights;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  // Stage 6 Social Network extensions (public profile metrics & social privacy defaults)
  followersCount?: number;
  followingCount?: number;
  connectionsCount?: number;
  postsCount?: number;
  storageUsedBytes?: number;
  profilePostVisibility?: 'PUBLIC' | 'CONNECTIONS';
  storyVisibilityDefault?: 'PUBLIC' | 'CONNECTIONS' | 'FOLLOWERS';
  albumVisibilityDefault?: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
  allowTagging?: boolean;
  mutedUserIds?: string[];
  followedHashtags?: string[];
}

export interface MatchProfile {
  id: string;
  name: string;
  age: number;
  country?: string;
  location: string;
  neighborhood?: string;
  zodiacSign?: string;
  bio: string;
  interests: string[];
  languages: string[];
  gender?: string;
  lookingFor?: string;
  connectionIntent?: string;
  prompts?: ProfilePromptItem[];
  photoUrl: string;
  photoUrls?: string[];
  voiceUrl?: string; // Audio intro
  distance: number; // in km
  isVerified?: boolean; // Admin-approved verification status
  verificationStatus?: 'UNVERIFIED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  trustScore?: number; // 0-100 trust score
  subscriptionTier?: 'FREE';
  vibeCircle?: string;
  boostExpiresAt?: number;
  isSampleProfile?: boolean;
  badges?: ('Verified' | 'Top Pick' | 'Newbie' | 'Compatible')[];
  coordinates?: {
    latitude: number;
    longitude: number;
  };
}

export interface VirtualGift {
  id: string;
  name: string;
  swahiliTag: string;
  desc: string;
  icon: string;
  color: string;
}

export interface SafetyCheckin {
  id: string;
  userId: string;
  userName: string;
  matchId?: string;
  matchName: string;
  venueName: string;
  city: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  status: 'ACTIVE' | 'SAFE_COMPLETED' | 'ALERT_TRIGGERED';
  createdAt: number;
  checkInBy: number;
}

export interface GroupProfile {
  id: string;
  name: string;
  description: string;
  interest: string;
  category?: string;
  photoUrl: string;
  membersCount: number;
}

export interface HangoutSpot {
  id: string;
  name: string;
  type: 'PUB' | 'MALL' | 'CHURCH' | 'NATURE' | 'EVENT';
  location: string;
  photoUrl: string;
  activeCount: number;
  trending: boolean;
  mapsUri?: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
}

export interface ChatMessage {
  id: string;
  senderId: 'me' | string;
  senderName?: string;
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  timestamp: Date;
  isSystem?: boolean;
  isDemoReply?: boolean;
  status?: 'sent' | 'delivered' | 'read';
  translation?: string;
  reactions?: { [emoji: string]: number };
  userReaction?: string;
}

export interface ChatSession {
  matchId: string; // Deterministic sorted pair ID for 1:1 chats, or circle/group ID
  participants?: string[];
  isGroup?: boolean;
  isVenue?: boolean;
  isSampleChat?: boolean;
  isMatched?: boolean;
  matchName: string;
  matchPhoto: string;
  lastMessage: string;
  unreadCount: number;
  unreadCounts?: Record<string, number>;
  lastReadAt?: Record<string, number>;
  updatedAt?: number;
  messages: ChatMessage[];
}

export interface MatchRecord {
  id: string;
  participants: string[];
  participantNames: Record<string, string>;
  participantPhotos: Record<string, string>;
  status: 'MATCHED' | 'UNMATCHED';
  initiatedBy: string;
  unmatchedBy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface VibeMeetupEvent {
  id: string;
  title: string;
  vibeCircle: string;
  city: string;
  venueName: string;
  dateLabel: string;
  coverKes: 0;
  minAge: number;
  minTrustScore: number;
  maxCapacity: number;
  rsvpCount: number;
  hasRsvped?: boolean;
  description: string;
  safeHostName: string;
}

export interface CircleCommunity {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  photoUrl: string;
  ownerId: string;
  moderatorIds: string[];
  minAge: number;
  minTrustScore: number;
  memberCount: number;
  isOfficial: boolean;
  groupChatId?: string;
  createdAt: number;
}

export interface CircleMembership {
  circleId: string;
  userId: string;
  userName: string;
  userPhoto: string;
  role: 'OWNER' | 'MODERATOR' | 'MEMBER';
  joinedAt: number;
}

export interface CirclePost {
  id: string;
  circleId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  authorVerified?: boolean;
  content: string;
  likesCount: number;
  commentsCount: number;
  pinned?: boolean;
  removed?: boolean;
  createdAt: number;
}

export interface CircleComment {
  id: string;
  circleId: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  content: string;
  createdAt: number;
}

export type AppNotificationType =
  | 'MATCH'
  | 'MESSAGE'
  | 'LIKE'
  | 'ZAWADI'
  | 'MEETUP'
  | 'CIRCLE'
  | 'VERIFICATION'
  | 'ACCOUNT'
  | 'FOLLOW'
  | 'CONNECTION_REQUEST'
  | 'CONNECTION_ACCEPTED'
  | 'POST_LIKE'
  | 'POST_COMMENT'
  | 'MENTION'
  | 'TAG'
  | 'STORY'
  | 'EVENT'
  | 'COMMUNITY_UPDATE';

export interface AppNotification {
  id: string;
  userId: string;
  senderId?: string;
  type: AppNotificationType;
  title: string;
  body: string;
  read: boolean;
  targetView?: AppView;
  targetId?: string;
  dedupeKey?: string;
  createdAt: number;
}

export interface NotificationPreferences {
  userId: string;
  matches: boolean;
  messages: boolean;
  likes: boolean;
  circles: boolean;
  verification: boolean;
  account: boolean;
  social?: boolean;
  events?: boolean;
  stories?: boolean;
  reminderFrequency?: ReminderFrequency;
  preferredLanguage?: AppLanguage;
  fcmEnabled?: boolean;
  fcmToken?: string;
  updatedAt: number;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  userName: string;
  method: 'LIVE_SELFIE' | 'IDENTITY_DOCUMENT';
  selfieStoragePath?: string;
  selfiePreviewUrl?: string;
  aiLivenessPassed?: boolean;
  aiLivenessNote?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  submittedAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
  reviewerReason?: string;
  retentionExpiresAt: number;
}

export interface VerificationHistoryEntry {
  id: string;
  userId: string;
  action: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'RESUBMITTED';
  actorId: string;
  note: string;
  createdAt: number;
}

export interface ZawadiTransaction {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  giftId: string;
  giftName: string;
  amountKes: 0;
  currency: 'KES';
  status: 'CONFIRMED_FREE';
  idempotencyKey: string;
  createdAt: number;
}

export interface BoostTransaction {
  id: string;
  userId: string;
  planId: string;
  planName: string;
  paymentMethod: 'FREE_COMMUNITY' | 'MPESA_STK' | 'STRIPE_CARD';
  amountKes: number;
  currency: 'KES';
  status: 'CONFIRMED_FREE' | 'PENDING_GATEWAY' | 'UNCONFIGURED_GATEWAY';
  expiresAt: number;
  idempotencyKey: string;
  createdAt: number;
}

export interface AdminAuditLog {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetId: string;
  targetType: 'USER' | 'VERIFICATION' | 'REPORT' | 'TICKET' | 'CIRCLE' | 'SYSTEM' | 'POST' | 'STORY' | 'EVENT' | 'HASHTAG' | 'MEDIA';
  details: string;
  createdAt: number;
}

export interface SystemErrorLog {
  id: string;
  userId?: string;
  source: string;
  code: string;
  message: string;
  createdAt: number;
}

export type ReportReason =
  | 'HARASSMENT'
  | 'FAKE_PROFILE'
  | 'UNDERAGE_SUSPECTED'
  | 'SCAM_OR_SOLICITATION'
  | 'INAPPROPRIATE_CONTENT'
  | 'OTHER';

export interface UserReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetUserId: string;
  targetUserName: string;
  reason: ReportReason;
  details: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  createdAt: number;
}

export interface SupportTicket {
  id: string;
  userId: string;
  email: string;
  category: 'ACCOUNT' | 'SAFETY' | 'VERIFICATION' | 'BUG' | 'FEEDBACK';
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: number;
}

export enum AppView {
  LANDING = 'LANDING',
  FEED = 'FEED',
  DASHBOARD = 'DASHBOARD',
  PROFILE_SETUP = 'PROFILE_SETUP',
  PUBLIC_PROFILE = 'PUBLIC_PROFILE',
  DISCOVERY = 'DISCOVERY',
  VIBES = 'VIBES',
  EVENTS = 'EVENTS',
  SEARCH = 'SEARCH',
  HANGOUTS = 'HANGOUTS',
  CHAT_LIST = 'CHAT_LIST',
  CHAT_ROOM = 'CHAT_ROOM',
  GROUP_CREATION = 'GROUP_CREATION',
  VOICE_COACH = 'VOICE_COACH',
  MEET = 'MEET',
  ADMIN = 'ADMIN',
}

// ============================================================================
// STAGE 3: AI INTELLIGENCE, RECOMMENDATIONS, AUTOMATION & MONITORING TYPES
// ============================================================================

export type PendoAiLanguageHint = 'AUTO' | 'ENGLISH' | 'SWAHILI' | 'SHENG';

export interface PendoAiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  aiGenerated?: boolean;
  fallbackUsed?: boolean;
  model?: string;
  languageDetected?: PendoAiLanguageHint;
  createdAt: number;
}

export interface PendoAiChatResponse {
  reply: string;
  aiGenerated: true;
  advisoryNotice: string;
  fallbackUsed: boolean;
  cached: boolean;
  model: string;
  promptTokens: number;
  candidateTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  remainingDailyQuota: number;
  languageDetected: PendoAiLanguageHint;
}

export type ProfileAssistMode =
  | 'ENHANCE_BIO'
  | 'SUGGEST_INTERESTS'
  | 'CLARITY_GRAMMAR'
  | 'TRANSLATE_EN_SW';

export interface ProfileAssistResult {
  mode: ProfileAssistMode;
  originalText: string;
  previewText: string;
  suggestedInterests: string[];
  notes: string[];
  translationLang?: 'en' | 'sw';
  requiresUserApproval: true;
  aiGenerated: true;
  fallbackUsed: boolean;
  cached: boolean;
  model: string;
  estimatedCostUsd: number;
  remainingDailyQuota: number;
}

export interface RecommendationWeights {
  interests: number;
  languages: number;
  location: number;
  lookingFor: number;
  completeness: number;
  trust: number;
}

export interface RecommendationFactor {
  key: 'interests' | 'languages' | 'location' | 'lookingFor' | 'completeness' | 'trust';
  label: string;
  points: number;
}

export interface RankedMatchProfile {
  profile: MatchProfile;
  score: number;
  factors: RecommendationFactor[];
  summaryText: string;
  isOnCooldown: boolean;
}

export type CommunityFeedFilter = 'ALL' | 'RECOMMENDED' | 'TRENDING' | 'RECENTLY_ACTIVE';

export interface CommunityInsight {
  circle: CircleCommunity;
  recommendationScore: number;
  trendingScore: number;
  recentActivityCount: number;
  lastActivityAt: number;
  reason: string;
}

export type ModerationSourceType =
  | 'BIO'
  | 'CIRCLE_POST'
  | 'CIRCLE_COMMENT'
  | 'USER_REPORT'
  | 'PUBLIC_PROFILE'
  | 'SOCIAL_POST'
  | 'SOCIAL_COMMENT'
  | 'STORY'
  | 'EVENT'
  | 'ALBUM_PHOTO';

export interface ModerationAdvisoryResult {
  flagged: boolean;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  categories: string[];
  summary: string;
  recommendedAction: 'APPROVE' | 'REVIEW' | 'ESCALATE_HUMAN';
  aiAdvisoryOnly: true;
  autoBanAllowed: false;
  fallbackUsed: boolean;
  model: string;
}

export interface ModerationFlag {
  id: string;
  sourceType: ModerationSourceType;
  sourceId: string;
  authorId: string;
  authorName: string;
  excerpt: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  categories: string[];
  summary: string;
  recommendedAction: 'APPROVE' | 'REVIEW' | 'ESCALATE_HUMAN';
  aiAdvisoryOnly: true;
  status: 'PENDING_REVIEW' | 'APPROVED_CLEAR' | 'REMOVED' | 'ESCALATED';
  reviewedBy?: string;
  reviewerNote?: string;
  reviewedAt?: number;
  createdAt: number;
}

export interface ModerationAppeal {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  appealType: 'VERIFICATION_REJECTION' | 'CONTENT_FLAG' | 'ACCOUNT_SUSPENSION';
  targetId?: string;
  reason: string;
  status: 'PENDING' | 'UNDER_REVIEW' | 'UPHELD' | 'OVERTURNED';
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: number;
  createdAt: number;
}

export interface ModerationDecisionLog {
  id: string;
  targetType: 'MODERATION_FLAG' | 'MODERATION_APPEAL' | 'REPORT' | 'VERIFICATION';
  targetId: string;
  adminUid: string;
  adminEmail: string;
  decision: string;
  reason: string;
  aiRecommendedAction?: string;
  createdAt: number;
}

export interface NotificationDeliveryRecord {
  id: string;
  notificationId?: string;
  userId: string;
  channel: 'IN_APP' | 'EMAIL' | 'PUSH';
  category: AppNotification['type'];
  status: 'PENDING' | 'SENT' | 'RETRYING' | 'FAILED' | 'SKIPPED_UNCONFIGURED' | 'SUPPRESSED';
  attempts: number;
  maxAttempts: number;
  nextRetryAt?: number;
  lastError?: string;
  dedupeKey?: string;
  createdAt: number;
  updatedAt: number;
}

export type JobName =
  | 'DAILY_METRICS_AGGREGATION'
  | 'INACTIVE_DRAFT_NUDGE'
  | 'VERIFICATION_RETENTION_CLEANUP'
  | 'COMMUNITY_TRENDING_REFRESH'
  | 'EXPIRED_BOOST_CLEANUP'
  | 'FAILED_NOTIFICATION_RETRIES'
  | 'ANALYTICS_DAILY_SNAPSHOT'
  | 'EPHEMERAL_VOICE_ROOM_CLEANUP'
  | 'MODERATION_QUEUE_ESCALATION'
  | 'SYSTEM_HEALTH_COST_CHECK';

export interface JobExecutionRecord {
  id: string;
  jobName: JobName;
  trigger: 'SCHEDULED_CRON' | 'CLOUD_FUNCTION' | 'ADMIN_MANUAL';
  idempotencyKey: string;
  status: 'SUCCEEDED' | 'SKIPPED_LOCKED' | 'FAILED';
  processedCount: number;
  durationMs: number;
  details: string;
  error?: string;
  startedAt: number;
  finishedAt: number;
}

export interface AnalyticsDailySnapshot {
  dateKey: string; // YYYY-MM-DD
  totalUsers: number;
  verifiedUsers: number;
  suspendedUsers: number;
  activeMatches: number;
  messagesCount: number;
  circlesCount: number;
  aiRequests: number;
  aiTotalTokens: number;
  aiEstimatedCostUsd: number;
  moderationPending: number;
  pendingAppeals: number;
  failedJobs: number;
  failedNotifications: number;
  completedProfiles?: number;
  avgCompletionPercent?: number;
  countryBreakdown?: Record<string, number>;
  updatedAt: number;
}

export type AnalyticsDateRange = '7d' | '30d' | '90d';

export interface AnalyticsSummaryReport {
  period: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  dateRange?: AnalyticsDateRange;
  countryFilter?: string;
  generatedAt: number;
  latest: AnalyticsDailySnapshot;
  snapshots: AnalyticsDailySnapshot[];
  countryBreakdown?: { country: string; users: number; verified: number }[];
  aiMetrics: ReturnType<() => {
    requestsTotal: number;
    cacheHits: number;
    cacheMisses: number;
    cacheHitRatePercent: number;
    fallbackCount: number;
    totalTokens: number;
    estimatedMonthlyCostUsd: number;
    monthlyBudgetUsd: number;
    budgetUtilizationPercent: number;
    geminiConfigured: boolean;
    recentLogsCount: number;
  }>;
}

export interface BackupManifestReport {
  generatedAt: number;
  migrationVersion: string;
  projectId: string;
  databaseId: string;
  collectionsCount: number;
  collections: { path: string; entity: string; backupPriority: 'CRITICAL' | 'HIGH' | 'OPERATIONAL' }[];
  safeguards: {
    pitrRecommended: boolean;
    scheduledExportDocPath: string;
    rulesTestSuite: string;
    excludesSecrets: true;
  };
}

export interface AiConfigSettings {
  model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  dailyUserQuota: number;
  monthlyBudgetUsd: number;
  cacheTtlMs: number;
  assistantEnabled: boolean;
  profileAssistEnabled: boolean;
  advisoryModerationEnabled: boolean;
  updatedAt: number;
  updatedBy?: string;
}

export interface AiUsageLog {
  id: string;
  userId: string;
  feature: 'PENDO_AI_CHAT' | 'PROFILE_ASSIST' | 'MODERATION_ADVISORY';
  model: string;
  cached: boolean;
  fallbackUsed: boolean;
  promptTokens: number;
  candidateTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  createdAt: number;
}

export interface HealthSubsystemCheck {
  id: string;
  name: string;
  status: 'HEALTHY' | 'DEGRADED' | 'UNCONFIGURED' | 'ERROR';
  latencyMs?: number;
  detail: string;
}

export interface SystemHealthReport {
  overallStatus: 'HEALTHY' | 'DEGRADED' | 'ERROR';
  checkedAt: number;
  environment: string;
  uptimeSeconds: number;
  aiMetrics: {
    requestsTotal: number;
    cacheHits: number;
    cacheMisses: number;
    cacheHitRatePercent: number;
    fallbackCount: number;
    totalTokens: number;
    estimatedMonthlyCostUsd: number;
    monthlyBudgetUsd: number;
    budgetUtilizationPercent: number;
  };
  subsystems: HealthSubsystemCheck[];
}

// ============================================================================
// STAGE 6: COMPLETE SOCIAL NETWORK ECOSYSTEM TYPES
// ============================================================================

export type PostVisibility = 'PUBLIC' | 'CONNECTIONS' | 'COMMUNITY';
export type SocialFeedCategory = 'FOR_YOU' | 'FOLLOWING' | 'COMMUNITIES' | 'RECENT';

export interface PostMediaItem {
  url: string;
  thumbnailUrl?: string;
  storagePath?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  authorVerified?: boolean;
  authorLocation?: string;
  authorCountry?: string;
  content: string;
  media?: PostMediaItem[];
  visibility: PostVisibility;
  circleId?: string;
  circleName?: string;
  hashtags: string[];
  mentionedUserIds?: string[];
  taggedUserIds?: string[];
  sharedPostId?: string;
  sharedPostAuthorName?: string;
  sharedPostExcerpt?: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  isEdited?: boolean;
  removed?: boolean;
  removedReason?: string;
  createdAt: number;
  updatedAt: number;
  discoveryReason?: string;
}

export interface SocialComment {
  id: string;
  postId: string;
  parentCommentId?: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  authorVerified?: boolean;
  content: string;
  mentionedUserIds?: string[];
  likesCount: number;
  removed?: boolean;
  createdAt: number;
  updatedAt?: number;
}

export interface SocialBookmark {
  postId: string;
  userId: string;
  createdAt: number;
}

export type StoryVisibility = 'PUBLIC' | 'CONNECTIONS' | 'FOLLOWERS';

export interface PendoStory {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  authorVerified?: boolean;
  mediaType: 'PHOTO' | 'VIDEO';
  mediaUrl: string;
  thumbnailUrl?: string;
  storagePath?: string;
  textOverlay?: string;
  caption?: string;
  visibility: StoryVisibility;
  viewersCount: number;
  likesCount: number;
  removed?: boolean;
  expiresAt: number;
  createdAt: number;
}

export interface StoryViewer {
  viewerId: string;
  viewerName: string;
  viewerPhoto?: string;
  reaction?: string;
  viewedAt: number;
}

export type AlbumVisibility = 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';

export interface PhotoAlbum {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description?: string;
  visibility: AlbumVisibility;
  coverUrl?: string;
  photosCount: number;
  removed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AlbumPhoto {
  id: string;
  albumId: string;
  ownerId: string;
  url: string;
  thumbnailUrl: string;
  storagePath?: string;
  caption?: string;
  orderIndex: number;
  sizeBytes?: number;
  removed?: boolean;
  createdAt: number;
}

export interface FollowRelation {
  id: string; // `${followerId}_${followingId}`
  followerId: string;
  followingId: string;
  followerName: string;
  followerPhoto?: string;
  followingName: string;
  followingPhoto?: string;
  createdAt: number;
}

export interface ConnectionRequestRecord {
  id: string; // deterministic sorted pair ID
  participants: string[];
  requesterId: string;
  recipientId: string;
  requesterName: string;
  requesterPhoto?: string;
  recipientName: string;
  recipientPhoto?: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: number;
  updatedAt: number;
}

export interface MuteRecord {
  id: string; // `${userId}_${targetId}`
  userId: string;
  mutedUserId: string;
  mutedUserName?: string;
  createdAt: number;
}

export type EventVisibility = 'PUBLIC' | 'CONNECTIONS' | 'COMMUNITY';

export interface SocialEvent {
  id: string;
  hostId: string;
  hostName: string;
  hostPhoto?: string;
  hostVerified?: boolean;
  title: string;
  description: string;
  coverUrl?: string;
  coverStoragePath?: string;
  city: string;
  country: string;
  venueLabel?: string;
  startsAt: number;
  endsAt?: number;
  visibility: EventVisibility;
  circleId?: string;
  circleName?: string;
  category?: string;
  attendeeCount: number;
  interestedCount: number;
  maxCapacity?: number;
  cancelled?: boolean;
  removed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface EventRsvpRecord {
  eventId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  status: 'GOING' | 'INTERESTED' | 'CANCELLED';
  updatedAt: number;
}

export interface EventInviteRecord {
  eventId: string;
  inviterId: string;
  inviterName: string;
  inviteeId: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  createdAt: number;
}

export interface CircleAnnouncement {
  id: string;
  circleId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  pinned?: boolean;
  createdAt: number;
}

export interface CircleJoinRequest {
  id: string;
  circleId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  note?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
}

export interface CirclePhoto {
  id: string;
  circleId: string;
  authorId: string;
  authorName: string;
  url: string;
  thumbnailUrl?: string;
  storagePath?: string;
  caption?: string;
  removed?: boolean;
  createdAt: number;
}

export interface HashtagRecord {
  tag: string; // lowercase normalized without '#'
  displayTag: string; // '#tag'
  postsCount: number;
  followersCount?: number;
  lastUsedAt: number;
}

export type SocialReportTargetType =
  | 'POST'
  | 'COMMENT'
  | 'STORY'
  | 'EVENT'
  | 'COMMUNITY'
  | 'MEDIA'
  | 'USER';

export interface SocialReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: SocialReportTargetType;
  targetId: string;
  parentId?: string; // e.g., postId for comments or albumId for photos
  targetOwnerId?: string;
  targetExcerpt?: string;
  reason: ReportReason;
  details: string;
  status: 'OPEN' | 'RESOLVED_REMOVED' | 'DISMISSED';
  reviewedBy?: string;
  reviewedAt?: number;
  createdAt: number;
}

export interface GlobalSearchResults {
  profiles: MatchProfile[];
  communities: CircleCommunity[];
  posts: SocialPost[];
  events: SocialEvent[];
  hashtags: HashtagRecord[];
}