export interface UserProfile {
  uid?: string;
  name: string;
  age: number;
  birthYear?: number;
  ageAttested18Plus?: boolean;
  location: string;
  neighborhood?: string;
  zodiacSign?: string;
  bio: string;
  interests: string[];
  languages: string[];
  gender: string;
  lookingFor: string;
  photoUrl: string;
  voiceUrl?: string; // Audio intro
  boostExpiresAt?: number; // Timestamp for when profile boost expires
  isVerified?: boolean; // Profile verification status
  trustScore?: number; // Explainable 0-100 trust score
  subscriptionTier?: 'FREE';
  vibeCircle?: string;
  recommendedVibeCircle?: string;
  vibeQuizCompleted?: boolean;
  ageVerified?: boolean;
  dataSaverEnabled?: boolean;
  isDiscoverable?: boolean;
  locationPrivacyMode?: 'CITY_ONLY' | 'PRECISE';
  notificationsEnabled?: boolean;
  accountStatus?: 'ACTIVE' | 'DEACTIVATED';
  blockedUserIds?: string[];
  suspended?: boolean;
  giftsSent?: number;
  giftsReceived?: number;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
}

export interface MatchProfile {
  id: string;
  name: string;
  age: number;
  location: string;
  neighborhood?: string;
  zodiacSign?: string;
  bio: string;
  interests: string[];
  languages: string[];
  gender?: string;
  lookingFor?: string;
  photoUrl: string;
  voiceUrl?: string; // Audio intro
  distance: number; // in km
  isVerified?: boolean; // Profile verification status
  trustScore?: number; // 0-100 trust score
  subscriptionTier?: 'FREE';
  vibeCircle?: string;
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
  photoUrl: string;
  membersCount: number;
}

export interface HangoutSpot {
  id: string;
  name: string;
  type: 'PUB' | 'MALL' | 'CHURCH' | 'NATURE' | 'EVENT';
  location: string;
  photoUrl: string;
  activeCount: number; // How many people are there now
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
  senderName?: string; // Added for groups
  text: string;
  imageUrl?: string;
  audioUrl?: string; // Voice note
  timestamp: Date;
  isSystem?: boolean;
  isDemoReply?: boolean;
  status?: 'sent' | 'delivered' | 'read'; // Read receipt
  translation?: string; // To store AI explanation of the message
  reactions?: { [emoji: string]: number }; // Map of emoji to count
  userReaction?: string; // The emoji reaction of the current user
}

export interface ChatSession {
  matchId: string; // Used as groupId for groups
  isGroup?: boolean;
  isVenue?: boolean; // New flag for location-based groups
  isSampleChat?: boolean;
  matchName: string; // or Group Name
  matchPhoto: string; // or Group Photo
  lastMessage: string;
  unreadCount: number;
  messages: ChatMessage[];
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

export interface AppNotification {
  id: string;
  userId: string;
  type: 'MATCH' | 'ZAWADI' | 'MEETUP' | 'CIRCLE';
  title: string;
  body: string;
  read: boolean;
  targetView?: AppView;
  targetId?: string;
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
  PROFILE_SETUP = 'PROFILE_SETUP',
  DISCOVERY = 'DISCOVERY',
  VIBES = 'VIBES',
  HANGOUTS = 'HANGOUTS',
  CHAT_LIST = 'CHAT_LIST',
  CHAT_ROOM = 'CHAT_ROOM',
  GROUP_CREATION = 'GROUP_CREATION',
  VOICE_COACH = 'VOICE_COACH',
  MEET = 'MEET',
  ADMIN = 'ADMIN',
}