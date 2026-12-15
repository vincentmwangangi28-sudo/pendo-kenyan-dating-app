import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import {
  UserProfile,
  MatchProfile,
  AppView,
  ChatSession,
  ChatMessage,
  GroupProfile,
  HangoutSpot,
  AppNotification,
  ReportReason,
  SupportTicket,
  MatchRecord,
  CircleCommunity,
  CircleMembership,
  BoostTransaction,
  ZawadiTransaction,
  RecommendationWeights,
  PendoStory,
  SocialPost,
  SocialEvent,
  FollowRelation,
  ConnectionRequestRecord,
} from './types';
import { GoogleAuthButton } from './components/GoogleAuthButton';
import { AuthNotification } from './components/AuthNotification';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AdSenseBanner } from './components/AdSenseBanner';
import { calculateProfileCompletion, calculateTrustScore } from './src/lib/trustScore';
import { isVincentAdminUser } from './src/lib/adminAuth';
import { SEO_ROUTES, SeoRouteConfig, findSeoRouteByPathOrHash, getFaqsForRoute, buildFaqPageSchema, getRouteEditorialData, KENYAN_VIBE_CIRCLES } from './src/lib/seoRoutes';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useRealtimeNotifications } from './hooks/useRealtimeNotifications';
import { useToast } from './components/ui/ToastProvider';
import { SafeAvatar } from './components/ui/SafeAvatar';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { LanguageSelector, useLanguage } from './src/contexts/LanguageContext';
import { inferCountryFromCity } from './src/lib/globalLocations';
import type { LegalTab } from './components/LegalSupportModal';
import type { AuthModalMode } from './components/AuthModal';
import { Heart, MessageCircle, User as UserIcon, Flame, MapPin, Mic, Loader2, Video, Phone, Shield, CheckCircle2, ShieldCheck, Sparkles, Globe, Check, WifiOff, Share2, Bell, Users, Gauge, Zap, Lock, Settings, LifeBuoy, LayoutDashboard, LogIn, Ban, Bot, Newspaper, Calendar, Search, Plus, Camera, Image as ImageIcon, X, Network } from 'lucide-react';

// Code-split heavy interactive modules for fast mobile FCP & 90+ Lighthouse Performance
const Dashboard = lazy(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard })));
const AuthModal = lazy(() => import('./components/AuthModal').then(m => ({ default: m.AuthModal })));
const ProfileSetup = lazy(() => import('./components/ProfileSetup').then(m => ({ default: m.ProfileSetup })));
const Discovery = lazy(() => import('./components/Discovery').then(m => ({ default: m.Discovery })));
const ChatList = lazy(() => import('./components/ChatInterface').then(m => ({ default: m.ChatList })));
const ChatRoom = lazy(() => import('./components/ChatInterface').then(m => ({ default: m.ChatRoom })));
const GroupCreation = lazy(() => import('./components/GroupCreation').then(m => ({ default: m.GroupCreation })));
const HangoutSpots = lazy(() => import('./components/HangoutSpots').then(m => ({ default: m.HangoutSpots })));
const VoiceCoach = lazy(() => import('./components/VoiceCoach').then(m => ({ default: m.VoiceCoach })));
const MeetHub = lazy(() => import('./components/MeetHub').then(m => ({ default: m.MeetHub })));
const AuntieShosh = lazy(() => import('./components/AuntieShosh').then(m => ({ default: m.AuntieShosh })));
const SafetyVerificationModal = lazy(() => import('./components/SafetyVerificationModal').then(m => ({ default: m.SafetyVerificationModal })));
const VoiceCallModal = lazy(() => import('./components/VoiceCallModal').then(m => ({ default: m.VoiceCallModal })));
const AlikaRafikiModal = lazy(() => import('./components/AlikaRafikiModal').then(m => ({ default: m.AlikaRafikiModal })));
const VibeCirclesHub = lazy(() => import('./components/VibeCirclesHub').then(m => ({ default: m.VibeCirclesHub })));
const NotificationCenterModal = lazy(() => import('./components/NotificationCenterModal').then(m => ({ default: m.NotificationCenterModal })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const SettingsModal = lazy(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })));
const LegalSupportModal = lazy(() => import('./components/LegalSupportModal').then(m => ({ default: m.LegalSupportModal })));
const ReportBlockModal = lazy(() => import('./components/ReportBlockModal').then(m => ({ default: m.ReportBlockModal })));
const PendoAiAssistant = lazy(() => import('./components/PendoAiAssistant').then(m => ({ default: m.PendoAiAssistant })));
const SocialFeed = lazy(() => import('./components/SocialFeed').then(m => ({ default: m.SocialFeed })));
const EventsHub = lazy(() => import('./components/EventsHub').then(m => ({ default: m.EventsHub })));
const SearchAndTrendingView = lazy(() => import('./components/SearchAndTrendingView').then(m => ({ default: m.SearchAndTrendingView })));
const PublicProfileView = lazy(() => import('./components/PublicProfileView').then(m => ({ default: m.PublicProfileView })));
const ConnectionsModal = lazy(() => import('./components/ConnectionsModal').then(m => ({ default: m.ConnectionsModal })));
import type { User } from 'firebase/auth';
import { getOrCreateGuestUser, AppAuthUser } from './services/guestSession';
import { loadFirebase, hasSyncFirebaseHint, hasIndexedDbFirebaseSession } from './services/firebaseLoader';
import { safeStorage } from './services/storage';
import { googleAuthLogger } from './services/googleAuthLogger';

const loadDataService = () => import('./services/pendoDataService');
const loadSocialService = () => import('./services/socialService');

// --- UTILS ---
// Haversine formula to calculate distance in km
function getDistanceFromLatLonInKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in km
  return Math.round(d);
}

function deg2rad(deg: number) {
  return deg * (Math.PI / 180);
}

const PUBLIC_EVENTS_GROUP_ID = 'public_events_group_ke';

// --- MOCK DATA ---
const MOCK_MATCHES: MatchProfile[] = ([
  {
    id: '1',
    name: 'Wanjiku',
    age: 24,
    gender: 'Female',
    country: 'Kenya',
    location: 'Nairobi',
    neighborhood: 'Kilimani',
    connectionIntent: 'Serious Relationship',
    prompts: [{ question: 'My ideal Sunday afternoon looks like...', answer: 'A Karura hike followed by pour-over coffee and unhurried conversation.' }],
    zodiacSign: 'Leo',
    bio: 'Love hiking in Karura Forest and exploring new coffee spots in Westlands. Looking for someone adventurous and intentional!',
    interests: ['Hiking', 'Coffee', 'Traveling'],
    languages: ['English', 'Swahili', 'Kikuyu'],
    photoUrl: 'https://picsum.photos/seed/wanjiku/400/600',
    distance: 5,
    isVerified: true,
    trustScore: 96,
    subscriptionTier: 'FREE',
    vibeCircle: 'Serious & Marriage',
    badges: ['Verified', 'Top Pick'],
    coordinates: { latitude: -1.2921, longitude: 36.8219 } // Nairobi
  },
  {
    id: '2',
    name: 'Achieng',
    age: 26,
    gender: 'Female',
    location: 'Kisumu',
    neighborhood: 'Milimani',
    zodiacSign: 'Taurus',
    bio: 'Techie by day, foodie by night. Let’s grab some fresh tilapia at Dunga Hill Camp by the lakeside.',
    interests: ['Tech', 'Cooking', 'Afrobeats'],
    languages: ['English', 'Luo', 'Swahili'],
    photoUrl: 'https://picsum.photos/seed/achieng/400/600',
    distance: 12,
    isVerified: true,
    trustScore: 91,
    badges: ['Verified'],
    coordinates: { latitude: -0.0917, longitude: 34.7680 } // Kisumu
  },
  {
    id: '3',
    name: 'Zainab',
    age: 23,
    gender: 'Female',
    location: 'Mombasa',
    neighborhood: 'Nyali',
    zodiacSign: 'Scorpio',
    bio: 'Ocean lover & Swahili coastal vibes. I appreciate good conversation, mahamri, and sunset walks along Nyali Beach.',
    interests: ['Safari', 'Art', 'Cooking'],
    languages: ['Swahili', 'English'],
    photoUrl: 'https://picsum.photos/seed/zainab/400/600',
    distance: 440,
    isVerified: true,
    trustScore: 94,
    subscriptionTier: 'FREE',
    badges: ['Verified'],
    coordinates: { latitude: -4.0435, longitude: 39.6682 } // Mombasa
  },
  {
    id: '4',
    name: 'Nimo',
    age: 25,
    gender: 'Female',
    location: 'Nairobi',
    neighborhood: 'Westlands',
    zodiacSign: 'Libra',
    bio: 'Fashion designer in Westlands. Always creating. Looking for my muse and someone who knows good nyama choma.',
    interests: ['Art', 'Nyama Choma', 'Afrobeats'],
    languages: ['English', 'Sheng', 'Swahili'],
    photoUrl: 'https://picsum.photos/seed/nimo/400/600',
    distance: 8,
    isVerified: false,
    trustScore: 78,
    coordinates: { latitude: -1.2667, longitude: 36.8042 } // Nairobi
  },
  {
    id: '5',
    name: 'Kamau',
    age: 28,
    gender: 'Male',
    location: 'Nakuru',
    neighborhood: 'Milimani Nakuru',
    zodiacSign: 'Aries',
    bio: 'Agri-fintech founder based in Nakuru. Weekend drives to Menengai Crater and Lake Naivasha.',
    interests: ['Tech', 'Safari', 'Coffee'],
    languages: ['English', 'Swahili', 'Kikuyu'],
    photoUrl: 'https://picsum.photos/seed/kamau_ke/400/600',
    distance: 155,
    isVerified: true,
    trustScore: 93,
    badges: ['Verified', 'Top Pick'],
    coordinates: { latitude: -0.3031, longitude: 36.0800 } // Nakuru
  },
  {
    id: '6',
    name: 'Chebet',
    age: 24,
    gender: 'Female',
    location: 'Eldoret',
    neighborhood: 'Elgon View',
    zodiacSign: 'Sagittarius',
    bio: 'Morning runner in the Home of Champions, architect by profession. Love acoustic nights and genuine connections.',
    interests: ['Hiking', 'Coffee', 'Traveling'],
    languages: ['English', 'Swahili', 'Kalenjin'],
    photoUrl: 'https://picsum.photos/seed/chebet_ke/400/600',
    distance: 310,
    isVerified: true,
    trustScore: 95,
    badges: ['Verified'],
    coordinates: { latitude: 0.5143, longitude: 35.2698 } // Eldoret
  },
  {
    id: '7',
    name: 'Muthoni',
    age: 25,
    gender: 'Female',
    location: 'Thika',
    neighborhood: 'Section 9 Thika',
    zodiacSign: 'Virgo',
    bio: 'Medical researcher & weekend waterfall explorer around Fourteen Falls. Looking for an honest, family-oriented gentleman.',
    interests: ['Hiking', 'Cooking', 'Coffee'],
    languages: ['English', 'Swahili', 'Kikuyu'],
    photoUrl: 'https://picsum.photos/seed/muthoni_ke/400/600',
    distance: 42,
    isVerified: true,
    trustScore: 94,
    badges: ['Verified', 'Top Pick'],
    coordinates: { latitude: -1.0332, longitude: 37.0693 } // Thika
  },
  {
    id: '8',
    name: 'Halima',
    age: 26,
    gender: 'Female',
    location: 'Diani',
    neighborhood: 'Diani Beach Rd',
    zodiacSign: 'Pisces',
    bio: 'Boutique resort host in Diani. Love kitesurfing, coral reef diving, and candlelit dinners at Ali Barbour’s Cave.',
    interests: ['Traveling', 'Safari', 'Cooking'],
    languages: ['Swahili', 'English'],
    photoUrl: 'https://picsum.photos/seed/halima_diani/400/600',
    distance: 470,
    isVerified: true,
    trustScore: 95,
    subscriptionTier: 'FREE',
    badges: ['Verified'],
    coordinates: { latitude: -4.2798, longitude: 39.5947 } // Diani
  },
  {
    id: '9',
    name: 'Kiprop',
    age: 29,
    gender: 'Male',
    country: 'United Kingdom',
    location: 'Diaspora',
    neighborhood: 'London / Nairobi',
    connectionIntent: 'Marriage',
    prompts: [{ question: 'A city, meal, or tradition that always feels like home...', answer: 'Sunday nyama choma with family after flying into JKIA.' }],
    zodiacSign: 'Capricorn',
    bio: 'Kenyan software architect splitting time between London and Westlands. Ready to build something real with a fellow Kenyan soul.',
    interests: ['Tech', 'Traveling', 'Nyama Choma'],
    languages: ['English', 'Swahili', 'Kalenjin'],
    photoUrl: 'https://picsum.photos/seed/kiprop_uk/400/600',
    distance: 15,
    isVerified: true,
    trustScore: 97,
    subscriptionTier: 'FREE',
    vibeCircle: 'Serious & Marriage',
    badges: ['Verified', 'Top Pick'],
    coordinates: { latitude: -1.2667, longitude: 36.8042 }
  },
  {
    id: '10',
    name: 'Wangari',
    age: 41,
    gender: 'Female',
    location: 'Nairobi',
    neighborhood: 'Kilimani',
    zodiacSign: 'Libra',
    bio: 'Interior designer & boutique owner in Kilimani. Love Sunday brunch at Artcaffé, spa weekends in Naivasha, and energetic, loyal company.',
    interests: ['Brunch', 'Soft Life', 'Road Trips'],
    languages: ['English', 'Swahili', 'Kikuyu'],
    photoUrl: 'https://picsum.photos/seed/wangari_kilimani/400/600',
    distance: 4,
    isVerified: true,
    trustScore: 95,
    subscriptionTier: 'FREE',
    vibeCircle: 'Kilimani Mums',
    badges: ['Verified', 'Top Pick'],
    coordinates: { latitude: -1.2896, longitude: 36.7872 }
  },
  {
    id: '11',
    name: 'Shiro',
    age: 38,
    gender: 'Female',
    location: 'Nairobi',
    neighborhood: 'Kileleshwa',
    zodiacSign: 'Leo',
    bio: 'Logistics director driving my pearl-white Harrier across Kenya. Looking for a fun, respectful young king who loves spontaneous road trips & fine dining.',
    interests: ['Fine Dining', 'Road Trips', 'Soft Life'],
    languages: ['English', 'Swahili', 'Sheng'],
    photoUrl: 'https://picsum.photos/seed/shiro_harrier/400/600',
    distance: 6,
    isVerified: true,
    trustScore: 94,
    subscriptionTier: 'FREE',
    vibeCircle: 'Mama wa Harrier',
    badges: ['Verified'],
    coordinates: { latitude: -1.2812, longitude: 36.7779 }
  },
  {
    id: '12',
    name: 'Brayo',
    age: 23,
    gender: 'Male',
    location: 'Nairobi',
    neighborhood: 'Westlands',
    zodiacSign: 'Aries',
    bio: 'Certified fitness coach & Afro-house DJ in Westlands. High energy, great listener, and always ready to pamper my queen with brunch & good vibes.',
    interests: ['Gym & Fitness', 'Afrobeats', 'Road Trips'],
    languages: ['English', 'Sheng', 'Swahili'],
    photoUrl: 'https://picsum.photos/seed/brayo_westlands/400/600',
    distance: 7,
    isVerified: true,
    trustScore: 91,
    subscriptionTier: 'FREE',
    vibeCircle: 'Ben 10',
    badges: ['Verified', 'Top Pick'],
    coordinates: { latitude: -1.2647, longitude: 36.8019 }
  },
  {
    id: '13',
    name: 'Hon. Omondi',
    age: 46,
    gender: 'Male',
    location: 'Nairobi',
    neighborhood: 'Runda',
    zodiacSign: 'Capricorn',
    bio: 'Senior infrastructure consultant in Runda & Karen. Appreciate elegance, jazz nights, Diani flights, and spoiling someone special with free Virtual Zawadi.',
    interests: ['Jazz & Wine', 'Fine Dining', 'Soft Life'],
    languages: ['English', 'Luo', 'Swahili'],
    photoUrl: 'https://picsum.photos/seed/omondi_runda/400/600',
    distance: 11,
    isVerified: true,
    trustScore: 96,
    subscriptionTier: 'FREE',
    vibeCircle: 'Wababa',
    badges: ['Verified'],
    coordinates: { latitude: -1.2175, longitude: 36.8170 }
  },
  {
    id: '14',
    name: 'Tasha',
    age: 27,
    gender: 'Female',
    location: 'Nairobi',
    neighborhood: 'Lavington',
    zodiacSign: 'Taurus',
    bio: 'Luxury travel curator & aesthetic content creator. Passport ready—let’s do rooftop sundowners in Westlands or a weekend escape to Diani.',
    interests: ['Soft Life', 'Traveling', 'Brunch'],
    languages: ['English', 'Swahili'],
    photoUrl: 'https://picsum.photos/seed/tasha_lavington/400/600',
    distance: 5,
    isVerified: true,
    trustScore: 93,
    subscriptionTier: 'FREE',
    vibeCircle: 'Soft Life',
    badges: ['Verified'],
    coordinates: { latitude: -1.2794, longitude: 36.7712 }
  },
  {
    id: '15',
    name: 'Kevoh',
    age: 26,
    gender: 'Male',
    location: 'Nairobi',
    neighborhood: 'Ngong Road',
    zodiacSign: 'Gemini',
    bio: 'Blankets & Wine regular, events MC & nyama choma connoisseur. If you love sherehe, matatu culture, and weekend road trips, swipe right!',
    interests: ['Afrobeats', 'Nyama Choma', 'Road Trips'],
    languages: ['English', 'Sheng', 'Swahili'],
    photoUrl: 'https://picsum.photos/seed/kevoh_sherehe/400/600',
    distance: 6,
    isVerified: true,
    trustScore: 89,
    vibeCircle: 'Sherehe Crew',
    badges: ['Verified'],
    coordinates: { latitude: -1.2990, longitude: 36.7830 }
  },
  {
    id: '16',
    name: 'Zuri',
    age: 25,
    gender: 'Non-binary',
    location: 'Nairobi',
    neighborhood: 'Lavington',
    zodiacSign: 'Aquarius',
    bio: 'Sound artist & specialty coffee curator in Nairobi. Always down for indie film nights, gallery hops, and honest conversations.',
    interests: ['Art', 'Coffee', 'Afrobeats'],
    languages: ['English', 'Swahili', 'Sheng'],
    photoUrl: 'https://picsum.photos/seed/zuri_nairobi/400/600',
    distance: 5,
    isVerified: true,
    trustScore: 92,
    subscriptionTier: 'FREE',
    vibeCircle: 'Soft Life',
    badges: ['Verified'],
    coordinates: { latitude: -1.2752, longitude: 36.7689 }
  }
] as MatchProfile[]).map((m) => ({ ...m, isSampleProfile: true }));

const MOCK_GROUPS: ChatSession[] = ([
  {
    matchId: PUBLIC_EVENTS_GROUP_ID,
    isGroup: true,
    matchName: 'Nairobi Pulse 🇰🇪',
    matchPhoto: 'https://images.unsplash.com/photo-1489440543286-a69330151c0b?q=80&w=1000&auto=format&fit=crop',
    lastMessage: 'Updating latest events...',
    unreadCount: 5,
    messages: [
      { 
        id: 'sys_welcome', 
        senderId: 'system', 
        text: 'Welcome to Nairobi Pulse! 🇰🇪\nThis group posts real-time events happening around you. Stay tuned!', 
        timestamp: new Date(Date.now() - 36000000) 
      }
    ]
  },
  {
    matchId: 'g1',
    isGroup: true,
    matchName: 'Nairobi Hikers',
    matchPhoto: 'https://picsum.photos/seed/hikers/400/300',
    lastMessage: 'Anyone going to Ngong Hills this weekend?',
    unreadCount: 2,
    messages: [
      { id: '1', senderId: 'u2', senderName: 'Kevin', text: 'Hey guys!', timestamp: new Date(Date.now() - 3600000) },
      { id: '2', senderId: 'u3', senderName: 'Sarah', text: 'Anyone going to Ngong Hills this weekend?', timestamp: new Date(Date.now() - 1800000) }
    ]
  },
  {
    matchId: 'g2',
    isGroup: true,
    matchName: 'Afrobeats & Vibes',
    matchPhoto: 'https://picsum.photos/seed/afro/400/300',
    lastMessage: 'That new Burna Boy track is fire 🔥',
    unreadCount: 0,
    messages: [
      { id: '1', senderId: 'u5', senderName: 'DJ Mo', text: 'That new Burna Boy track is fire 🔥', timestamp: new Date(Date.now() - 86400000) }
    ]
  },
  {
    matchId: 'g_kilimani_mums',
    isGroup: true,
    matchName: 'Kilimani Mums & Brunch Club 🥂',
    matchPhoto: 'https://picsum.photos/seed/kilimanibrunch/400/300',
    lastMessage: 'Sunday mimosa brunch at Yaya Courtyard at 11am!',
    unreadCount: 3,
    messages: [
      { id: 'km1', senderId: 'u10', senderName: 'Wangari', text: 'Ladies & gentlemen, Sunday mimosa brunch at Yaya Courtyard at 11am!', timestamp: new Date(Date.now() - 5400000) }
    ]
  },
  {
    matchId: 'g_mama_harrier',
    isGroup: true,
    matchName: 'Mama wa Harrier Queens 🚘',
    matchPhoto: 'https://picsum.photos/seed/harrierclub/400/300',
    lastMessage: 'Naivasha Enashipai road trip convoy leaves Waiyaki Way Saturday 9am.',
    unreadCount: 2,
    messages: [
      { id: 'mh1', senderId: 'u11', senderName: 'Shiro', text: 'Naivasha Enashipai road trip convoy leaves Waiyaki Way Saturday 9am.', timestamp: new Date(Date.now() - 7200000) }
    ]
  },
  {
    matchId: 'g_ben10',
    isGroup: true,
    matchName: 'Ben 10 & Young Kings Lounge 💪',
    matchPhoto: 'https://picsum.photos/seed/youngkings/400/300',
    lastMessage: 'Drop your best Westlands brunch spots & gym routines!',
    unreadCount: 4,
    messages: [
      { id: 'b1', senderId: 'u12', senderName: 'Brayo', text: 'Drop your best Westlands brunch spots & gym routines!', timestamp: new Date(Date.now() - 4800000) }
    ]
  },
  {
    matchId: 'g_wababa',
    isGroup: true,
    matchName: 'Wababa & Soft Life Circle 👑',
    matchPhoto: 'https://picsum.photos/seed/softlifevip/400/300',
    lastMessage: 'Friday jazz night at Tribe Hotel — who is in Karen/Runda?',
    unreadCount: 1,
    messages: [
      { id: 'w1', senderId: 'u13', senderName: 'Hon. Omondi', text: 'Friday jazz night at Tribe Hotel — who is in Karen/Runda?', timestamp: new Date(Date.now() - 9600000) }
    ]
  }
] as ChatSession[]).map((g) => ({ ...g, isSampleChat: true }));

const MOCK_VENUES: HangoutSpot[] = [
  // --- NAIROBI ---
  {
    id: 'v1',
    name: 'The Alchemist',
    type: 'PUB',
    location: 'Westlands, Nairobi',
    photoUrl: 'https://picsum.photos/seed/alchemist/400/300',
    activeCount: 245,
    trending: true,
    coordinates: { latitude: -1.2667, longitude: 36.8042 }
  },
  {
    id: 'v2',
    name: 'Quiver Lounge',
    type: 'PUB',
    location: 'Thika Road, Nairobi',
    photoUrl: 'https://picsum.photos/seed/quiver/400/300',
    activeCount: 312,
    trending: true,
    coordinates: { latitude: -1.2333, longitude: 36.8667 }
  },
  {
    id: 'v3',
    name: 'Garden City Mall',
    type: 'MALL',
    location: 'Thika Road, Nairobi',
    photoUrl: 'https://picsum.photos/seed/garden/400/300',
    activeCount: 850,
    trending: false,
    coordinates: { latitude: -1.2361, longitude: 36.8789 }
  },
  {
    id: 'v4',
    name: 'CITAM Valley Road',
    type: 'CHURCH',
    location: 'Valley Road, Nairobi',
    photoUrl: 'https://picsum.photos/seed/citam/400/300',
    activeCount: 120,
    trending: false,
    coordinates: { latitude: -1.2921, longitude: 36.8150 }
  },
  {
    id: 'v5',
    name: 'Karura Forest',
    type: 'NATURE',
    location: 'Limuru Road, Nairobi',
    photoUrl: 'https://picsum.photos/seed/karura/400/300',
    activeCount: 56,
    trending: false,
    coordinates: { latitude: -1.2389, longitude: 36.8244 }
  },
  {
    id: 'v6',
    name: 'Two Rivers Mall',
    type: 'MALL',
    location: 'Ruaka, Nairobi',
    photoUrl: 'https://picsum.photos/seed/tworivers/400/300',
    activeCount: 1200,
    trending: true,
    coordinates: { latitude: -1.2069, longitude: 36.7900 }
  },
  {
    id: 'v7',
    name: 'Mavuno Church',
    type: 'CHURCH',
    location: 'Mlolongo, Nairobi',
    photoUrl: 'https://picsum.photos/seed/mavuno/400/300',
    activeCount: 45,
    trending: false,
    coordinates: { latitude: -1.3967, longitude: 36.9378 }
  },
  {
    id: 'v8',
    name: 'K1 Klubhouse',
    type: 'PUB',
    location: 'Parklands, Nairobi',
    photoUrl: 'https://picsum.photos/seed/k1/400/300',
    activeCount: 180,
    trending: false,
    coordinates: { latitude: -1.2721, longitude: 36.8143 }
  },
  {
    id: 'v_nbo_9',
    name: 'Sarit Centre',
    type: 'MALL',
    location: 'Westlands, Nairobi',
    photoUrl: 'https://picsum.photos/seed/sarit/400/300',
    activeCount: 620,
    trending: true,
    coordinates: { latitude: -1.2644, longitude: 36.8028 }
  },
  {
    id: 'v_nbo_10',
    name: 'Nairobi National Park Tour',
    type: 'NATURE',
    location: 'Langata Road, Nairobi',
    photoUrl: 'https://picsum.photos/seed/nnp/400/300',
    activeCount: 115,
    trending: true,
    coordinates: { latitude: -1.3721, longitude: 36.8329 }
  },
  {
    id: 'v_nbo_11',
    name: 'Brew Bistro Rooftop Lounge',
    type: 'PUB',
    location: 'Ngong Road, Nairobi',
    photoUrl: 'https://picsum.photos/seed/brewbistro/400/300',
    activeCount: 205,
    trending: false,
    coordinates: { latitude: -1.3005, longitude: 36.7812 }
  },

  // --- MOMBASA ---
  {
    id: 'v_msa_1',
    name: 'Char-Choma Beach Restaurant',
    type: 'PUB',
    location: 'Nyali Beach, Mombasa',
    photoUrl: 'https://picsum.photos/seed/charchoma/400/300',
    activeCount: 198,
    trending: true,
    coordinates: { latitude: -4.0298, longitude: 39.7145 }
  },
  {
    id: 'v_msa_2',
    name: 'Nyali Centre',
    type: 'MALL',
    location: 'Links Road, Mombasa',
    photoUrl: 'https://picsum.photos/seed/nyalicentre/400/300',
    activeCount: 650,
    trending: false,
    coordinates: { latitude: -4.0180, longitude: 39.7118 }
  },
  {
    id: 'v_msa_3',
    name: 'Fort Jesus Historical Grounds',
    type: 'NATURE',
    location: 'Old Town, Mombasa',
    photoUrl: 'https://picsum.photos/seed/fortjesus/400/300',
    activeCount: 88,
    trending: false,
    coordinates: { latitude: -4.0628, longitude: 39.6783 }
  },
  {
    id: 'v_msa_4',
    name: 'Mombasa Memorial Cathedral',
    type: 'CHURCH',
    location: 'Nkrumah Road, Mombasa',
    photoUrl: 'https://picsum.photos/seed/memorialcath/400/300',
    activeCount: 54,
    trending: false,
    coordinates: { latitude: -4.0610, longitude: 39.6745 }
  },
  {
    id: 'v_msa_5',
    name: 'Tapas Cielo Club',
    type: 'PUB',
    location: 'Nyali, Mombasa',
    photoUrl: 'https://picsum.photos/seed/tapascielo/400/300',
    activeCount: 154,
    trending: true,
    coordinates: { latitude: -4.0210, longitude: 39.7122 }
  },
  {
    id: 'v_msa_6',
    name: 'City Mall Nyali',
    type: 'MALL',
    location: 'Malindi Road, Mombasa',
    photoUrl: 'https://picsum.photos/seed/citymall/400/300',
    activeCount: 420,
    trending: false,
    coordinates: { latitude: -4.0195, longitude: 39.7135 }
  },
  {
    id: 'v_msa_7',
    name: 'Haller Park Sanctuary',
    type: 'NATURE',
    location: 'Malindi Road, Mombasa',
    photoUrl: 'https://picsum.photos/seed/haller/400/300',
    activeCount: 95,
    trending: true,
    coordinates: { latitude: -4.0185, longitude: 39.7155 }
  },
  {
    id: 'v_msa_8',
    name: 'Moonshine Beach Bar',
    type: 'PUB',
    location: 'Nyali Reef Hotel, Mombasa',
    photoUrl: 'https://picsum.photos/seed/moonshine/400/300',
    activeCount: 175,
    trending: true,
    coordinates: { latitude: -4.0255, longitude: 39.7198 }
  },

  // --- KISUMU ---
  {
    id: 'v_kis_1',
    name: 'Dunga Hill Camp',
    type: 'NATURE',
    location: 'Lakeside Road, Kisumu',
    photoUrl: 'https://picsum.photos/seed/dungahill/400/300',
    activeCount: 220,
    trending: true,
    coordinates: { latitude: -0.1384, longitude: 34.7394 }
  },
  {
    id: 'v_kis_2',
    name: 'West End Shopping Mall',
    type: 'MALL',
    location: 'Got Alila, Kisumu',
    photoUrl: 'https://picsum.photos/seed/westend/400/300',
    activeCount: 420,
    trending: false,
    coordinates: { latitude: -0.1035, longitude: 34.7578 }
  },
  {
    id: 'v_kis_3',
    name: 'Kisumu Impala Sanctuary',
    type: 'NATURE',
    location: 'Seme Road, Kisumu',
    photoUrl: 'https://picsum.photos/seed/impala/400/300',
    activeCount: 75,
    trending: false,
    coordinates: { latitude: -0.1215, longitude: 34.7490 }
  },
  {
    id: 'v_kis_4',
    name: 'Kibuye Catholic Cathedral',
    type: 'CHURCH',
    location: 'Jomo Kenyatta Highway, Kisumu',
    photoUrl: 'https://picsum.photos/seed/kibuyecath/400/300',
    activeCount: 110,
    trending: false,
    coordinates: { latitude: -0.0905, longitude: 34.7675 }
  },
  {
    id: 'v_kis_5',
    name: 'Kiboko Bay Resort Lounge',
    type: 'PUB',
    location: 'Dunga Road, Kisumu',
    photoUrl: 'https://picsum.photos/seed/kibokobay/400/300',
    activeCount: 135,
    trending: false,
    coordinates: { latitude: -0.1288, longitude: 34.7431 }
  },
  {
    id: 'v_kis_6',
    name: 'Mega Plaza Mall',
    type: 'MALL',
    location: 'Oginga Odinga Street, Kisumu',
    photoUrl: 'https://picsum.photos/seed/megaplaza/400/300',
    activeCount: 380,
    trending: false,
    coordinates: { latitude: -0.1012, longitude: 34.7511 }
  },
  {
    id: 'v_kis_7',
    name: 'Hippo Point Lookout',
    type: 'NATURE',
    location: 'Hippo Point Road, Kisumu',
    photoUrl: 'https://picsum.photos/seed/hippopoint/400/300',
    activeCount: 112,
    trending: true,
    coordinates: { latitude: -0.1245, longitude: 34.7405 }
  },
  {
    id: 'v_kis_8',
    name: 'Club Signature',
    type: 'PUB',
    location: 'Kisumu CBD, Kisumu',
    photoUrl: 'https://picsum.photos/seed/signature/400/300',
    activeCount: 190,
    trending: true,
    coordinates: { latitude: -0.1005, longitude: 34.7562 }
  },

  // --- NAKURU ---
  {
    id: 'v_nak_1',
    name: 'Lake Nakuru National Park',
    type: 'NATURE',
    location: 'Lake Road, Nakuru',
    photoUrl: 'https://picsum.photos/seed/lakenakuru/400/300',
    activeCount: 185,
    trending: true,
    coordinates: { latitude: -0.3601, longitude: 36.0822 }
  },
  {
    id: 'v_nak_2',
    name: 'Westside Mall Nakuru',
    type: 'MALL',
    location: 'Kenyatta Avenue, Nakuru',
    photoUrl: 'https://picsum.photos/seed/westsidenak/400/300',
    activeCount: 510,
    trending: false,
    coordinates: { latitude: -0.2855, longitude: 36.0620 }
  },
  {
    id: 'v_nak_3',
    name: 'Christ The King Cathedral',
    type: 'CHURCH',
    location: 'Cathedral Way, Nakuru',
    photoUrl: 'https://picsum.photos/seed/nakurucathedral/400/300',
    activeCount: 125,
    trending: false,
    coordinates: { latitude: -0.2882, longitude: 36.0718 }
  },
  {
    id: 'v_nak_4',
    name: 'Tausi Grill & Lounge',
    type: 'PUB',
    location: 'Court Road, Nakuru',
    photoUrl: 'https://picsum.photos/seed/tausigrill/400/300',
    activeCount: 145,
    trending: true,
    coordinates: { latitude: -0.2911, longitude: 36.0705 }
  },
  {
    id: 'v_nak_5',
    name: 'Menengai Crater Lookout',
    type: 'NATURE',
    location: 'Crater Road, Nakuru',
    photoUrl: 'https://picsum.photos/seed/menengai/400/300',
    activeCount: 94,
    trending: true,
    coordinates: { latitude: -0.2033, longitude: 36.0792 }
  },
  {
    id: 'v_nak_6',
    name: 'Golden Palace Mall',
    type: 'MALL',
    location: 'Nakuru CBD, Nakuru',
    photoUrl: 'https://picsum.photos/seed/goldenpalace/400/300',
    activeCount: 290,
    trending: false,
    coordinates: { latitude: -0.2885, longitude: 36.0681 }
  },
  {
    id: 'v_nak_7',
    name: 'Chilis Bar and Grill',
    type: 'PUB',
    location: 'Kenyatta Avenue, Nakuru',
    photoUrl: 'https://picsum.photos/seed/nakuruchilis/400/300',
    activeCount: 160,
    trending: true,
    coordinates: { latitude: -0.2872, longitude: 36.0655 }
  },

  // --- ELDORET ---
  {
    id: 'v_eld_1',
    name: 'Poa Place Resort',
    type: 'NATURE',
    location: 'Kaptagat Road, Eldoret',
    photoUrl: 'https://picsum.photos/seed/poaplace/400/300',
    activeCount: 310,
    trending: true,
    coordinates: { latitude: 0.5188, longitude: 35.2922 }
  },
  {
    id: 'v_eld_2',
    name: 'Rupais Mall',
    type: 'MALL',
    location: 'Malaba Road, Eldoret',
    photoUrl: 'https://picsum.photos/seed/rupasmall/400/300',
    activeCount: 780,
    trending: true,
    coordinates: { latitude: 0.5218, longitude: 35.2862 }
  },
  {
    id: 'v_eld_3',
    name: 'Sacred Heart Cathedral Eldoret',
    type: 'CHURCH',
    location: 'Cathedral Road, Eldoret',
    photoUrl: 'https://picsum.photos/seed/eldoretcath/400/300',
    activeCount: 142,
    trending: false,
    coordinates: { latitude: 0.5105, longitude: 35.2750 }
  },
  {
    id: 'v_eld_4',
    name: 'The Blackwood Club Lounge',
    type: 'PUB',
    location: 'Nandi Road, Eldoret',
    photoUrl: 'https://picsum.photos/seed/blackwood/400/300',
    activeCount: 220,
    trending: true,
    coordinates: { latitude: 0.5135, longitude: 35.2738 }
  },
  {
    id: 'v_eld_5',
    name: 'Eldoret Club Grounds',
    type: 'NATURE',
    location: 'Off Elgeyo Road, Eldoret',
    photoUrl: 'https://picsum.photos/seed/eldoretclub/400/300',
    activeCount: 125,
    trending: false,
    coordinates: { latitude: 0.5181, longitude: 35.2985 }
  },
  {
    id: 'v_eld_6',
    name: 'Zion Mall',
    type: 'MALL',
    location: 'Ronald Ngala Street, Eldoret',
    photoUrl: 'https://picsum.photos/seed/zion/400/300',
    activeCount: 450,
    trending: false,
    coordinates: { latitude: 0.5192, longitude: 35.2718 }
  },
  {
    id: 'v_eld_7',
    name: 'Tamasha Lounge Eldoret',
    type: 'PUB',
    location: 'Kapsoya, Eldoret',
    photoUrl: 'https://picsum.photos/seed/tamashaeld/400/300',
    activeCount: 285,
    trending: true,
    coordinates: { latitude: 0.5265, longitude: 35.2915 }
  },
  // --- KAMPALA, UGANDA ---
  {
    id: 'v_kam_1',
    name: 'Mythos Lounge & Restaurant',
    type: 'PUB',
    location: 'Kololo, Kampala',
    photoUrl: 'https://picsum.photos/seed/mythos/400/300',
    activeCount: 195,
    trending: true,
    coordinates: { latitude: 0.3344, longitude: 32.5936 }
  },
  {
    id: 'v_kam_2',
    name: 'Acacia Mall',
    type: 'MALL',
    location: 'Kisementi, Kampala',
    photoUrl: 'https://picsum.photos/seed/acacia/400/300',
    activeCount: 540,
    trending: true,
    coordinates: { latitude: 0.3370, longitude: 32.5891 }
  },
  {
    id: 'v_kam_3',
    name: 'Rubaga Cathedral',
    type: 'CHURCH',
    location: 'Rubaga Hill, Kampala',
    photoUrl: 'https://picsum.photos/seed/rubagacath/400/300',
    activeCount: 160,
    trending: false,
    coordinates: { latitude: 0.3013, longitude: 32.5522 }
  },
  {
    id: 'v_kam_4',
    name: 'Kabaka\'s Palace & Lake',
    type: 'NATURE',
    location: 'Mengo, Kampala',
    photoUrl: 'https://picsum.photos/seed/kabakalake/400/300',
    activeCount: 72,
    trending: false,
    coordinates: { latitude: 0.3005, longitude: 32.5694 }
  },

  // --- DAR ES SALAAM, TANZANIA ---
  {
    id: 'v_dar_1',
    name: 'High Spirit Lounge',
    type: 'PUB',
    location: 'Posta, Dar es Salaam',
    photoUrl: 'https://picsum.photos/seed/highspirit/400/300',
    activeCount: 220,
    trending: true,
    coordinates: { latitude: -6.8164, longitude: 39.2908 }
  },
  {
    id: 'v_dar_2',
    name: 'Mlimani City Mall',
    type: 'MALL',
    location: 'Mwenge, Dar es Salaam',
    photoUrl: 'https://picsum.photos/seed/mlimani/400/300',
    activeCount: 780,
    trending: true,
    coordinates: { latitude: -6.7725, longitude: 39.2226 }
  },
  {
    id: 'v_dar_3',
    name: 'St. Joseph\'s Cathedral',
    type: 'CHURCH',
    location: 'Sokoine Drive, Dar es Salaam',
    photoUrl: 'https://picsum.photos/seed/stjoseph/400/300',
    activeCount: 140,
    trending: false,
    coordinates: { latitude: -6.8173, longitude: 39.2891 }
  },
  {
    id: 'v_dar_4',
    name: 'Coco Beach Seaside',
    type: 'NATURE',
    location: 'Oysterbay, Dar es Salaam',
    photoUrl: 'https://picsum.photos/seed/cocobeach/400/300',
    activeCount: 450,
    trending: true,
    coordinates: { latitude: -6.7681, longitude: 39.2934 }
  },

  // --- KIGALI, RWANDA ---
  {
    id: 'v_kig_1',
    name: 'Cadillac Club VIP',
    type: 'PUB',
    location: 'Kimihurura, Kigali',
    photoUrl: 'https://picsum.photos/seed/cadillacking/400/300',
    activeCount: 165,
    trending: true,
    coordinates: { latitude: -1.9542, longitude: 30.0825 }
  },
  {
    id: 'v_kig_2',
    name: 'Kigali Heights Mall',
    type: 'MALL',
    location: 'Kacyiru, Kigali',
    photoUrl: 'https://picsum.photos/seed/kigaliheights/400/300',
    activeCount: 410,
    trending: true,
    coordinates: { latitude: -1.9535, longitude: 30.0908 }
  },
  {
    id: 'v_kig_3',
    name: 'Regina Pacis Catholic Church',
    type: 'CHURCH',
    location: 'Remera, Kigali',
    photoUrl: 'https://picsum.photos/seed/reginapacis/400/300',
    activeCount: 95,
    trending: false,
    coordinates: { latitude: -1.9587, longitude: 30.1162 }
  },
  {
    id: 'v_kig_4',
    name: 'Nyandungu Eco-Tourism Park',
    type: 'NATURE',
    location: 'Remera-Ndera, Kigali',
    photoUrl: 'https://picsum.photos/seed/nyandungu/400/300',
    activeCount: 110,
    trending: false,
    coordinates: { latitude: -1.9680, longitude: 30.1554 }
  }
];

const INITIAL_PROFILE: UserProfile = {
  name: '',
  age: 18,
  zodiacSign: '',
  country: 'Kenya',
  location: 'Nairobi',
  bio: 'Just looking for meaningful connections.',
  interests: [],
  languages: [],
  gender: '',
  lookingFor: '',
  preferredLanguage: 'en',
  reminderFrequency: 'INSTANT',
  photoUrl: 'https://picsum.photos/seed/user/400/400',
  isVerified: false,
  trustScore: 45,
  subscriptionTier: 'FREE'
};

const KENYAN_CITY_DIRECTORY: Record<string, {
  tagline: string;
  activeCount: string;
  neighborhoods: string[];
  safeVenues: { name: string; area: string; vibe: string }[];
}> = {
  Nairobi: {
    tagline: 'From Westlands rooftops to Kilimani coffee dates & Karen nature trails',
    activeCount: '6,840+ Verified Singles',
    neighborhoods: ['Westlands', 'Kilimani', 'Lavington', 'Karen', 'Kileleshwa', 'Runda'],
    safeVenues: [
      { name: 'The Alchemist', area: 'Westlands', vibe: 'Live DJs & Afro-Fusion Patio' },
      { name: 'Artcaffé Grand', area: 'Kilimani', vibe: 'Specialty Coffee & Cocktails' },
      { name: 'Karura Forest Canopy', area: 'Gigiri', vibe: 'Scenic Morning Walk & Picnic' }
    ]
  },
  Mombasa: {
    tagline: 'Coastal sunsets, Swahili culture & Nyali beachside sundowners',
    activeCount: '2,410+ Verified Singles',
    neighborhoods: ['Nyali', 'Bamburi', 'Kizingo', 'Tudor', 'Shanzu', 'Diani'],
    safeVenues: [
      { name: 'Char-Choma Beach Lounge', area: 'Nyali', vibe: 'Oceanfront Breeze & Grill' },
      { name: 'Tamarind Dhow Dock', area: 'Nyali Creek', vibe: 'Romantic Sunset Seafood' },
      { name: 'Jahazi Coffee House', area: 'Old Town', vibe: 'Authentic Kahawa Tungu & Mahamri' }
    ]
  },
  Kisumu: {
    tagline: 'Lake Victoria breezes, Dunga Beach fish dates & Milimani lounges',
    activeCount: '1,590+ Verified Singles',
    neighborhoods: ['Milimani', 'Mega City', 'Riat Hills', 'Nyalenda', 'Mamboleo'],
    safeVenues: [
      { name: 'Dunga Hill Camp', area: 'Lakefront', vibe: 'Sunset Tilapia & Acoustic Sets' },
      { name: 'Acacia Premier Terrace', area: 'Milimani', vibe: 'Rooftop Cocktails & Lake View' },
      { name: 'Hippo Point Boardwalk', area: 'Dunga', vibe: 'Golden Hour Lakeside Stroll' }
    ]
  },
  Nakuru: {
    tagline: 'Rift Valley warmth, Lake Nakuru viewpoints & Milimani chill spots',
    activeCount: '1,280+ Verified Singles',
    neighborhoods: ['Milimani', 'Section 58', 'Naka', 'Kiamunyi', 'Lanet'],
    safeVenues: [
      { name: 'Merica Rooftop Lounge', area: 'CBD', vibe: 'Evening Drinks & City Lights' },
      { name: 'Java House Westside', area: 'Westside Mall', vibe: 'Cozy First-Date Coffee' },
      { name: 'Hyrax Hill Viewpoint', area: 'Section 58', vibe: 'Historic Trail & Scenic Views' }
    ]
  },
  Eldoret: {
    tagline: 'Home of Champions, Elgon View cafes & vibrant Highland nights',
    activeCount: '1,120+ Verified Singles',
    neighborhoods: ['Elgon View', 'Pioneer', 'Kapsoya', 'Annex', 'Langas'],
    safeVenues: [
      { name: 'Boma Inn Botanical Garden', area: 'Elgon View', vibe: 'Quiet Garden Tea & Dinner' },
      { name: 'Rupas Mall Courtyard', area: 'Uganda Rd', vibe: 'Casual Dining & Cinema Date' },
      { name: 'Poa Place Resort', area: 'Kaptagat Rd', vibe: 'Nature Walk & Nyama Choma' }
    ]
  },
  Thika: {
    tagline: 'Thika Superhighway energy, Chania waterfalls & Kiambu Road lounges',
    activeCount: '980+ Verified Singles',
    neighborhoods: ['Section 9', 'Landless', 'Ruiru', 'Juja', 'Thika Greens', 'Kiambu Rd'],
    safeVenues: [
      { name: 'Blue Post Hotel Gardens', area: 'Chania Falls', vibe: 'Waterfall View Lunch & Coffee' },
      { name: 'Ananas Mall Terrace', area: 'Makongeni', vibe: 'Casual Coffee & Shopping Date' },
      { name: 'Paleo Hotel & Spa', area: 'Thika CBD', vibe: 'Rooftop Sundowner & Mocktails' }
    ]
  },
  Diani: {
    tagline: 'White sand beaches, coral reef adventures & South Coast romance',
    activeCount: '840+ Verified Singles',
    neighborhoods: ['Diani Beach Rd', 'Galu Kinondo', 'Ukunda', 'Tiwi', 'Chale'],
    safeVenues: [
      { name: 'Ali Barbour’s Cave Restaurant', area: 'Diani Beach', vibe: 'Starlit Coral Cave Dining' },
      { name: 'Nomad Beach Bar', area: 'Diani', vibe: 'Oceanfront Pizza & Cocktails' },
      { name: 'Leonardo’s Ristorante', area: 'Ukunda', vibe: 'Italian Gelato & Espresso Date' }
    ]
  },
  Naivasha: {
    tagline: 'Lakeside getaways, Hell’s Gate biking & Great Rift weekend vibes',
    activeCount: '760+ Verified Singles',
    neighborhoods: ['Moi South Lake Rd', 'Milimani Naivasha', 'Kayole', 'Karagita'],
    safeVenues: [
      { name: 'Enashipai Resort Lounge', area: 'Moi South Lake', vibe: 'Lakeside High Tea & Spa' },
      { name: 'Ranch House Bistro', area: 'Naivasha', vibe: 'Farm-to-Table Garden Brunch' },
      { name: 'Buffalo Mall Cafe', area: 'Naivasha Highway', vibe: 'Casual First-Date Coffee' }
    ]
  },
  Nanyuki: {
    tagline: 'Mount Kenya views, Equator charm & Laikipia safari escapes',
    activeCount: '690+ Verified Singles',
    neighborhoods: ['Cedar Mall Area', 'Burguret', 'Timau', 'Muthaiga Nanyuki'],
    safeVenues: [
      { name: 'Trout Tree Restaurant', area: 'Burguret', vibe: 'Fig Tree Dining by the River' },
      { name: 'Down Town Cafe Cedar Mall', area: 'Nanyuki CBD', vibe: 'Specialty Coffee & Pastries' },
      { name: 'Barney’s Bar & Restaurant', area: 'Nanyuki Airstrip', vibe: 'Scenic Mt Kenya Views' }
    ]
  },
  Nyeri: {
    tagline: 'Aberdare highland breeze, rich coffee heritage & intentional courtship',
    activeCount: '720+ Verified Singles',
    neighborhoods: ['Ring Road', 'King’ong’o', 'Skuta', 'Karatina', 'Othaya'],
    safeVenues: [
      { name: 'White Rhino Hotel Terrace', area: 'Nyeri CBD', vibe: 'Historic Lounge & High Tea' },
      { name: 'fk Resort & Spa', area: 'Chaka', vibe: 'Garden Nyama Choma & Mocktails' },
      { name: 'Bantu Africa Resort', area: 'Mt Kenya Foot', vibe: 'Weekend Nature Walk & Lunch' }
    ]
  },
  Machakos: {
    tagline: 'Masaku hills, Syokimau expressway living & scenic weekend drives',
    activeCount: '890+ Verified Singles',
    neighborhoods: ['Syokimau', 'Kitengela', 'Athi River', 'Milimani Machakos'],
    safeVenues: [
      { name: 'Gelian Hotel Rooftop', area: 'Machakos CBD', vibe: 'Panoramic Hill Views & Dinner' },
      { name: 'Machakos People’s Park', area: 'Masaku', vibe: 'Boat Ride & Sunset Stroll' },
      { name: 'Signature Mall Java', area: 'Mombasa Rd / Syokimau', vibe: 'Easy First-Date Coffee' }
    ]
  },
  Diaspora: {
    tagline: 'Connecting Kenyans in UK, USA, UAE, Canada & Australia with home',
    activeCount: '3,450+ Diaspora Singles',
    neighborhoods: ['London', 'Dallas', 'Dubai', 'Toronto', 'Atlanta', 'Perth'],
    safeVenues: [
      { name: 'Pendo Google Meet Video Lounge', area: 'Virtual Date', vibe: 'Verified Face-to-Face Video Date' },
      { name: 'Artcaffé Westlands', area: 'Nairobi Homecoming', vibe: 'Holiday Visit First Date' },
      { name: 'Tribe Hotel GinJ', area: 'Gigiri Village Market', vibe: 'Upscale Homecoming Dinner' }
    ]
  }
};

const App: React.FC = () => {
  const { t, language, setLanguage } = useLanguage();
  const [view, setView] = useState<AppView>(AppView.LANDING);
  const [userProfile, setUserProfile] = useState<UserProfile>(INITIAL_PROFILE);
  const [matches, setMatches] = useState<MatchProfile[]>(MOCK_MATCHES);
  const [chats, setChats] = useState<ChatSession[]>(MOCK_GROUPS); // Init with mock groups
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [typingStatus, setTypingStatus] = useState<Record<string, string[]>>({});
  
  const [authUser, setAuthUser] = useState<User | AppAuthUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(() => hasSyncFirebaseHint());
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);

  const [isOffline, setIsOffline] = useState(false);
  const [isAuntieShoshOpen, setIsAuntieShoshOpen] = useState(false);
  const [isPendoAiOpen, setIsPendoAiOpen] = useState(false);
  const weightsSaveTimerRef = useRef<number | null>(null);

  const isNetworkOnline = useOnlineStatus();
  const activeUserId = authUser?.uid || userProfile.uid || 'guest_user';
  const isRealFirestoreUser = Boolean(authUser && !authUser.isAnonymous && !isOffline);
  const {
    notifications,
    unreadCount,
    wsConnected,
    pushPermission,
    lastMeetupUpdate,
    requestPushPermission,
    triggerNotification,
    markAsRead,
  } = useRealtimeNotifications(activeUserId, view !== AppView.LANDING, isRealFirestoreUser);

  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [discoveryVibeOverride, setDiscoveryVibeOverride] = useState<string | null>(null);

  // Pendo Ngao Trust/Safety Modal
  const [safetyModal, setSafetyModal] = useState<{
    isOpen: boolean;
    tab: 'TRUST' | 'CHECKIN';
    matchName?: string;
    defaultVenue?: string;
  }>({ isOpen: false, tab: 'TRUST' });

  // 1-on-1 Voice Call State
  const [voiceCall, setVoiceCall] = useState<{
    isOpen: boolean;
    isIncoming: boolean;
    match: MatchProfile | null;
  }>({ isOpen: false, isIncoming: false, match: null });

  // Kenyan City Directory & Vibe Circle state on Landing
  const [selectedLandingCity, setSelectedLandingCity] = useState<string>('Nairobi');
  const [selectedLandingVibe, setSelectedLandingVibe] = useState<string>('All Vibes');
  const [activeSeoRoute, setActiveSeoRoute] = useState<SeoRouteConfig | null>(null);

  // Alika Rafiki (Viral WhatsApp Referral Program) Modal State
  const [isAlikaModalOpen, setIsAlikaModalOpen] = useState<boolean>(false);
  const toast = useToast();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [legalModalState, setLegalModalState] = useState<{ open: boolean; tab: LegalTab }>({ open: false, tab: 'PRIVACY' });
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('SIGN_IN');
  const [resetOobCode, setResetOobCode] = useState('');

  // Stage 2 Real Firestore Discovery, Matching, Circles, Chat & Ledger States
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [mutualMatches, setMutualMatches] = useState<MatchRecord[]>([]);
  const [discoveryCursor, setDiscoveryCursor] = useState<any | null>(null);
  const [hasMoreProfiles, setHasMoreProfiles] = useState(false);
  const [isLoadingProfiles, setIsLoadingProfiles] = useState(false);
  const [circles, setCircles] = useState<CircleCommunity[]>([]);
  const [joinedCircleIds, setJoinedCircleIds] = useState<string[]>([]);
  const [boostHistory, setBoostHistory] = useState<BoostTransaction[]>([]);
  const [zawadiHistory, setZawadiHistory] = useState<ZawadiTransaction[]>([]);
  const [activeRoomMessages, setActiveRoomMessages] = useState<ChatMessage[] | null>(null);
  const [oldestMessageDoc, setOldestMessageDoc] = useState<any | null>(null);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [activeSessionMembers, setActiveSessionMembers] = useState<CircleMembership[]>([]);

  // Stage 6 Complete Social Network Ecosystem States
  const [localFeedPosts, setLocalFeedPosts] = useState<SocialPost[]>([]);
  const [stories, setStories] = useState<PendoStory[]>([]);
  const [localEvents, setLocalEvents] = useState<SocialEvent[]>([]);
  const [followers, setFollowers] = useState<FollowRelation[]>([]);
  const [following, setFollowing] = useState<FollowRelation[]>([]);
  const [connections, setConnections] = useState<ConnectionRequestRecord[]>([]);
  const [mutedUserIds, setMutedUserIds] = useState<string[]>([]);
  const [followedHashtags, setFollowedHashtags] = useState<string[]>([]);
  const [selectedPublicProfileUid, setSelectedPublicProfileUid] = useState<string | null>(null);
  const [activeFeedHashtag, setActiveFeedHashtag] = useState<string | null>(null);
  const [isConnectionsModalOpen, setIsConnectionsModalOpen] = useState(false);
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [profileSetupTab, setProfileSetupTab] = useState<'DETAILS' | 'ALBUMS' | 'SOCIAL_PRIVACY'>('DETAILS');

  const applySeoRouteMetadata = (route: SeoRouteConfig | null, fallbackCity?: string) => {
    const title = route
      ? route.title
      : fallbackCity && fallbackCity !== 'Nairobi'
      ? `${fallbackCity} Dating App | Verified Singles in ${fallbackCity} — Pendo`
      : "Pendo | Kenya's #1 Dating & Matchmaking App";
    const description = route
      ? route.description
      : "Meet verified Kenyan singles for real relationships 100% free. Enjoy voice lounges, Virtual Zawadi, and safe video dates on Pendo.";
    const keywords = route
      ? route.keywords
      : "Kenya dating app, Nairobi dating, Kenyan singles, free Kenya dating app, Pendo Kenya, Kenya video date, Live Date Safety Check-In, Voice Lounge Kenya";
    const canonicalUrl = route
      ? `https://www.pendo.website${route.path}`
      : 'https://www.pendo.website/';

    document.title = title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', description);
    const keywordsEl = document.querySelector('meta[name="keywords"]');
    if (keywordsEl) keywordsEl.setAttribute('content', keywords);
    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute('content', title);
    const ogDescEl = document.querySelector('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.setAttribute('content', description);
    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute('content', canonicalUrl);
    const twTitleEl = document.querySelector('meta[name="twitter:title"]');
    if (twTitleEl) twTitleEl.setAttribute('content', title);
    const twDescEl = document.querySelector('meta[name="twitter:description"]');
    if (twDescEl) twDescEl.setAttribute('content', description);
    const twUrlEl = document.querySelector('meta[name="twitter:url"]');
    if (twUrlEl) twUrlEl.setAttribute('content', canonicalUrl);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);
    const hreflangKeEl = document.querySelector('link[rel="alternate"][hreflang="en-KE"]');
    if (hreflangKeEl) hreflangKeEl.setAttribute('href', canonicalUrl);
    const hreflangDefEl = document.querySelector('link[rel="alternate"][hreflang="x-default"]');
    if (hreflangDefEl) hreflangDefEl.setAttribute('href', canonicalUrl);
    const faqSchemaEl = document.getElementById('pendo-faq-schema');
    if (faqSchemaEl) {
      faqSchemaEl.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        ...buildFaqPageSchema(getFaqsForRoute(route))
      });
    }
  };

  const handleNavigateSeoRoute = (route: SeoRouteConfig, e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    try {
      window.history.pushState({}, '', route.path);
    } catch {}
    setActiveSeoRoute(route);
    if (KENYAN_CITY_DIRECTORY[route.city]) {
      setSelectedLandingCity(route.city);
    }
    setSelectedLandingVibe(route.defaultVibe || 'All Vibes');
    if (route.openModal === 'ALIKA') {
      setIsAlikaModalOpen(true);
    } else if (route.openModal === 'AUNTIE_SHOSH') {
      setIsAuntieShoshOpen(true);
    } else if (route.openView === 'VIBES' && authUser) {
      setView(AppView.VIBES);
    }
    if (route?.path === '/sw') {
      setLanguage('sw');
    }
    applySeoRouteMetadata(route, route.city);
  };

  // Pathname & Hash Routing Listener (Admin Route Guard + SEO Canonical Routes & Cities)
  useEffect(() => {
    const syncLocation = () => {
      const pathname = (window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
      const hash = (window.location.hash || '').toLowerCase();
      const params = new URLSearchParams(window.location.search || '');
      const urlMode = params.get('mode');
      const oobCode = params.get('oobCode');
      if (urlMode === 'resetPassword' && oobCode) {
        setResetOobCode(oobCode);
        setAuthModalMode('RESET_CONFIRM');
        setAuthModalOpen(true);
      }

      if (pathname === '/admin') {
        const robotsMeta = document.querySelector('meta[name="robots"]');
        if (robotsMeta) robotsMeta.setAttribute('content', 'noindex, nofollow');
        document.title = 'Pendo Restricted Workspace';
        setView(AppView.ADMIN);
        return;
      }

      const robotsMeta = document.querySelector('meta[name="robots"]');
      if (robotsMeta) {
        robotsMeta.setAttribute('content', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
      }

      const matchedRoute = findSeoRouteByPathOrHash(pathname, hash);

      if (matchedRoute) {
        setActiveSeoRoute(matchedRoute);
        if (KENYAN_CITY_DIRECTORY[matchedRoute.city]) {
          setSelectedLandingCity(matchedRoute.city);
        }
        setSelectedLandingVibe(matchedRoute.defaultVibe || 'All Vibes');
        if (matchedRoute.openModal === 'ALIKA') {
          setIsAlikaModalOpen(true);
        } else if (matchedRoute.openModal === 'AUNTIE_SHOSH') {
          setIsAuntieShoshOpen(true);
        }
        if (matchedRoute.path === '/sw') {
          setLanguage('sw');
        }
        applySeoRouteMetadata(matchedRoute, matchedRoute.city);
        return;
      }

      if (hash.includes('alika') || hash.includes('invite')) {
        setIsAlikaModalOpen(true);
      }
      applySeoRouteMetadata(null);
    };

    syncLocation();
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    return () => {
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('popstate', syncLocation);
    };
  }, []);

  useEffect(() => {
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) return;
    if (view === AppView.LANDING) {
      robotsMeta.setAttribute('content', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
    } else {
      robotsMeta.setAttribute('content', 'noindex, nofollow');
    }
  }, [view]);

  // Protected route gate: prevent unauthenticated access to internal app routes
  useEffect(() => {
    if (isAuthLoading) return;
    if (!authUser && view !== AppView.LANDING && view !== AppView.ADMIN) {
      setView(AppView.LANDING);
      setAuthModalMode('SIGN_IN');
      setAuthModalOpen(true);
    }
  }, [isAuthLoading, authUser, view]);

  const handleReferralReward = async (_type: 'BOOST' | 'TRUST') => {
    const newExpiresAt = Date.now() + 24 * 60 * 60 * 1000;
    const updated = {
      ...userProfile,
      boostExpiresAt: newExpiresAt,
    };
    setUserProfile(updated);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updated));
    toast.success('24-hour free Profile Boost activated for sharing Pendo!');

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase, firestoreMod } = await loadFirebase();
        if (firebase.auth.currentUser) {
          await firestoreMod.setDoc(
            firestoreMod.doc(firebase.db, 'users', authUser.uid),
            {
              boostExpiresAt: newExpiresAt,
            },
            { merge: true }
          );
        }
      } catch (e) {
        console.warn('Referral reward Firestore sync fallback:', e);
      }
    }
  };

  // Deferred Firebase Connectivity Test (runs only after real user authentication)
  useEffect(() => {
    if (!authUser || authUser.isAnonymous) return;
    let mounted = true;
    const timer = setTimeout(async () => {
      try {
        const { firebase } = await loadFirebase();
        const online = await firebase.checkFirestoreConnectivity();
        if (mounted && !online) {
          setIsOffline(true);
        }
      } catch {}
    }, 2500);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [authUser]);

  // Lazy Auth Listener (avoids booting 450KB Firebase SDK on anonymous landing page)
  useEffect(() => {
    let mounted = true;
    let unsubscribeAuth: (() => void) | null = null;

    const loadSavedLocalProfile = () => {
      const savedProfile = safeStorage.getItem('pendo_user_profile');
      if (savedProfile) {
        try {
          const parsed = JSON.parse(savedProfile);
          if (mounted) {
            setUserProfile(parsed);
            if (parsed.preferredLanguage) setLanguage(parsed.preferredLanguage);
          }
        } catch {}
      }
    };

    const bootstrapAuth = async () => {
      const shouldLoadFirebase = await hasIndexedDbFirebaseSession();
      if (!shouldLoadFirebase) {
        loadSavedLocalProfile();
        if (mounted) setIsAuthLoading(false);
        return;
      }

      try {
        const { firebase, authMod, firestoreMod } = await loadFirebase();
        if (!mounted) return;
        unsubscribeAuth = authMod.onAuthStateChanged(firebase.auth, async (user) => {
          if (!mounted) return;
          if (user) {
            safeStorage.setItem('pendo_has_firebase_session', '1');
            setAuthUser(user);
            const onAdminPath = (window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') === '/admin';
            try {
              const profileDoc = await firestoreMod.getDoc(firestoreMod.doc(firebase.db, 'users', user.uid));
              if (!mounted) return;
              if (profileDoc.exists()) {
                const loadedProfile = profileDoc.data() as UserProfile;
                const computedTrust = calculateTrustScore(loadedProfile).total;
                setUserProfile({ ...loadedProfile, trustScore: loadedProfile.trustScore || computedTrust });
                if (loadedProfile.preferredLanguage) setLanguage(loadedProfile.preferredLanguage);
                setView(onAdminPath && isVincentAdminUser(user) ? AppView.ADMIN : AppView.DASHBOARD);
              } else {
                setUserProfile(prev => ({ ...prev, uid: user.uid, name: user.displayName || prev.name, photoUrl: user.photoURL || prev.photoUrl }));
                setView(onAdminPath && isVincentAdminUser(user) ? AppView.ADMIN : AppView.PROFILE_SETUP);
              }
            } catch (e: any) {
              const errCode = String(e?.code || '').toLowerCase();
              const errMsg = (e?.message || String(e)).toLowerCase();
              if (
                errCode === 'unavailable' ||
                errMsg.includes('offline') ||
                errMsg.includes('could not reach') ||
                errMsg.includes('unreachable') ||
                errMsg.includes('failed to get document') ||
                errMsg.includes('network') ||
                errMsg.includes('blocked')
              ) {
                setIsOffline(true);
                setUserProfile(prev => ({
                  ...prev,
                  uid: user.uid,
                  name: user.displayName || prev.name || 'Pendo User',
                  photoUrl: user.photoURL || prev.photoUrl,
                }));
                setView(onAdminPath && isVincentAdminUser(user) ? AppView.ADMIN : AppView.DASHBOARD);
              } else {
                firebase.handleFirestoreError(e, firebase.OperationType.GET, 'users');
              }
            }
          } else {
            safeStorage.removeItem('pendo_has_firebase_session');
            loadSavedLocalProfile();
          }
          if (mounted) setIsAuthLoading(false);
        });
      } catch {
        loadSavedLocalProfile();
        if (mounted) setIsAuthLoading(false);
      }
    };

    bootstrapAuth();
    return () => {
      mounted = false;
      if (unsubscribeAuth) unsubscribeAuth();
    };
  }, []);

  // Load paginated Firestore Discovery, Swipes, Matches, Circles, and Ledgers for real authenticated users
  const loadDiscoverableProfiles = async (reset = true) => {
    if (!authUser || authUser.isAnonymous || isOffline) return;
    setIsLoadingProfiles(true);
    try {
      const dataSvc = await loadDataService();
      const page = await dataSvc.fetchDiscoverableProfilesPage({
        currentUid: authUser.uid,
        currentCoordinates: userProfile.coordinates,
        blockedUserIds: userProfile.blockedUserIds,
        cursor: reset ? null : discoveryCursor,
        pageSize: 12,
      });
      setDiscoveryCursor(page.lastDoc);
      setHasMoreProfiles(page.hasMore);
      if (reset) {
        setMatches(page.profiles);
      } else {
        setMatches((prev) => {
          const existing = new Set(prev.map((m) => m.id));
          return [...prev, ...page.profiles.filter((p) => !existing.has(p.id))];
        });
      }
    } catch (e) {
      console.warn('Discovery load error:', e);
    } finally {
      setIsLoadingProfiles(false);
    }
  };

  useEffect(() => {
    if (!authUser || authUser.isAnonymous || isOffline) return;
    let mounted = true;
    let unsubChats: (() => void) | null = null;

    loadDataService()
      .then(async (dataSvc) => {
        if (!mounted) return;
        loadDiscoverableProfiles(true);

        const [swipesData, txHistory, circlesData] = await Promise.all([
          dataSvc.fetchUserSwipesAndMatches(authUser.uid),
          dataSvc.fetchUserTransactionHistory(authUser.uid),
          dataSvc.ensureOfficialCirclesLoaded(authUser.uid),
        ]);
        if (!mounted) return;
        setLikedIds(swipesData.likedIds);
        setMutualMatches(swipesData.matches);
        setZawadiHistory(txHistory.zawadiSent);
        setBoostHistory(txHistory.boosts);
        setCircles(circlesData.circles);
        setJoinedCircleIds(circlesData.joinedCircleIds);

        unsubChats = dataSvc.subscribeToUserChatSessions(authUser.uid, (sessions) => {
          if (!mounted) return;
          setChats(sessions);
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (unsubChats) unsubChats();
    };
  }, [authUser?.uid, authUser?.isAnonymous, isOffline]);

  const refreshSocialGraph = async () => {
    if (!authUser || authUser.isAnonymous || isOffline) return;
    try {
      const socialSvc = await loadSocialService();
      const [followLists, conns, mutes, tags] = await Promise.all([
        socialSvc.fetchFollowersAndFollowing(authUser.uid),
        socialSvc.fetchUserConnections(authUser.uid),
        socialSvc.fetchMutedUserIds(authUser.uid),
        socialSvc.fetchFollowedHashtags(authUser.uid),
      ]);
      setFollowers(followLists.followers);
      setFollowing(followLists.following);
      setConnections(conns);
      setMutedUserIds(mutes);
      setFollowedHashtags(tags);
    } catch {}
  };

  useEffect(() => {
    if (!authUser || authUser.isAnonymous || isOffline) return;
    let mounted = true;
    let unsubStories: (() => void) | null = null;

    loadSocialService()
      .then(async (socialSvc) => {
        if (!mounted) return;
        refreshSocialGraph();
        unsubStories = socialSvc.subscribeActiveStories({ currentUid: authUser.uid }, (items) => {
          if (mounted) setStories(items);
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (unsubStories) unsubStories();
    };
  }, [authUser?.uid, authUser?.isAnonymous, isOffline]);

  // Real-time Firestore messages & group members listener for active ChatRoom
  useEffect(() => {
    if (view !== AppView.CHAT_ROOM || !activeChatId) {
      setActiveRoomMessages(null);
      setOldestMessageDoc(null);
      setHasMoreMessages(false);
      setActiveSessionMembers([]);
      return;
    }

    if (!authUser || authUser.isAnonymous || isOffline) {
      setActiveRoomMessages(null);
      setActiveSessionMembers([]);
      return;
    }

    const activeChat = chats.find((c) => c.matchId === activeChatId);
    if (activeChat?.isSampleChat) {
      setActiveRoomMessages(null);
      return;
    }

    let mounted = true;
    let unsubMsgs: (() => void) | null = null;

    loadDataService()
      .then(async (dataSvc) => {
        if (!mounted) return;
        dataSvc.markChatSessionReadInFirestore(activeChatId, authUser.uid).catch(() => {});
        if (activeChat?.isGroup) {
          const members = await dataSvc.listCircleMembersFromFirestore(activeChatId).catch(() => []);
          if (mounted) setActiveSessionMembers(members);
        }
        unsubMsgs = dataSvc.subscribeToChatMessages(activeChatId, 25, (msgs, oldest, hasMore) => {
          if (!mounted) return;
          setActiveRoomMessages(msgs);
          setOldestMessageDoc(oldest);
          setHasMoreMessages(hasMore);
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (unsubMsgs) unsubMsgs();
    };
  }, [view, activeChatId, authUser?.uid, authUser?.isAnonymous, isOffline]);

  // Ref to prevent double fetching
  const hasFetchedEvents = useRef(false);

  // Auto-fetch real events for the public group ONLY after leaving Landing (keeps landing free of Gemini errors & network overhead)
  useEffect(() => {
    if (view === AppView.LANDING || hasFetchedEvents.current) return;

    const handleFetchedEvents = (events: any[]) => {
      const newMessages: ChatMessage[] = events.map((event, idx) => ({
        id: `event_bot_${Date.now()}_${idx}`,
        senderId: 'bot',
        senderName: 'Nairobi Bot 🤖',
        text: `📅 **${event.name}**\n\n📍 ${event.location}\n⏰ ${event.date || 'Check link for time'}\n\nℹ️ ${event.description}\n\n🔗 ${event.mapsUri || 'No link available'}`,
        timestamp: new Date()
      }));

      setChats(prev => prev.map(chat => {
        if (chat.matchId === PUBLIC_EVENTS_GROUP_ID) {
          return {
            ...chat,
            messages: [...chat.messages, ...newMessages],
            lastMessage: `Latest: ${events[0].name}`,
            unreadCount: newMessages.length
          };
        }
        return chat;
      }));
    };

    const fetchEvents = async () => {
      const lat = userProfile.coordinates?.latitude || -1.2921;
      const lng = userProfile.coordinates?.longitude || 36.8219;

      hasFetchedEvents.current = true;
      const CACHE_KEY = `cachedEvents_${lat}_${lng}`;
      const CACHE_EXPIRY = 60 * 60 * 1000;
      const cachedData = safeStorage.getItem(CACHE_KEY);

      if (cachedData) {
        try {
          const { events, timestamp } = JSON.parse(cachedData);
          if (Date.now() - timestamp < CACHE_EXPIRY && Array.isArray(events) && events.length > 0) {
            handleFetchedEvents(events);
            return;
          }
        } catch {}
      }

      try {
        const { findRealtimeEvents } = await import('./services/geminiService');
        const events = await findRealtimeEvents(lat, lng);
        if (events && events.length > 0) {
          safeStorage.setItem(CACHE_KEY, JSON.stringify({ events, timestamp: Date.now() }));
          handleFetchedEvents(events);
        }
      } catch {
        // Silent degradation when Gemini events API is unavailable in preview/offline sessions
      }
    };

    fetchEvents();
  }, [view, userProfile.coordinates]);

  // Recalculate distances if user coordinates are set
  useEffect(() => {
    if (userProfile.coordinates) {
      setMatches(prevMatches => 
        prevMatches.map(match => {
          if (match.coordinates && userProfile.coordinates) {
            const dist = getDistanceFromLatLonInKm(
              userProfile.coordinates.latitude,
              userProfile.coordinates.longitude,
              match.coordinates.latitude,
              match.coordinates.longitude
            );
            return { ...match, distance: dist };
          }
          return match;
        })
      );
    }
  }, [userProfile.coordinates]);

  // --- Handlers ---

  const handleStartApp = async (mode: 'google' | 'guest' = 'google', preferredCity?: string, preferredVibe?: string) => {
    setIsSigningInGoogle(true);
    googleAuthLogger.info('GOOGLE_AUTH', `User initiated login flow (${mode} mode)`);
    const resolvedVibe = preferredVibe && preferredVibe !== 'All Vibes' ? preferredVibe : undefined;
    try {
      if (mode === 'google') {
        const { firebase, firestoreMod } = await loadFirebase();
        const user = await firebase.signInWithGoogle();
        if (user) {
          if (!user.isAnonymous) {
            safeStorage.setItem('pendo_has_firebase_session', '1');
            setAuthUser(user);
            try {
              const profileDoc = await firestoreMod.getDoc(firestoreMod.doc(firebase.db, 'users', user.uid));
              if (profileDoc.exists()) {
                const loaded = profileDoc.data() as UserProfile;
                setUserProfile({
                  ...loaded,
                  uid: user.uid,
                  emailVerified: Boolean((user as any).emailVerified),
                  authProvider: 'google',
                  trustScore: loaded.trustScore || calculateTrustScore(loaded).total,
                });
                setView(AppView.DASHBOARD);
                return;
              }
            } catch {}
          } else {
            setAuthUser(user);
          }
          setUserProfile(prev => ({
            ...prev,
            uid: user.uid,
            location: preferredCity || prev.location || 'Nairobi',
            vibeCircle: resolvedVibe || prev.vibeCircle,
            name: user.displayName || prev.name,
            photoUrl: user.photoURL || prev.photoUrl,
            authProvider: user.isAnonymous ? 'guest' : 'google',
            emailVerified: Boolean((user as any).emailVerified),
          }));
        }
        setView(AppView.PROFILE_SETUP);
      } else {
        googleAuthLogger.info('GOOGLE_AUTH', 'Starting with direct Guest Mode');
        const guestUser = getOrCreateGuestUser();
        setAuthUser(guestUser);
        setMatches(MOCK_MATCHES);
        setChats(MOCK_GROUPS);
        setUserProfile(prev => ({
          ...prev,
          uid: guestUser.uid,
          location: preferredCity || prev.location || 'Nairobi',
          vibeCircle: resolvedVibe || prev.vibeCircle,
          name: guestUser.displayName || 'Kenyan Guest',
          photoUrl: guestUser.photoURL || prev.photoUrl,
          authProvider: 'guest',
        }));
        setView(activeSeoRoute?.openView === 'VIBES' ? AppView.VIBES : AppView.PROFILE_SETUP);
      }
    } catch (e: any) {
      googleAuthLogger.warn('GOOGLE_AUTH', "Sign in handled with guest state fallback:", { error: e?.message || e });
      const guestUser = getOrCreateGuestUser();
      setAuthUser(guestUser);
      setMatches(MOCK_MATCHES);
      setChats(MOCK_GROUPS);
      setUserProfile(prev => ({
        ...prev,
        uid: guestUser.uid,
        location: preferredCity || prev.location || 'Nairobi',
        vibeCircle: resolvedVibe || prev.vibeCircle,
        name: guestUser.displayName || 'Kenyan Guest',
        photoUrl: guestUser.photoURL || prev.photoUrl,
        authProvider: 'guest',
      }));
      setView(activeSeoRoute?.openView === 'VIBES' ? AppView.VIBES : AppView.PROFILE_SETUP);
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleAuthModalSuccess = async (params: {
    mode: 'SIGN_IN' | 'REGISTER';
    displayName?: string;
    age?: number;
    birthYear?: number;
    birthDate?: string;
    email?: string;
  }) => {
    const { firebase, firestoreMod } = await loadFirebase();
    const currentUser = firebase.auth.currentUser;
    if (!currentUser) return;
    safeStorage.setItem('pendo_has_firebase_session', '1');
    setAuthUser(currentUser);
    setAuthModalOpen(false);

    if (params.mode === 'REGISTER') {
      const starter: UserProfile = {
        ...INITIAL_PROFILE,
        uid: currentUser.uid,
        name: params.displayName || currentUser.displayName || 'Pendo Member',
        age: params.age || 18,
        birthYear: params.birthYear,
        ageAttested18Plus: true,
        ageVerified: true,
        emailVerified: currentUser.emailVerified,
        authProvider: 'password',
        location: selectedLandingCity || 'Nairobi',
        photoUrl: currentUser.photoURL || INITIAL_PROFILE.photoUrl,
        isDiscoverable: true,
        locationPrivacyMode: 'CITY_ONLY',
        notificationsEnabled: true,
        accountStatus: 'ACTIVE',
        isVerified: false,
        verificationStatus: 'UNVERIFIED',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      starter.trustScore = calculateTrustScore(starter).total;
      starter.profileCompletionPercent = calculateProfileCompletion(starter).percent;
      await firestoreMod.setDoc(
        firestoreMod.doc(firebase.db, 'users', currentUser.uid),
        {
          uid: starter.uid,
          name: starter.name,
          age: starter.age,
          location: starter.location,
          bio: starter.bio,
          ageVerified: true,
          ageAttested18Plus: true,
          emailVerified: starter.emailVerified,
          authProvider: 'password',
          isDiscoverable: true,
          locationPrivacyMode: 'CITY_ONLY',
          notificationsEnabled: true,
          accountStatus: 'ACTIVE',
          isVerified: false,
          verificationStatus: 'UNVERIFIED',
          trustScore: starter.trustScore,
          profileCompletionPercent: starter.profileCompletionPercent,
          subscriptionTier: 'FREE',
          createdAt: starter.createdAt,
          updatedAt: starter.updatedAt,
        },
        { merge: true }
      ).catch(() => {});
      setUserProfile(starter);
      toast.success('Account created! Verify your email and finish your profile.');
      setView(AppView.PROFILE_SETUP);
      return;
    }

    try {
      const profileDoc = await firestoreMod.getDoc(firestoreMod.doc(firebase.db, 'users', currentUser.uid));
      if (profileDoc.exists()) {
        const loaded = profileDoc.data() as UserProfile;
        setUserProfile({
          ...loaded,
          uid: currentUser.uid,
          emailVerified: currentUser.emailVerified,
          trustScore: loaded.trustScore || calculateTrustScore(loaded).total,
        });
        toast.success(`Welcome back, ${loaded.name || currentUser.displayName || 'Friend'}!`);
        setView(isVincentAdminUser(currentUser) && window.location.pathname === '/admin' ? AppView.ADMIN : AppView.DASHBOARD);
        return;
      }
    } catch {}

    setUserProfile((prev) => ({
      ...prev,
      uid: currentUser.uid,
      name: currentUser.displayName || prev.name,
      emailVerified: currentUser.emailVerified,
      authProvider: 'password',
    }));
    setView(AppView.PROFILE_SETUP);
  };

  const handleSignOut = async () => {
    try {
      const { firebase } = await loadFirebase();
      await firebase.signOut();
    } catch {}
    safeStorage.removeItem('pendo_has_firebase_session');
    safeStorage.removeItem('pendo_user_profile');
    safeStorage.removeItem('pendo_guest_user');
    setAuthUser(null);
    setUserProfile(INITIAL_PROFILE);
    setMatches(MOCK_MATCHES);
    setChats(MOCK_GROUPS);
    setLikedIds([]);
    setMutualMatches([]);
    setCircles([]);
    setJoinedCircleIds([]);
    setBoostHistory([]);
    setZawadiHistory([]);
    setLocalFeedPosts([]);
    setStories([]);
    setLocalEvents([]);
    setFollowers([]);
    setFollowing([]);
    setConnections([]);
    setMutedUserIds([]);
    setFollowedHashtags([]);
    setSelectedPublicProfileUid(null);
    setActiveChatId(null);
    setIsSettingsOpen(false);
    setView(AppView.LANDING);
    toast.info('Signed out of Pendo.');
  };

  const handleToggleDataSaver = async () => {
    const nextValue = !userProfile.dataSaverEnabled;
    const updated: UserProfile = { ...userProfile, dataSaverEnabled: nextValue };
    setUserProfile(updated);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updated));
    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase, firestoreMod } = await loadFirebase();
        if (firebase.auth.currentUser) {
          await firestoreMod.setDoc(
            firestoreMod.doc(firebase.db, 'users', authUser.uid),
            { dataSaverEnabled: nextValue },
            { merge: true }
          );
        }
      } catch {}
    }
  };

  const handleSaveQuizResult = async (result: { recommendedCircle: string; vibeCircle: string }) => {
    const updated: UserProfile = {
      ...userProfile,
      recommendedVibeCircle: result.recommendedCircle,
      vibeCircle: result.vibeCircle,
      vibeQuizCompleted: true,
    };
    setUserProfile(updated);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updated));
    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase, firestoreMod } = await loadFirebase();
        if (firebase.auth.currentUser) {
          await firestoreMod.setDoc(
            firestoreMod.doc(firebase.db, 'users', authUser.uid),
            {
              recommendedVibeCircle: result.recommendedCircle,
              vibeCircle: result.vibeCircle,
              vibeQuizCompleted: true,
            },
            { merge: true }
          );
        }
      } catch {}
    }
    triggerNotification({
      type: 'CIRCLE',
      title: `Vibe Match · ${result.recommendedCircle}`,
      body: `Your Kenyan Vibe Quiz unlocked ${result.recommendedCircle} lounges & meetups.`,
      targetView: AppView.VIBES,
    });
  };

  const handleProfileSave = async (profile: UserProfile) => {
    if (!Number.isFinite(profile.age) || profile.age < 18 || profile.age > 99) {
      toast.error('You must be 18 or older to use Pendo.');
      setView(AppView.PROFILE_SETUP);
      return;
    }

    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    const computedScore = calculateTrustScore(profile).total;
    const completionPercent = calculateProfileCompletion(profile).percent;
    const isAdult = profile.age >= 18;
    const resolvedCountry = inferCountryFromCity(profile.location, profile.country);
    const resolvedLanguage = profile.preferredLanguage || language;
    if (resolvedLanguage) setLanguage(resolvedLanguage);
    const profileToSave = {
        uid: activeUid,
        name: (profile.name || 'New User').slice(0, 80),
        age: Math.floor(profile.age),
        country: resolvedCountry.slice(0, 60),
        location: (profile.location || 'Nairobi').slice(0, 60),
        bio: (profile.bio || 'New member').slice(0, 600),
        trustScore: computedScore,
        profileCompletionPercent: completionPercent,
        subscriptionTier: 'FREE',
        ageVerified: isAdult,
        ageAttested18Plus: Boolean(profile.ageAttested18Plus ?? true),
        isDiscoverable: profile.isDiscoverable !== false,
        locationPrivacyMode: profile.locationPrivacyMode || 'CITY_ONLY',
        notificationsEnabled: profile.notificationsEnabled !== false,
        preferredLanguage: resolvedLanguage,
        reminderFrequency: profile.reminderFrequency || userProfile.reminderFrequency || 'INSTANT',
        accountStatus: profile.accountStatus || 'ACTIVE',
        blockedUserIds: Array.isArray(profile.blockedUserIds) ? profile.blockedUserIds.slice(0, 100) : [],
        dataSaverEnabled: Boolean(profile.dataSaverEnabled),
        updatedAt: Date.now(),
        ...(profile.connectionIntent ? { connectionIntent: profile.connectionIntent.slice(0, 60) } : {}),
        ...(Array.isArray(profile.prompts) && profile.prompts.length > 0 ? { prompts: profile.prompts.slice(0, 3) } : {}),
        ...(profile.vibeQuizCompleted ? { vibeQuizCompleted: true } : {}),
        ...((profile.recommendedVibeCircle && profile.recommendedVibeCircle.length > 0) && { recommendedVibeCircle: profile.recommendedVibeCircle }),
        ...((profile.neighborhood && profile.neighborhood.length > 0) && { neighborhood: profile.neighborhood }),
        ...((profile.vibeCircle && profile.vibeCircle.length > 0) && { vibeCircle: profile.vibeCircle }),
        ...((profile.interests && profile.interests.length > 0) && { interests: profile.interests }),
        ...((profile.languages && profile.languages.length > 0) && { languages: profile.languages }),
        ...((profile.gender && profile.gender.length > 0) && { gender: profile.gender }),
        ...((profile.lookingFor && profile.lookingFor.length > 0) && { lookingFor: profile.lookingFor }),
        ...((profile.photoUrl && profile.photoUrl.length > 0) && { photoUrl: profile.photoUrl }),
        ...(Array.isArray(profile.photoUrls) && profile.photoUrls.length > 0 ? { photoUrls: profile.photoUrls.slice(0, 6) } : {}),
        ...((profile.voiceUrl && profile.voiceUrl.length > 0) && { voiceUrl: profile.voiceUrl }),
        ...((profile.coordinates) && { coordinates: profile.coordinates })
    };

    try {
      if (authUser && !authUser.isAnonymous && !isOffline) {
        const { firebase, firestoreMod } = await loadFirebase();
        if (firebase.auth.currentUser) {
          const docRef = firestoreMod.doc(firebase.db, 'users', activeUid);
          await firestoreMod.setDoc(docRef, profileToSave, { merge: true });
          const birthYear = profile.birthYear || new Date().getFullYear() - Math.floor(profile.age);
          await firebase.savePrivateUserInfo(activeUid, {
            email: authUser.email || null,
            birthYear,
          }).catch(() => {});
          loadDiscoverableProfiles(true).catch(() => {});
        }
      }
    } catch (error) {
      console.warn("Firestore save fallback to local storage:", error);
      setIsOffline(true);
    }

    const updatedFullProfile: UserProfile = {
      ...profile,
      uid: activeUid,
      trustScore: computedScore,
      profileCompletionPercent: completionPercent,
      subscriptionTier: 'FREE',
      ageVerified: isAdult,
      ageAttested18Plus: Boolean(profile.ageAttested18Plus ?? true),
      isDiscoverable: profile.isDiscoverable !== false,
      locationPrivacyMode: profile.locationPrivacyMode || 'CITY_ONLY',
      notificationsEnabled: profile.notificationsEnabled !== false,
      accountStatus: profile.accountStatus || 'ACTIVE',
      dataSaverEnabled: Boolean(profile.dataSaverEnabled),
    };
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updatedFullProfile));
    setUserProfile(updatedFullProfile);
    toast.success('Profile saved! Ready to meet verified Kenyan singles.');
    setView(activeSeoRoute?.openView === 'VIBES' ? AppView.VIBES : AppView.DISCOVERY);
  };

  const handleLike = async (match: MatchProfile) => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    setLikedIds((prev) => (prev.includes(match.id) ? prev : [...prev, match.id]));

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const dataSvc = await loadDataService();
        const result = await dataSvc.expressInterestTransactional({
          currentUser: userProfile,
          currentUid: authUser.uid,
          targetProfile: match,
        });
        if (result.matched && result.match) {
          setMutualMatches((prev) =>
            prev.some((m) => m.id === result.match!.id) ? prev : [result.match!, ...prev]
          );
          toast.success(`It's a mutual match with ${match.name}!`);
          triggerNotification({
            type: 'MATCH',
            title: `New Match · ${match.name}`,
            body: `You and ${match.name} liked each other! Say Jambo in Messages.`,
            targetView: AppView.CHAT_LIST,
            targetId: result.sessionId || match.id,
          });
        } else {
          toast.success(`Interest sent to ${match.name}.`);
        }
      } catch (e: any) {
        toast.error(e?.message || 'Could not record your interest right now.');
      }
      return;
    }

    // Guest preview / offline demo mode
    if (!chats.find(c => c.matchId === match.id)) {
      const newChat: ChatSession = {
        matchId: match.id,
        matchName: match.name,
        matchPhoto: match.photoUrl,
        isSampleChat: Boolean(match.isSampleProfile),
        isMatched: true,
        lastMessage: `You matched with ${match.name}! Sema Vipi 👋`,
        unreadCount: 1,
        messages: [
          {
            id: `match_${Date.now()}`,
            senderId: match.id,
            senderName: match.name,
            text: `Mambo vipi! Excited we matched on Pendo 🇰🇪✨`,
            timestamp: new Date()
          }
        ]
      };
      setChats(prev => [newChat, ...prev]);
      triggerNotification({
        type: 'MATCH',
        title: `New Match · ${match.name}`,
        body: `You connected with ${match.name} (${match.location}). Say Sema Vipi!`,
        targetView: AppView.CHAT_LIST,
        targetId: match.id,
      });
    }
  };

  const handleUnlike = async (matchId: string) => {
    setLikedIds((prev) => prev.filter((id) => id !== matchId));
    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const dataSvc = await loadDataService();
        await dataSvc.removeInterestInFirestore(authUser.uid, matchId);
      } catch {}
    }
    toast.info('Interest removed.');
  };

  const handlePass = async (matchId: string) => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    if (authUser && !authUser.isAnonymous && !isOffline) {
      const target = matches.find((m) => m.id === matchId);
      if (target) {
        loadDataService()
          .then((dataSvc) => dataSvc.recordPassSwipeInFirestore(activeUid, target))
          .catch(() => {});
      }
    }
  };

  const handleUnmatchUser = async (targetId: string) => {
    const activeChat = chats.find((c) => c.matchId === targetId);
    const partnerUid =
      activeChat?.participants?.find((p) => p !== (authUser?.uid || userProfile.uid)) || targetId;

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const dataSvc = await loadDataService();
        await dataSvc.unmatchUserInFirestore(authUser.uid, partnerUid);
      } catch {}
    }
    setMutualMatches((prev) => prev.filter((m) => !m.participants.includes(partnerUid)));
    setChats((prev) =>
      prev.map((c) => (c.matchId === targetId ? { ...c, isMatched: false, lastMessage: 'Unmatched' } : c))
    );
    toast.info('Connection unmatched.');
    setView(AppView.CHAT_LIST);
  };

  const handleBoost = async (durationMs: number = 30 * 60 * 1000) => {
    const expiresAt = Date.now() + durationMs;
    setUserProfile(prev => {
      const updated = { ...prev, boostExpiresAt: expiresAt };
      safeStorage.setItem('pendo_user_profile', JSON.stringify(updated));
      return updated;
    });

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const dataSvc = await loadDataService();
        const tx = await dataSvc.recordFreeBoostTransaction({
          uid: authUser.uid,
          planId: 'free_30m',
          planName: '30-Minute Community Boost',
          durationMs,
        });
        setBoostHistory((prev) => (prev.some((b) => b.id === tx.id) ? prev : [tx, ...prev]));
      } catch {}
    }
  };

  const handleProfileVerified = (updatedFields: Partial<UserProfile>) => {
    setUserProfile(prev => {
      const merged = { ...prev, ...updatedFields };
      const recalc = calculateTrustScore(merged).total;
      const finalProfile = { ...merged, trustScore: recalc };
      safeStorage.setItem('pendo_user_profile', JSON.stringify(finalProfile));
      return finalProfile;
    });
  };


  const handleSelectChat = (matchId: string) => {
    setActiveChatId(matchId);
    setView(AppView.CHAT_ROOM);
  };

  const handleGroupCreate = async (group: GroupProfile) => {
    let targetGroupId = group.id;
    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const dataSvc = await loadDataService();
        const createdCircle = await dataSvc.createCircleCommunityInFirestore({
          ownerUid: authUser.uid,
          ownerName: userProfile.name || 'Pendo Member',
          ownerPhoto: userProfile.photoUrl || '',
          name: group.name,
          tagline: group.category || 'Kenyan Circle',
          description: group.description,
          category: group.category || 'Interest Circle',
        });
        targetGroupId = createdCircle.id;
        setCircles((prev) => [createdCircle, ...prev]);
        setJoinedCircleIds((prev) => (prev.includes(createdCircle.id) ? prev : [createdCircle.id, ...prev]));

        const { firebase, firestoreMod } = await loadFirebase();
        await firestoreMod.setDoc(
          firestoreMod.doc(firebase.db, 'chatSessions', createdCircle.id),
          {
            participants: [authUser.uid],
            matchName: createdCircle.name.slice(0, 100),
            isGroup: true,
            isMatched: true,
            matchPhoto: (group.photoUrl || '').slice(0, 2048),
            lastMessage: createdCircle.description.slice(0, 200),
            unreadCounts: { [authUser.uid]: 0 },
            updaterId: authUser.uid,
            updatedAt: Date.now(),
          },
          { merge: true }
        );
      } catch {}
    }

    const newChatSession: ChatSession = {
      matchId: targetGroupId,
      isGroup: true,
      matchName: group.name,
      matchPhoto: group.photoUrl,
      lastMessage: group.description,
      unreadCount: 0,
      messages: [{
        id: 'sys1',
        senderId: 'system',
        text: `Welcome to ${group.name}! ${group.description}`,
        timestamp: new Date()
      }]
    };
    
    setChats(prev => [newChatSession, ...prev.filter((c) => c.matchId !== targetGroupId)]);
    setActiveChatId(targetGroupId);
    setView(AppView.CHAT_ROOM);
  };

  const handleCheckInVenue = (venue: HangoutSpot) => {
    const existingChat = chats.find(c => c.matchId === venue.id);
    
    if (existingChat) {
      setActiveChatId(venue.id);
      setView(AppView.CHAT_ROOM);
      return;
    }

    const newVenueChat: ChatSession = {
      matchId: venue.id,
      isGroup: true,
      isVenue: true,
      matchName: venue.name,
      matchPhoto: venue.photoUrl,
      lastMessage: `Checked in at ${venue.name}`,
      unreadCount: 0,
      messages: [{
        id: 'sys1',
        senderId: 'system',
        text: `You have checked in to ${venue.name}. Say hi to the ${venue.activeCount} people here!`,
        timestamp: new Date()
      }]
    };

    setChats(prev => [newVenueChat, ...prev]);
    setActiveChatId(venue.id);
    setView(AppView.CHAT_ROOM);
  };

  const handleBlockUser = async (matchId: string, matchName?: string) => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    const nextBlocked = Array.from(new Set([...(userProfile.blockedUserIds || []), matchId]));
    const updatedProfile = { ...userProfile, blockedUserIds: nextBlocked };
    setUserProfile(updatedProfile);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updatedProfile));
    setChats(prev => prev.filter(c => c.matchId !== matchId));
    setMatches(prev => prev.filter(m => m.id !== matchId));
    setView(AppView.CHAT_LIST);
    setActiveChatId(null);

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase } = await loadFirebase();
        await firebase.blockUserInFirestore(activeUid, matchId, matchName || 'Member');
      } catch {}
    }
    toast.info(`${matchName || 'User'} has been blocked.`);
  };

  const handleSubmitReportAndBlock = async (payload: {
    targetUserId: string;
    targetUserName: string;
    reason: ReportReason;
    details: string;
    blockUser: boolean;
  }) => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    let token = '';
    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase } = await loadFirebase();
        token = (await firebase.auth.currentUser?.getIdToken()) || '';
      } catch {}
    }

    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        reporterId: activeUid,
        reporterName: userProfile.name || authUser?.displayName || 'Pendo Member',
        targetUserId: payload.targetUserId,
        targetUserName: payload.targetUserName,
        reason: payload.reason,
        details: payload.details,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.report) {
      throw new Error(data?.error || 'Could not submit safety report.');
    }

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase } = await loadFirebase();
        await firebase.submitUserReportToFirestore(data.report);
      } catch {}
    }

    if (payload.blockUser) {
      await handleBlockUser(payload.targetUserId, payload.targetUserName);
    }
  };

  const handleUnblockUser = async (targetUserId: string) => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    const nextBlocked = (userProfile.blockedUserIds || []).filter((id) => id !== targetUserId);
    const updatedProfile = { ...userProfile, blockedUserIds: nextBlocked };
    setUserProfile(updatedProfile);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updatedProfile));

    const mockRestore = MOCK_MATCHES.find((m) => m.id === targetUserId);
    if (mockRestore) {
      setMatches((prev) => (prev.some((m) => m.id === targetUserId) ? prev : [...prev, mockRestore]));
    }

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase } = await loadFirebase();
        await firebase.unblockUserInFirestore(activeUid, targetUserId);
      } catch {}
    }
    toast.success('Profile unblocked.');
  };

  const handleSaveRecommendationWeights = (weights: RecommendationWeights) => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    const updated = { ...userProfile, recommendationWeights: weights };
    setUserProfile(updated);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updated));

    if (weightsSaveTimerRef.current) {
      window.clearTimeout(weightsSaveTimerRef.current);
    }
    if (authUser && !authUser.isAnonymous && !isOffline) {
      weightsSaveTimerRef.current = window.setTimeout(async () => {
        try {
          const { firebase, firestoreMod } = await loadFirebase();
          if (firebase.auth.currentUser) {
            await firestoreMod.setDoc(
              firestoreMod.doc(firebase.db, 'users', activeUid),
              { recommendationWeights: weights },
              { merge: true }
            );
          }
        } catch {}
      }, 600);
    }
  };

  const handleUpdateSettings = async (patch: Partial<UserProfile>) => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    const updated = { ...userProfile, ...patch };
    setUserProfile(updated);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updated));

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase, firestoreMod } = await loadFirebase();
        if (firebase.auth.currentUser) {
          await firestoreMod.setDoc(
            firestoreMod.doc(firebase.db, 'users', activeUid),
            patch,
            { merge: true }
          );
        }
      } catch {}
    }
    toast.success('Settings updated.');
  };

  const handleDeactivateAccount = async () => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    const updated: UserProfile = {
      ...userProfile,
      accountStatus: 'DEACTIVATED',
      isDiscoverable: false,
    };
    setUserProfile(updated);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updated));

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase } = await loadFirebase();
        await firebase.setAccountStatusInFirestore(activeUid, 'DEACTIVATED');
      } catch {}
    }
    toast.info('Account paused and hidden from Discovery.');
  };

  const handleReactivateAccount = async () => {
    const activeUid = authUser?.uid || userProfile.uid || 'guest_user';
    const updated: UserProfile = {
      ...userProfile,
      accountStatus: 'ACTIVE',
      isDiscoverable: true,
    };
    setUserProfile(updated);
    safeStorage.setItem('pendo_user_profile', JSON.stringify(updated));

    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase } = await loadFirebase();
        await firebase.setAccountStatusInFirestore(activeUid, 'ACTIVE');
      } catch {}
    }
    toast.success('Welcome back! Your profile is visible in Discovery again.');
  };

  const handleDeleteAccount = async () => {
    try {
      if (authUser && !authUser.isAnonymous) {
        const { firebase } = await loadFirebase();
        await firebase.deleteUserAccountDataInFirestore();
      }
      safeStorage.removeItem('pendo_user_profile');
      safeStorage.removeItem('pendo_has_firebase_session');
      safeStorage.removeItem('pendo_guest_user');
      setUserProfile(INITIAL_PROFILE);
      setAuthUser(null);
      setView(AppView.LANDING);
      toast.success('Your Pendo account and profile data have been deleted.');
    } catch (err: any) {
      if (String(err?.code || '').includes('requires-recent-login')) {
        toast.error('For security, please sign out and sign back in with Google before deleting your account.');
      } else {
        toast.error(err?.message || 'Unable to delete account right now.');
      }
    }
  };

  const handlePersistSupportTicket = async (ticket: SupportTicket) => {
    if (authUser && !authUser.isAnonymous && !isOffline) {
      try {
        const { firebase } = await loadFirebase();
        await firebase.submitSupportTicketToFirestore(ticket);
      } catch {}
    }
  };

  const handleSendMessageToChat = (chatId: string, text: string, imageUrl?: string, audioUrl?: string) => {
    const currentChat = chats.find(c => c.matchId === chatId);

    const newMessage: ChatMessage = {
      id: Date.now().toString(),
      senderId: 'me',
      text,
      timestamp: new Date(),
      status: 'sent'
    };
    if (imageUrl) newMessage.imageUrl = imageUrl;
    if (audioUrl) newMessage.audioUrl = audioUrl;

    if (authUser && !authUser.isAnonymous && !isOffline && !currentChat?.isSampleChat) {
      loadDataService()
        .then((dataSvc) =>
          dataSvc.sendFirestoreChatMessage({
            sessionId: chatId,
            senderUid: authUser.uid,
            senderName: userProfile.name || authUser.displayName || 'Pendo Member',
            participants: currentChat?.participants || [authUser.uid, chatId],
            text,
            imageUrl,
            audioUrl,
          })
        )
        .catch((e) => console.warn('Firestore message sync error:', e));
      return;
    }

    setChats(prev => prev.map(chat => {
      if (chat.matchId === chatId) {
        return {
          ...chat,
          messages: [...chat.messages, newMessage],
          lastMessage: text ? text : (imageUrl ? 'Sent a photo' : 'Sent a voice note')
        };
      }
      return chat;
    }));

    // Demo auto-reply runs ONLY for bundled sample chats or the public events bot channel
    if (currentChat?.isSampleChat || chatId === PUBLIC_EVENTS_GROUP_ID) {
      // Simulate "Delivered" and "Read"
      setTimeout(() => {
         setChats(prev => prev.map(chat => {
            if (chat.matchId === chatId) {
              return {
                ...chat,
                messages: chat.messages.map(m => m.id === newMessage.id ? { ...m, status: 'delivered' } : m)
              };
            }
            return chat;
         }));
         
         setTimeout(() => {
           setChats(prev => prev.map(chat => {
              if (chat.matchId === chatId) {
                return {
                  ...chat,
                  messages: chat.messages.map(m => m.id === newMessage.id ? { ...m, status: 'read' } : m)
                };
              }
              return chat;
           }));
         }, 1500);
      }, 500);

      setTimeout(() => {
          let typerName = 'Someone';
          if (currentChat && !currentChat.isGroup) {
              typerName = currentChat.matchName;
          } else {
              const groupMembers = ['Alex', 'Brian', 'Stacy', 'Maureen', 'Ken', 'Njeri'];
              typerName = groupMembers[Math.floor(Math.random() * groupMembers.length)];
          }
          
          setTypingStatus(prev => ({
              ...prev,
              [chatId]: [typerName]
          }));
      }, 1000);

      setTimeout(() => {
        setTypingStatus(prev => ({ ...prev, [chatId]: [] }));
        const chatToCheck = chats.find(c => c.matchId === chatId);
        let responseMsg: ChatMessage;

        if (chatToCheck?.isGroup) {
           if (chatToCheck.matchId === PUBLIC_EVENTS_GROUP_ID) {
               responseMsg = {
                   id: (Date.now() + 1).toString(),
                   senderId: 'bot',
                   senderName: 'Nairobi Bot 🤖',
                   text: "I'll keep looking for more events! Check back later.",
                   isDemoReply: true,
                   timestamp: new Date()
               };
           } else {
               const groupResponses = [
                 "Totally agree!",
                 "When is the next meetup?",
                 "Has anyone been there before?",
                 "That sounds awesome.",
                 "Who is free this weekend?",
               ];
               responseMsg = {
                  id: (Date.now() + 1).toString(),
                  senderId: 'other',
                  senderName: 'Sample Member',
                  text: groupResponses[Math.floor(Math.random() * groupResponses.length)],
                  isDemoReply: true,
                  timestamp: new Date()
               };
           }
        } else {
            const responses = [
              "Asante sana! That made my day 😊🇰🇪",
              "Haha that's awesome! Tell me more.",
              "No way! I was thinking the same thing.",
              "We should definitely check out that spot this weekend!"
            ];
            const randomResponse = responses[Math.floor(Math.random() * responses.length)];
            
            responseMsg = {
              id: (Date.now() + 1).toString(),
              senderId: chatId,
              text: randomResponse,
              isDemoReply: true,
              timestamp: new Date()
            };
        }
        
        setChats(prev => prev.map(chat => {
          if (chat.matchId === chatId) {
            return {
              ...chat,
              messages: [...chat.messages, responseMsg],
              lastMessage: responseMsg.text
            };
          }
          return chat;
        }));
      }, 3000);
    }
  };

  const handleSendMessage = (text: string, imageUrl?: string, audioUrl?: string) => {
    if (!activeChatId) return;
    handleSendMessageToChat(activeChatId, text, imageUrl, audioUrl);
  };

  const handleLoadOlderMessages = async () => {
    if (!activeChatId || !oldestMessageDoc || loadingOlderMessages) return;
    setLoadingOlderMessages(true);
    try {
      const dataSvc = await loadDataService();
      const older = await dataSvc.loadOlderChatMessages(activeChatId, oldestMessageDoc, 25);
      setActiveRoomMessages((prev) => {
        const existingIds = new Set((prev || []).map((m) => m.id));
        const uniqueOlder = older.messages.filter((m) => !existingIds.has(m.id));
        return [...uniqueOlder, ...(prev || [])];
      });
      setOldestMessageDoc(older.oldestDoc);
      setHasMoreMessages(older.hasMore);
    } catch {}
    finally {
      setLoadingOlderMessages(false);
    }
  };

  const handleSendZawadi = async (giftId: string, giftName: string) => {
    if (!activeChatId) return;
    const currentChat = chats.find((c) => c.matchId === activeChatId);
    const recipientUid =
      currentChat?.participants?.find((p) => p !== (authUser?.uid || userProfile.uid)) ||
      activeChatId;

    if (authUser && !authUser.isAnonymous && !isOffline) {
      const dataSvc = await loadDataService();
      const tx = await dataSvc.recordFreeZawadiTransaction({
        senderUid: authUser.uid,
        senderName: userProfile.name || authUser.displayName || 'Pendo Member',
        recipientUid,
        recipientName: currentChat?.matchName || 'Match',
        giftId,
        giftName,
      });
      setZawadiHistory((prev) => (prev.some((z) => z.id === tx.id) ? prev : [tx, ...prev]));
    }

    handleSendMessageToChat(
      activeChatId,
      `🎁 Sent you a Free Virtual Zawadi: ${giftName} (KES 0 Community Gift)`
    );
    toast.success(`Sent ${giftName} free!`);
  };
  
  const handleDeleteMessage = (matchId: string, messageId: string) => {
    setChats(prev => prev.map(chat => {
        if (chat.matchId === matchId) {
            const updatedMessages = chat.messages.filter(m => m.id !== messageId);
            const lastMsg = updatedMessages.length > 0 ? updatedMessages[updatedMessages.length - 1].text : '';
            return {
                ...chat,
                messages: updatedMessages,
                lastMessage: lastMsg
            };
        }
        return chat;
    }));
  };

  const handleReactToMessage = (matchId: string, messageId: string, reactions: Record<string, number>) => {
    const currentChat = chats.find((c) => c.matchId === matchId);
    if (authUser && !authUser.isAnonymous && !isOffline && !currentChat?.isSampleChat) {
      loadDataService()
        .then((dataSvc) => dataSvc.updateChatMessageReactionInFirestore(matchId, messageId, reactions))
        .catch(() => {});
      return;
    }
    setChats((prev) =>
      prev.map((chat) =>
        chat.matchId === matchId
          ? {
              ...chat,
              messages: chat.messages.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
            }
          : chat
      )
    );
  };

  const handleShareMeetLinkInChat = (chatId: string, text: string) => {
    const newMessage: ChatMessage = {
      id: Date.now().toString(),
      senderId: 'me',
      text,
      timestamp: new Date(),
      status: 'sent'
    };
    setChats(prev => prev.map(chat => {
      if (chat.matchId === chatId) {
        return {
          ...chat,
          messages: [...chat.messages, newMessage],
          lastMessage: text
        };
      }
      return chat;
    }));
  };

  // --- Render Components ---

  if (isAuthLoading && view !== AppView.LANDING) {
      return (
          <main id="main-content" className="min-h-screen flex flex-col items-center justify-center bg-slate-900 text-white p-6 text-center">
              <div className="w-16 h-16 rounded-3xl bg-white/10 flex items-center justify-center mb-4 shadow-sm border border-white/20">
                  <Flame size={36} className="text-rose-500 animate-pulse" />
              </div>
              <h1 className="text-xl font-extrabold text-white mb-2">Pendo | Kenya's #1 Dating & Matchmaking App</h1>
              <p className="text-xs text-slate-200 mb-5 max-w-xs font-medium">Connecting verified singles across Nairobi, Mombasa & East Africa...</p>
              <Loader2 size={24} className="animate-spin text-rose-500" />
          </main>
      );
  }

  const blockedSet = new Set(userProfile.blockedUserIds || []);
  const visibleMatches = matches.filter((m) => !blockedSet.has(m.id));
  const visibleChats = chats.filter((c) => !blockedSet.has(c.matchId));
  const blockedProfilesList = (userProfile.blockedUserIds || []).map((id) => ({
    id,
    name: matches.find((m) => m.id === id)?.name || MOCK_MATCHES.find((m) => m.id === id)?.name || `Member ${id.slice(0, 6)}`,
  }));

  const activeTrustScore = userProfile.trustScore || calculateTrustScore(userProfile).total;
  const activeCityData = KENYAN_CITY_DIRECTORY[selectedLandingCity] || KENYAN_CITY_DIRECTORY.Nairobi;
  const activeVibeFilter = selectedLandingVibe !== 'All Vibes' ? selectedLandingVibe : activeSeoRoute?.defaultVibe;
  const vibeFilteredSingles = activeVibeFilter
    ? visibleMatches.filter(m => (m.vibeCircle || '').toLowerCase() === activeVibeFilter.toLowerCase())
    : [];
  const cityOnlySingles = visibleMatches.filter(m => m.location.toLowerCase() === selectedLandingCity.toLowerCase());
  const cityPreviewSingles = vibeFilteredSingles.length > 0 ? vibeFilteredSingles : cityOnlySingles;

  const renderContent = () => {
    switch (view) {
      case AppView.LANDING:
        return (
          <main id="main-content" className="min-h-screen flex flex-col justify-between bg-gradient-to-br from-rose-700 via-rose-800 to-slate-950 text-white p-5 relative overflow-y-auto">
            {/* Hero Section */}
            <div className="relative z-10 text-center pt-4 pb-6 w-full max-w-sm mx-auto">
              <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 border border-white/30 text-[11px] font-extrabold text-amber-300 shadow-sm">
                  <ShieldCheck size={14} className="text-emerald-400" aria-hidden="true" />
                  <span>{language === 'en' ? "Kenya's #1 Verified Dating Community" : t.heroTrustBadge}</span>
                </div>
                <LanguageSelector
                  compact
                  onAfterChange={(nextLang) => {
                    if (authUser && !authUser.isAnonymous && !isOffline) {
                      handleUpdateSettings({ preferredLanguage: nextLang });
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleToggleDataSaver}
                  aria-pressed={Boolean(userProfile.dataSaverEnabled)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                    userProfile.dataSaverEnabled
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                      : 'bg-slate-900/90 text-white border-white/25 hover:bg-slate-900'
                  }`}
                  title="Toggle Kenyan Mobile Data Saver Mode"
                >
                  <Gauge size={13} aria-hidden="true" />
                  <span>{userProfile.dataSaverEnabled ? 'Data Saver ON' : 'Save Data'}</span>
                </button>
                {isVincentAdminUser(authUser) && (
                  <button
                    type="button"
                    onClick={() => {
                      try { window.history.pushState({}, '', '/admin'); } catch {}
                      setView(AppView.ADMIN);
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-950 text-emerald-300 border border-emerald-400/50 hover:bg-slate-900 flex items-center gap-1 cursor-pointer"
                  >
                    <Lock size={12} aria-hidden="true" />
                    <span>Admin Center</span>
                  </button>
                )}
              </div>

              <div className="w-16 h-16 bg-slate-900/60 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-xl rotate-3 border border-white/25">
                <Flame size={36} className="text-white" aria-hidden="true" />
              </div>

              <h1 className="text-3xl font-black mb-2 tracking-tight text-white">
                {activeSeoRoute
                  ? activeSeoRoute.h1
                  : language === 'en'
                  ? "Pendo — Kenya's #1 Dating & Matchmaking App"
                  : `${t.heroTitleStart} ${t.heroTitleAccent}`}
              </h1>
              <p className="text-xs text-white font-medium mb-5 leading-relaxed">
                {activeSeoRoute
                  ? activeSeoRoute.heroSubtitle
                  : language === 'en'
                  ? '100% free Kenyan dating — meet verified singles across Nairobi, Mombasa, Kisumu, Nakuru & Eldoret with free Virtual Zawadi, Sheng AI & Live Date Safety Check-In.'
                  : t.heroSubtitle}
              </p>

              {/* Login Actions */}
              <div className="space-y-2 w-full mb-6">
                <GoogleAuthButton
                  onClick={() => handleStartApp('google', selectedLandingCity, activeVibeFilter)}
                  isLoading={isSigningInGoogle}
                  text={activeVibeFilter ? `Join ${activeVibeFilter} with Google` : `Join ${selectedLandingCity} Singles with Google`}
                  className="w-full shadow-xl"
                />
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalMode('SIGN_IN');
                      setAuthModalOpen(true);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-extrabold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <LogIn size={14} aria-hidden="true" />
                    <span>Sign In / Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartApp('guest', selectedLandingCity, activeVibeFilter)}
                    className="min-h-[44px] px-4 rounded-xl bg-slate-900/90 hover:bg-slate-900 border border-white/30 text-xs font-bold text-white transition-colors cursor-pointer"
                  >
                    {t.heroCtaGuest}
                  </button>
                </div>
                <p className="text-[11px] text-white/90 font-semibold pt-0.5">
                  100% Free · Verified adults 18+
                </p>
              </div>

              {/* Installable PWA Banner */}
              <PWAInstallButton variant="banner" className="mb-6 shadow-xl" />


              {/* Interactive Kenyan City Dating Directory (SEO & Local Discovery) */}
              <section aria-label="Kenyan City Dating Directory" className="bg-slate-900/95 rounded-2xl p-4 border border-white/20 text-left">
                <div className="flex items-center justify-between mb-2.5">
                  <div>
                    <h2 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <MapPin size={13} aria-hidden="true" /> Kenyan City Dating Hubs
                    </h2>
                    <p className="text-[10px] text-slate-100 font-medium">Select your city or Vibe Circle to preview verified singles</p>
                  </div>
                </div>

                {/* City Tabs */}
                <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2 no-scrollbar">
                  {Object.keys(KENYAN_CITY_DIRECTORY).map(city => {
                    const cityRoute = SEO_ROUTES.find(r => r.city.toLowerCase() === city.toLowerCase() && !r.defaultVibe);
                    return (
                      <button
                        type="button"
                        key={city}
                        onClick={() => {
                          setSelectedLandingCity(city);
                          setSelectedLandingVibe('All Vibes');
                          if (cityRoute) handleNavigateSeoRoute(cityRoute);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                          selectedLandingCity === city && !activeVibeFilter
                            ? 'bg-rose-700 text-white border border-rose-300 shadow-md'
                            : 'bg-slate-800 text-white border border-white/15 hover:bg-slate-700'
                        }`}
                      >
                        {city}
                      </button>
                    );
                  })}
                </div>

                {/* Kenyan Vibe Circles Quick Selector (Kilimani Mums, Mama wa Harrier, Ben 10, Wababa & Soft Life) */}
                <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3 no-scrollbar">
                  {KENYAN_VIBE_CIRCLES.map(vibe => {
                    const matchingRoute = SEO_ROUTES.find(r => r.defaultVibe === vibe);
                    const isSelected = (activeVibeFilter || 'All Vibes') === vibe;
                    return (
                      <button
                        type="button"
                        key={vibe}
                        onClick={() => {
                          setSelectedLandingVibe(vibe);
                          if (matchingRoute) {
                            handleNavigateSeoRoute(matchingRoute);
                          } else {
                            setActiveSeoRoute(null);
                            try { window.history.pushState({}, '', '/'); } catch {}
                            applySeoRouteMetadata(null, selectedLandingCity);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap transition-all border cursor-pointer ${
                          isSelected
                            ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                            : 'bg-slate-950 text-amber-100 border-white/20 hover:bg-slate-800'
                        }`}
                      >
                        {vibe}
                      </button>
                    );
                  })}
                </div>

                {/* Selected City Card */}
                <div className="bg-slate-800/80 rounded-xl p-3 border border-white/15 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-white">
                      {activeSeoRoute ? activeSeoRoute.label : activeVibeFilter ? `${activeVibeFilter} Circle` : `${selectedLandingCity} Dating Hub`}
                    </span>
                    <span className="text-[10px] font-extrabold text-emerald-100 bg-emerald-800/80 px-2 py-0.5 rounded-md border border-emerald-400/40 shrink-0">
                      {activeSeoRoute?.badge || activeCityData.activeCount}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-100 leading-snug">
                    {activeSeoRoute ? activeSeoRoute.description : activeCityData.tagline}
                  </p>

                  {/* Neighborhoods inline metadata */}
                  <p className="text-[10px] text-amber-200 font-bold">
                    Popular Areas: {activeCityData.neighborhoods.join(' · ')}
                  </p>

                  {/* Active Singles Preview in this City or Vibe Circle */}
                  {cityPreviewSingles.length > 0 && (
                    <div className="pt-1">
                      <p className="text-[10px] font-extrabold text-slate-100 uppercase mb-1.5">
                        {activeVibeFilter ? `Verified ${activeVibeFilter} Singles` : `Verified Singles in ${selectedLandingCity}`}
                      </p>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {cityPreviewSingles.slice(0, 4).map(single => {
                          const thumbUrl = single.photoUrl.includes('picsum.photos')
                            ? single.photoUrl.replace(/\/\d+\/\d+$/, '/64/64')
                            : single.photoUrl;
                          return (
                            <button
                              type="button"
                              key={single.id}
                              onClick={() => handleStartApp('google', single.location || selectedLandingCity, single.vibeCircle || activeVibeFilter)}
                              className="flex items-center gap-2 bg-slate-900/90 hover:bg-slate-950 px-2.5 py-1.5 rounded-xl border border-white/20 shrink-0 text-left transition-all cursor-pointer"
                            >
                              <img src={thumbUrl} alt={`${single.name}, ${single.age}`} width="28" height="28" loading="lazy" decoding="async" className="w-7 h-7 rounded-full object-cover" />
                              <span className="block">
                                <span className="block text-[11px] font-bold text-white leading-none">{single.name}, {single.age}</span>
                                <span className="block text-[9px] text-emerald-300 font-medium mt-0.5">
                                  {single.vibeCircle ? `${single.vibeCircle} · ` : ''}{single.neighborhood || single.location} · {single.trustScore || 90}% Trust
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Curated Safe Date Venues */}
                  <div className="pt-1">
                    <p className="text-[10px] font-extrabold text-slate-200 uppercase mb-1">Curated Safe First-Date Spots</p>
                    <div className="space-y-1">
                      {activeCityData.safeVenues.map((v, i) => (
                        <div key={i} className="flex items-center justify-between text-[11px] bg-black/40 px-2.5 py-1.5 rounded-lg border border-white/5">
                          <span className="font-semibold text-white">{v.name} <span className="text-slate-200 font-normal">({v.area})</span></span>
                          <span className="text-[10px] text-rose-200 font-medium">{v.vibe}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Crawlable SEO Acquisition Routes (Cities, Diaspora, Faith & Features) */}
                <nav aria-label="Explore Kenyan & Diaspora Dating Routes" className="mt-3 pt-3 border-t border-white/15">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 mb-2 flex items-center gap-1">
                    <Globe size={11} /> Explore Kenyan & Diaspora Communities
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SEO_ROUTES.map(route => (
                      <a
                        key={route.path}
                        href={route.path}
                        onClick={(e) => handleNavigateSeoRoute(route, e)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                          activeSeoRoute?.path === route.path
                            ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                            : 'bg-black/35 text-slate-100 border-white/15 hover:bg-white/20'
                        }`}
                      >
                        {route.label}
                      </a>
                    ))}
                  </div>
                </nav>

                {/* Viral Kenyan WhatsApp Referral Strip */}
                <div className="mt-3 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] text-slate-200 font-semibold">
                    Know single friends in {selectedLandingCity}? Share Pendo free.
                  </p>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Meet verified Kenyan singles 100% free on Pendo (${activeSeoRoute ? `https://www.pendo.website${activeSeoRoute.path}` : 'https://www.pendo.website/'}) — zero paywalls, Ngao Trust verification & safe coffee date spots!`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors"
                  >
                    <span>Share on WhatsApp</span>
                  </a>
                </div>
              </section>

              {/* AI Overview Quick Answer, Editorial Guide & Descriptive Internal Links */}
              {(() => {
                const editorial = getRouteEditorialData(activeSeoRoute);
                return (
                  <section aria-label="Quick Answer and Dating Guide" className="ai-overview-answer bg-slate-900/90 backdrop-blur-md rounded-2xl p-4 border border-white/20 text-left mt-4 space-y-3">
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                        Updated {editorial.dateModified} · Quick Answer
                      </p>
                      <h2 className="text-xs font-black text-white mt-0.5 leading-snug">
                        {editorial.quickAnswerQuestion}
                      </h2>
                      <p className="text-[11px] text-slate-200 mt-1 leading-relaxed">
                        {editorial.quickAnswerText}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <h3 className="text-[11px] font-extrabold text-amber-200">
                        {editorial.editorialHeading}
                      </h3>
                      {editorial.editorialParagraphs.map((para, pIdx) => (
                        <p key={pIdx} className="text-[10px] text-slate-200 leading-relaxed">
                          {para}
                        </p>
                      ))}
                      <ul className="list-disc list-inside space-y-0.5 text-[10px] text-slate-300 pt-0.5">
                        {editorial.highlights.map((bullet, bIdx) => (
                          <li key={bIdx}>{bullet}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-white/10">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 mb-1.5">
                        Recommended Kenyan &amp; Diaspora Guides
                      </p>
                      <ul className="space-y-1">
                        {editorial.relatedLinks.map((link) => (
                          <li key={link.href}>
                            <a
                              href={link.href}
                              onClick={(e) => {
                                const targetRoute = SEO_ROUTES.find(r => r.path === link.href);
                                if (targetRoute) {
                                  handleNavigateSeoRoute(targetRoute, e);
                                } else {
                                  e.preventDefault();
                                  setActiveSeoRoute(null);
                                  setSelectedLandingVibe('All Vibes');
                                  try { window.history.pushState({}, '', '/'); } catch {}
                                  applySeoRouteMetadata(null, selectedLandingCity);
                                }
                              }}
                              className="text-[11px] font-bold text-amber-200 hover:text-white underline leading-snug inline-block"
                            >
                              {link.anchorText}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </section>
                );
              })()}

              {/* Kenyan & Diaspora Dating FAQ (Matches FAQPage JSON-LD for Google Featured Snippets) */}
              <section aria-label="Frequently Asked Questions" className="bg-slate-900/90 backdrop-blur-md rounded-2xl p-4 border border-white/20 text-left mt-4 space-y-2.5">
                <h2 className="text-xs font-black uppercase tracking-wider text-amber-300">
                  {activeSeoRoute ? `${activeSeoRoute.city} & Pendo Kenya Dating FAQ` : 'Pendo Kenya Dating FAQ'}
                </h2>
                {getFaqsForRoute(activeSeoRoute).map((faq, idx) => (
                  <details key={idx} open={idx === 0} className="bg-black/30 rounded-xl p-2.5 border border-white/10">
                    <summary className="text-[11px] font-bold text-white cursor-pointer">
                      {faq.question}
                    </summary>
                    <p className="text-[10px] text-slate-200 mt-1.5 leading-relaxed">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </section>

              {/* Google AdSense Responsive Display Slot */}
              <AdSenseBanner className="max-w-sm mx-auto mt-4" />
            </div>
            
            <footer className="relative z-10 text-center pb-3 pt-2 text-[11px] text-white font-bold space-y-2">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setLegalModalState({ open: true, tab: 'PRIVACY' })}
                  className="underline hover:text-amber-200 cursor-pointer"
                >
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModalState({ open: true, tab: 'TERMS' })}
                  className="underline hover:text-amber-200 cursor-pointer"
                >
                  Terms &amp; 18+
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModalState({ open: true, tab: 'SAFETY' })}
                  className="underline hover:text-amber-200 cursor-pointer"
                >
                  Safety Center
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModalState({ open: true, tab: 'SUPPORT' })}
                  className="underline hover:text-amber-200 cursor-pointer"
                >
                  Help &amp; Support
                </button>
              </div>
              <p className="text-[10px] text-slate-200 font-semibold">
                Protected by Pendo Ngao Trust Shield &amp; Firebase Security Rules
              </p>
            </footer>
          </main>
        );

      case AppView.DASHBOARD:
        return (
          <main id="main-content" className="min-h-screen bg-[#FAF8F5]">
            <Dashboard
              userProfile={userProfile}
              isGuestUser={!authUser || Boolean(authUser.isAnonymous)}
              userEmail={authUser?.email || ''}
              emailVerified={Boolean((authUser as any)?.emailVerified)}
              isAdmin={isVincentAdminUser(authUser)}
              suggestedProfiles={visibleMatches}
              mutualMatches={mutualMatches}
              likedIds={likedIds}
              chats={visibleChats}
              notifications={notifications}
              circles={circles}
              joinedCircleIds={joinedCircleIds}
              boostHistory={boostHistory}
              zawadiHistory={zawadiHistory}
              onNavigate={(nextView) => setView(nextView)}
              onSelectChat={handleSelectChat}
              onOpenVerification={() => setSafetyModal({ isOpen: true, tab: 'TRUST' })}
              onOpenSafetyCheckin={() => setSafetyModal({ isOpen: true, tab: 'CHECKIN' })}
              onOpenNotifications={() => setIsNotificationModalOpen(true)}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenSupport={() => setLegalModalState({ open: true, tab: 'SUPPORT' })}
              onActivateFreeBoost={() => handleBoost(30 * 60 * 1000)}
              onReactivateAccount={handleReactivateAccount}
              onResendVerificationEmail={async () => {
                const { firebase } = await loadFirebase();
                await firebase.resendVerificationEmail();
                toast.success('Verification email sent! Check your inbox.');
              }}
              onRefreshVerificationEmail={async () => {
                const { firebase } = await loadFirebase();
                const refreshed = await firebase.refreshCurrentAuthUser();
                if (refreshed?.emailVerified) {
                  setAuthUser(refreshed);
                  setUserProfile((p) => ({ ...p, emailVerified: true }));
                  toast.success('Email verified!');
                } else {
                  toast.info('Email not verified yet — please click the link in your inbox.');
                }
              }}
              onOpenAuth={() => {
                setAuthModalMode('REGISTER');
                setAuthModalOpen(true);
              }}
              onOpenPendoAi={() => setIsPendoAiOpen(true)}
              onOpenConnections={() => setIsConnectionsModalOpen(true)}
              followersCount={followers.length}
              followingCount={following.length}
              connectionsCount={connections.filter((c) => c.status === 'ACCEPTED').length}
              wsConnected={wsConnected}
            />
          </main>
        );

      case AppView.FEED:
        return (
          <main id="main-content" className="min-h-screen bg-[#FAF8F5] pb-24">
            <header className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <Newspaper size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-black text-slate-900 truncate">{t.socialFeedTitle}</p>
                  <p className="text-[11px] text-slate-500 truncate">Stories, Community Posts &amp; Updates</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setView(AppView.EVENTS)}
                  className="min-h-[40px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Calendar size={14} aria-hidden="true" />
                  <span>{t.navEvents}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView(AppView.SEARCH)}
                  aria-label="Global Search"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Search size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsConnectionsModalOpen(true)}
                  aria-label="Open Network Connections"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Network size={16} aria-hidden="true" />
                </button>
              </div>
            </header>
            <div className="max-w-3xl mx-auto p-4">
              <SocialFeed
                currentUser={userProfile}
                currentUid={activeUserId}
                isGuest={!authUser || Boolean(authUser.isAnonymous)}
                stories={stories}
                circles={circles}
                joinedCircleIds={joinedCircleIds}
                followingIds={following.map((f) => f.followingId)}
                followerIds={followers.map((f) => f.followerId)}
                connections={connections}
                blockedUserIds={userProfile.blockedUserIds || []}
                mutedUserIds={mutedUserIds}
                followedHashtags={followedHashtags}
                activeHashtag={activeFeedHashtag}
                localFeedPosts={localFeedPosts}
                onLocalFeedPostsChange={setLocalFeedPosts}
                onStoryCreated={(story) =>
                  setStories((prev) => [story, ...prev.filter((s) => s.id !== story.id)])
                }
                onStoryDeleted={(storyId) =>
                  setStories((prev) => prev.filter((s) => s.id !== storyId))
                }
                onSelectHashtag={(tag) => setActiveFeedHashtag(tag)}
                onMuteUserLocal={(targetUid) =>
                  setMutedUserIds((prev) => (prev.includes(targetUid) ? prev : [...prev, targetUid]))
                }
                onOpenPublicProfile={(uid) => {
                  setSelectedPublicProfileUid(uid);
                  setView(AppView.PUBLIC_PROFILE);
                }}
                onOpenSearch={() => setView(AppView.SEARCH)}
                onNotify={(msg, tone) => {
                  if (tone === 'error') toast.error(msg);
                  else if (tone === 'info') toast.info(msg);
                  else toast.success(msg);
                }}
              />
            </div>
          </main>
        );

      case AppView.EVENTS:
        return (
          <main id="main-content" className="min-h-screen bg-[#FAF8F5] pb-24">
            <header className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Calendar size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-black text-slate-900 truncate">{t.eventsTitle}</p>
                  <p className="text-[11px] text-slate-500 truncate">Community &amp; City Activities</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setView(AppView.FEED)}
                  className="min-h-[40px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Newspaper size={14} aria-hidden="true" />
                  <span>{t.navFeed}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView(AppView.SEARCH)}
                  aria-label="Global Search"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Search size={16} aria-hidden="true" />
                </button>
              </div>
            </header>
            <div className="max-w-4xl mx-auto p-4">
              <EventsHub
                currentUser={userProfile}
                currentUid={activeUserId}
                circles={circles}
                connections={connections}
                blockedUserIds={userProfile.blockedUserIds || []}
                localEvents={localEvents}
                onLocalEventsChange={setLocalEvents}
                onOpenPublicProfile={(uid) => {
                  setSelectedPublicProfileUid(uid);
                  setView(AppView.PUBLIC_PROFILE);
                }}
                onNotify={(msg, tone) => {
                  if (tone === 'error') toast.error(msg);
                  else if (tone === 'info') toast.info(msg);
                  else toast.success(msg);
                }}
              />
            </div>
          </main>
        );

      case AppView.SEARCH:
        return (
          <main id="main-content" className="min-h-screen bg-[#FAF8F5] pb-24">
            <header className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Search size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-black text-slate-900 truncate">{t.searchTitle}</p>
                  <p className="text-[11px] text-slate-500 truncate">People, Circles, Posts, Events &amp; #Tags</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setView(AppView.FEED)}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  {t.navFeed}
                </button>
                <button
                  type="button"
                  onClick={() => setView(AppView.EVENTS)}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  {t.navEvents}
                </button>
              </div>
            </header>
            <div className="max-w-4xl mx-auto p-4">
              <SearchAndTrendingView
                currentUser={userProfile}
                currentUid={activeUserId}
                localProfiles={visibleMatches}
                localCommunities={circles}
                localPosts={localFeedPosts}
                localEvents={localEvents}
                blockedUserIds={userProfile.blockedUserIds || []}
                mutedUserIds={mutedUserIds}
                followedHashtags={followedHashtags}
                onToggleFollowHashtagLocal={(tag, followed) =>
                  setFollowedHashtags((prev) =>
                    followed ? (prev.includes(tag) ? prev : [...prev, tag]) : prev.filter((t) => t !== tag)
                  )
                }
                onOpenHashtagFeed={(tag) => {
                  setActiveFeedHashtag(tag);
                  setView(AppView.FEED);
                }}
                onOpenPublicProfile={(uid) => {
                  setSelectedPublicProfileUid(uid);
                  setView(AppView.PUBLIC_PROFILE);
                }}
                onOpenVibes={() => setView(AppView.VIBES)}
                onOpenEvents={() => setView(AppView.EVENTS)}
              />
            </div>
          </main>
        );

      case AppView.PUBLIC_PROFILE:
        return (
          <main id="main-content" className="min-h-screen bg-[#FAF8F5] pb-24">
            <div className="max-w-3xl mx-auto p-4">
              <PublicProfileView
                targetUid={selectedPublicProfileUid || activeUserId}
                currentUser={userProfile}
                currentUid={activeUserId}
                knownMatchProfiles={visibleMatches}
                circles={circles}
                activeStories={stories}
                followingIds={following.map((f) => f.followingId)}
                connections={connections}
                mutedUserIds={mutedUserIds}
                blockedUserIds={userProfile.blockedUserIds || []}
                localFeedPosts={localFeedPosts}
                localEvents={localEvents}
                onBack={() => setView(AppView.FEED)}
                onSocialGraphUpdated={() => refreshSocialGraph()}
                onMuteToggleLocal={(uid, muted) =>
                  setMutedUserIds((prev) =>
                    muted ? (prev.includes(uid) ? prev : [...prev, uid]) : prev.filter((id) => id !== uid)
                  )
                }
                onBlockLocal={(uid) => handleBlockUser(uid)}
                onNotify={(msg, tone) => {
                  if (tone === 'error') toast.error(msg);
                  else if (tone === 'info') toast.info(msg);
                  else toast.success(msg);
                }}
              />
            </div>
          </main>
        );

      case AppView.PROFILE_SETUP:
        return (
          <main id="main-content" className="min-h-screen bg-slate-50 pt-8 pb-10">
            <ProfileSetup
              initialProfile={userProfile}
              initialTab={profileSetupTab}
              currentUid={activeUserId}
              connections={connections}
              mutedUserIds={mutedUserIds}
              onSave={(saved) => {
                setProfileSetupTab('DETAILS');
                handleProfileSave(saved);
              }}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenLegal={(tab) => setLegalModalState({ open: true, tab })}
              onUnmuteLocal={(targetId) =>
                setMutedUserIds((prev) => prev.filter((id) => id !== targetId))
              }
              onNotify={(msg, tone) => {
                if (tone === 'error') toast.error(msg);
                else if (tone === 'info') toast.info(msg);
                else toast.success(msg);
              }}
            />
          </main>
        );

      case AppView.DISCOVERY:
        return (
          <main id="main-content" className="min-h-screen bg-slate-100 pb-20">
            <div className="bg-white px-3.5 py-2.5 shadow-sm flex items-center justify-between sticky top-0 z-10 border-b border-slate-100">
              <h1 className="text-xl font-black text-rose-600 flex items-center gap-1.5">
                <Flame size={22} fill="currentColor" /> Pendo
              </h1>
              <div className="flex items-center gap-1.5">
                 {/* Real-Time Notifications Bell */}
                 <button
                    type="button"
                    onClick={() => setIsNotificationModalOpen(true)}
                    className="relative min-w-[40px] min-h-[40px] p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                    title="Real-time Alerts & Web Push"
                    aria-label="Open Notifications"
                 >
                    <Bell size={17} />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                 </button>

                 {/* Mobile Data Saver Toggle */}
                 <button
                    type="button"
                    onClick={handleToggleDataSaver}
                    aria-pressed={Boolean(userProfile.dataSaverEnabled)}
                    className={`min-h-[36px] px-2 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                      userProfile.dataSaverEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                    title="Toggle Mobile Data Saver Mode"
                 >
                    <Gauge size={13} />
                    <span className="hidden sm:inline">{userProfile.dataSaverEnabled ? 'Lite' : 'Data'}</span>
                 </button>

                 {/* Trust Score & Safety Shield Button */}
                 <button
                    type="button"
                    onClick={() => setSafetyModal({ isOpen: true, tab: 'TRUST' })}
                    className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-full font-bold text-[11px] font-mono tabular-nums flex items-center gap-1 shadow-xs transition-all active:scale-95 cursor-pointer"
                    title="Pendo Ngao Trust Score & Date Safety Shield"
                    aria-label={`Pendo Ngao Trust Score ${activeTrustScore}%`}
                 >
                    <ShieldCheck size={13} className="text-emerald-700" aria-hidden="true" />
                    <span>{activeTrustScore}%</span>
                 </button>

                 {/* 100% Free Instant Profile Boost Button */}
                 <button
                    type="button"
                    onClick={() => handleBoost(30 * 60 * 1000)}
                    className={`px-2.5 py-1.5 rounded-full font-black text-[11px] flex items-center gap-1 shadow-xs transition-all active:scale-95 cursor-pointer ${
                      userProfile.boostExpiresAt && userProfile.boostExpiresAt > Date.now()
                        ? 'bg-gradient-to-r from-purple-700 to-rose-700 text-white'
                        : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200'
                    }`}
                    title="Free 30-Minute Profile Boost"
                    aria-label={userProfile.boostExpiresAt && userProfile.boostExpiresAt > Date.now() ? 'Profile Boosted' : 'Free 30-Minute Profile Boost'}
                 >
                    <Zap size={12} aria-hidden="true" className={userProfile.boostExpiresAt && userProfile.boostExpiresAt > Date.now() ? 'text-amber-300' : 'text-purple-700'} />
                    <span>{userProfile.boostExpiresAt && userProfile.boostExpiresAt > Date.now() ? 'Boosted' : 'Free Boost'}</span>
                 </button>

                 {/* PWA Install Button Badge */}
                 <PWAInstallButton variant="badge" />

                 {/* 1-on-1 Voice Call simulation button */}
                 <button
                   type="button"
                   onClick={() => setVoiceCall({ isOpen: true, isIncoming: true, match: matches[0] || null })}
                   className="px-2 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-full font-black text-[11px] hidden sm:flex items-center gap-1 shadow-xs transition-all active:scale-95 cursor-pointer"
                   title="Simulate 1-on-1 Voice Call from Match"
                   aria-label="Start 1-on-1 Voice Call"
                 >
                   <Phone size={12} className="text-emerald-700" aria-hidden="true" />
                   <span>Call</span>
                 </button>

                 <button 
                    type="button"
                    onClick={() => setIsAuntieShoshOpen(true)}
                    className="px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-200 rounded-full font-black text-[11px] flex items-center gap-1 shadow-xs transition-all active:scale-95 cursor-pointer"
                    title="Auntie Shosh's Baraza"
                    aria-label="Open Auntie Shosh's Baraza"
                 >
                    <span aria-hidden="true">👵</span>
                    <span className="hidden sm:inline">Baraza</span>
                 </button>
                 <button 
                    type="button"
                    onClick={() => setView(AppView.VOICE_COACH)}
                    className="p-2 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-full shadow-xs cursor-pointer"
                    title="AI Dating Coach"
                    aria-label="Open AI Dating Coach"
                 >
                    <Mic size={16} aria-hidden="true" />
                 </button>
                 {isVincentAdminUser(authUser) && (
                   <button
                     type="button"
                     onClick={() => {
                       try { window.history.pushState({}, '', '/admin'); } catch {}
                       setView(AppView.ADMIN);
                     }}
                     className="min-h-[36px] px-2.5 py-1 bg-slate-950 hover:bg-slate-800 text-emerald-300 border border-slate-700 rounded-full text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                     title="Vincent Admin Copy & Store Center"
                     aria-label="Open Admin Center"
                   >
                     <Lock size={12} aria-hidden="true" />
                     <span className="hidden sm:inline">Admin</span>
                   </button>
                 )}
                 <button
                   type="button"
                   onClick={() => setIsSettingsOpen(true)}
                   className="min-w-[36px] min-h-[36px] p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                   title="Settings & Privacy"
                   aria-label="Open Settings"
                 >
                   <Settings size={16} aria-hidden="true" />
                 </button>
                 <button
                   type="button"
                   onClick={() => setLegalModalState({ open: true, tab: 'SUPPORT' })}
                   className="min-w-[36px] min-h-[36px] p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full hidden sm:flex items-center justify-center transition-colors cursor-pointer"
                   title="Safety & Support"
                   aria-label="Help and Support"
                 >
                   <LifeBuoy size={16} aria-hidden="true" />
                 </button>
                 <button
                   type="button"
                   onClick={() => setSafetyModal({ isOpen: true, tab: 'TRUST' })}
                   className={`w-8 h-8 rounded-full bg-slate-200 overflow-hidden border border-slate-300 relative cursor-pointer ${userProfile.boostExpiresAt && userProfile.boostExpiresAt > Date.now() ? 'ring-2 ring-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.5)]' : ''}`}
                   title="View Profile & Verification"
                   aria-label="View Profile & Verification"
                 >
                   <SafeAvatar src={userProfile.photoUrl} name={userProfile.name || 'You'} className="w-full h-full object-cover" />
                 </button>
              </div>
            </div>
            {userProfile.accountStatus === 'DEACTIVATED' && (
              <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span className="font-semibold">Your profile is currently paused and hidden from Discovery.</span>
                <button
                  type="button"
                  onClick={handleReactivateAccount}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                >
                  Reactivate Profile
                </button>
              </div>
            )}
            <Discovery 
              userProfile={userProfile}
              matches={visibleMatches}
              hangoutSpots={MOCK_VENUES}
              initialCity={activeSeoRoute && !activeSeoRoute.defaultVibe ? activeSeoRoute.city : (selectedLandingCity !== 'Nairobi' && !activeVibeFilter ? selectedLandingCity : 'All Locations')}
              initialVibe={discoveryVibeOverride || activeVibeFilter || 'All Vibes'}
              likedIds={likedIds}
              hasMoreProfiles={hasMoreProfiles}
              isLoadingProfiles={isLoadingProfiles}
              onLoadMore={() => loadDiscoverableProfiles(false)}
              onLike={handleLike} 
              onUnlike={handleUnlike}
              onPass={handlePass} 
              onBoost={() => handleBoost(30 * 60 * 1000)}
              onOpenSafetyModal={() => setSafetyModal({ isOpen: true, tab: 'TRUST' })}
              onOpenAlikaModal={() => setIsAlikaModalOpen(true)}
              onReportBlockUser={(match) => setReportTarget({ id: match.id, name: match.name })}
              onSaveRecommendationWeights={handleSaveRecommendationWeights}
              onOpenPublicProfile={(uid) => {
                setSelectedPublicProfileUid(uid);
                setView(AppView.PUBLIC_PROFILE);
              }}
            />
          </main>
        );

      case AppView.VIBES:
        return (
          <main id="main-content" className="min-h-screen bg-[#FAF8F5] pb-20">
            <VibeCirclesHub
              userProfile={userProfile}
              isGuestUser={!authUser || Boolean(authUser.isAnonymous)}
              circles={circles}
              joinedCircleIds={joinedCircleIds}
              lastMeetupUpdate={lastMeetupUpdate}
              onSaveQuizResult={handleSaveQuizResult}
              onEnterCircleChat={(groupChatId) => {
                setActiveChatId(groupChatId);
                setView(AppView.CHAT_ROOM);
              }}
              onExploreCircleProfiles={(circleName) => {
                setDiscoveryVibeOverride(circleName);
                setView(AppView.DISCOVERY);
              }}
              onOpenVerification={() => setSafetyModal({ isOpen: true, tab: 'TRUST' })}
              onOpenSafetyCheckin={(venueName) =>
                setSafetyModal({ isOpen: true, tab: 'CHECKIN', defaultVenue: venueName })
              }
              onOpenCreateCircle={() => setView(AppView.GROUP_CREATION)}
              onOpenEvents={() => setView(AppView.EVENTS)}
              onCircleMembershipChanged={(circleId, joined) => {
                setJoinedCircleIds((prev) =>
                  joined ? (prev.includes(circleId) ? prev : [...prev, circleId]) : prev.filter((id) => id !== circleId)
                );
                setCircles((prev) =>
                  prev.map((c) =>
                    c.id === circleId
                      ? { ...c, memberCount: Math.max(0, (c.memberCount || 0) + (joined ? 1 : -1)) }
                      : c
                  )
                );
              }}
            />
          </main>
        );

      case AppView.HANGOUTS:
        return (
           <main id="main-content" className="min-h-screen bg-slate-50 pb-20">
             <HangoutSpots
               venues={MOCK_VENUES}
               onCheckIn={handleCheckInVenue}
               onReserveVenue={(venue) => {
                 handleCheckInVenue(venue);
                 handleSendMessageToChat(venue.id, `🍽️ Free Date Table Invite at ${venue.name} (${venue.location}) — who's free to link up?`);
                 triggerNotification({
                   type: 'CIRCLE',
                   title: `Date Table Invite · ${venue.name}`,
                   body: `Shared a free table invite inside ${venue.name} lounge.`,
                   targetView: AppView.CHAT_ROOM,
                   targetId: venue.id,
                 });
               }}
             />
           </main>
        );

      case AppView.CHAT_LIST:
        return (
          <main id="main-content" className="min-h-screen bg-slate-50 pb-20">
            <div className="bg-white p-4 shadow-sm sticky top-0 z-10 flex items-center justify-between">
              <h1 className="text-2xl font-bold text-slate-900">Matches & Groups</h1>
              <button
                onClick={() => setSafetyModal({ isOpen: true, tab: 'CHECKIN' })}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <ShieldCheck size={14} /> Date Safety Shield
              </button>
            </div>
            <ChatList 
              chats={visibleChats} 
              onSelectChat={handleSelectChat} 
              onCreateGroup={() => setView(AppView.GROUP_CREATION)}
            />
          </main>
        );

      case AppView.GROUP_CREATION:
        return (
          <main id="main-content">
            <GroupCreation 
              onSave={handleGroupCreate} 
              onCancel={() => setView(AppView.CHAT_LIST)} 
            />
          </main>
        );

      case AppView.CHAT_ROOM:
        const baseSession = visibleChats.find(c => c.matchId === activeChatId);
        const activeSession = baseSession
          ? {
              ...baseSession,
              messages: activeRoomMessages !== null ? activeRoomMessages : baseSession.messages,
            }
          : undefined;
        const partnerUid = baseSession?.participants?.find((p) => p !== (authUser?.uid || userProfile.uid));
        const activeMatch = visibleMatches.find(m => m.id === (partnerUid || activeChatId));
        
        if (!activeSession) return <main id="main-content">Error loading chat</main>;
        
        return (
          <main id="main-content" className="h-screen relative z-50">
            <ChatRoom 
              session={activeSession}
              userProfile={userProfile}
              matchProfile={activeMatch}
              groupMembers={activeSessionMembers}
              zawadiHistory={zawadiHistory}
              hasMoreMessages={hasMoreMessages}
              loadingOlderMessages={loadingOlderMessages}
              onLoadOlderMessages={handleLoadOlderMessages}
              onBack={() => setView(AppView.CHAT_LIST)}
              onSendMessage={handleSendMessage}
              onSendZawadi={handleSendZawadi}
              onDeleteMessage={handleDeleteMessage}
              onReactToMessage={handleReactToMessage}
              onUnmatchUser={handleUnmatchUser}
              onBlockUser={(id) => handleBlockUser(partnerUid || id, activeSession.matchName)}
              onOpenReportBlock={(id, name) => setReportTarget({ id: partnerUid || id, name })}
              typingUsers={typingStatus[activeSession.matchId]}
              onOpenSafetyCheckin={(matchName) =>
                setSafetyModal({ isOpen: true, tab: 'CHECKIN', matchName })
              }
              onStartVoiceCall={(match) =>
                setVoiceCall({ isOpen: true, isIncoming: false, match: match || activeMatch || null })
              }
            />
          </main>
        );

      case AppView.VOICE_COACH:
          return (
              <main id="main-content">
                <VoiceCoach onClose={() => setView(AppView.DISCOVERY)} />
              </main>
          );

      case AppView.MEET:
          return (
              <main id="main-content">
                <MeetHub 
                  chats={chats}
                  onBack={() => setView(AppView.DISCOVERY)}
                  onShareLinkInChat={handleShareMeetLinkInChat}
                  userProfile={userProfile}
                />
              </main>
          );

      case AppView.ADMIN:
        if (!isVincentAdminUser(authUser)) {
          return (
            <main id="main-content" className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
              <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
                  <Lock size={22} />
                </div>
                <h1 className="text-lg font-extrabold tracking-tight">Restricted Workspace</h1>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Admin Center is strictly restricted to Vincent Mwangangi&apos;s verified Google account.
                </p>
                <div className="space-y-2">
                  <GoogleAuthButton
                    onClick={async () => {
                      const { firebase } = await loadFirebase();
                      const signed = await firebase.signInWithGoogle();
                      if (signed) {
                        if (!signed.isAnonymous) {
                          safeStorage.setItem('pendo_has_firebase_session', '1');
                        }
                        setAuthUser(signed);
                        if (isVincentAdminUser(signed)) {
                          setView(AppView.ADMIN);
                        }
                      }
                    }}
                    isLoading={isSigningInGoogle}
                    text="Verify Owner Google Account"
                    className="w-full"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      try { window.history.pushState({}, '', '/'); } catch {}
                      setView(AppView.LANDING);
                    }}
                    className="min-h-[42px] w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    Return to Pendo
                  </button>
                </div>
              </div>
            </main>
          );
        }
        return (
          <AdminDashboard
            authUser={authUser}
            onBackToApp={() => {
              try { window.history.pushState({}, '', '/'); } catch {}
              setView(authUser ? AppView.DISCOVERY : AppView.LANDING);
            }}
            onSignOut={async () => {
              try {
                const { firebase } = await loadFirebase();
                await firebase.signOut();
              } catch {}
              safeStorage.removeItem('pendo_has_firebase_session');
              setAuthUser(null);
              try { window.history.pushState({}, '', '/'); } catch {}
              setView(AppView.LANDING);
            }}
          />
        );
    }
  };

  // --- Bottom Navigation (Conditional) ---
  const isSuspendedScreen = Boolean(userProfile.suspended && view !== AppView.LANDING && view !== AppView.ADMIN);
  const showNav =
    !isSuspendedScreen &&
    [
      AppView.DASHBOARD,
      AppView.FEED,
      AppView.DISCOVERY,
      AppView.VIBES,
      AppView.EVENTS,
      AppView.SEARCH,
      AppView.PUBLIC_PROFILE,
      AppView.HANGOUTS,
      AppView.CHAT_LIST,
      AppView.MEET,
    ].includes(view);

  const isWideWorkspaceView = [
    AppView.DISCOVERY,
    AppView.DASHBOARD,
    AppView.FEED,
    AppView.EVENTS,
    AppView.SEARCH,
    AppView.PUBLIC_PROFILE,
    AppView.VIBES,
    AppView.ADMIN,
  ].includes(view);

  return (
    <div className={`${isWideWorkspaceView ? 'max-w-md lg:max-w-5xl xl:max-w-6xl' : 'max-w-md'} mx-auto bg-white min-h-screen shadow-2xl relative overflow-hidden flex flex-col`}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:bg-slate-900 focus:text-white focus:rounded-xl focus:text-xs focus:font-extrabold focus:shadow-xl"
      >
        {t.skipToMain}
      </a>
      {(!isNetworkOnline || isOffline) && (
        <div role="status" className="bg-amber-700 text-white text-[11px] py-1.5 px-4 font-bold text-center z-50 flex items-center justify-center gap-1.5 shrink-0 shadow-sm">
          <WifiOff size={14} className="shrink-0" aria-hidden="true" />
          <span>{t.offlineBanner}</span>
        </div>
      )}
      <div className="flex-1 relative overflow-hidden flex flex-col font-sans">
        <ErrorBoundary sectionName={view}>
          <Suspense fallback={
            <div className="h-screen flex flex-col items-center justify-center bg-white p-6">
              <Loader2 size={32} className="animate-spin text-rose-500 mb-2" />
              <p className="text-xs text-slate-400 font-medium">Loading Pendo...</p>
            </div>
          }>
            {isSuspendedScreen ? (
              <main id="main-content" className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
                <div className="max-w-sm w-full bg-slate-900 border border-rose-500/40 rounded-3xl p-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
                    <Ban size={24} aria-hidden="true" />
                  </div>
                  <h1 className="text-xl font-black">Account Suspended</h1>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Your Pendo profile has been suspended by Trust &amp; Safety moderation and is hidden from Discovery and Messaging.
                  </p>
                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen(true)}
                      className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Submit Suspension Appeal
                    </button>
                    <button
                      type="button"
                      onClick={() => setLegalModalState({ open: true, tab: 'SUPPORT' })}
                      className="w-full min-h-[44px] rounded-xl bg-white text-slate-900 text-xs font-extrabold cursor-pointer"
                    >
                      Contact Pendo Support
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              </main>
            ) : (
              renderContent()
            )}
          </Suspense>
        </ErrorBoundary>
      </div>

      <Suspense fallback={null}>
        {authModalOpen && (
          <AuthModal
            open={authModalOpen}
            initialMode={authModalMode}
            initialResetCode={resetOobCode}
            onClose={() => setAuthModalOpen(false)}
            onGoogleSignIn={() => handleStartApp('google', selectedLandingCity, activeVibeFilter)}
            onAuthSuccess={handleAuthModalSuccess}
            onOpenLegalTab={(tab) => {
              setAuthModalOpen(false);
              setLegalModalState({ open: true, tab });
            }}
          />
        )}

        {isAuntieShoshOpen && (
          <AuntieShosh 
            userProfile={userProfile} 
            onClose={() => setIsAuntieShoshOpen(false)} 
          />
        )}

        {/* Real-Time Match, Zawadi & Meetup Notification Center */}
        {isNotificationModalOpen && (
          <NotificationCenterModal
            isOpen={isNotificationModalOpen}
            onClose={() => setIsNotificationModalOpen(false)}
            userId={activeUserId}
            isGuestUser={!authUser || Boolean(authUser.isAnonymous)}
            notifications={notifications}
            pushPermission={pushPermission}
            wsConnected={wsConnected}
            onRequestPush={requestPushPermission}
            onMarkAllRead={() => markAsRead()}
            onSelectNotification={(item: AppNotification) => {
              markAsRead(item.id);
              if (
                (item.type === 'FOLLOW' ||
                  item.type === 'CONNECTION_REQUEST' ||
                  item.type === 'CONNECTION_ACCEPTED') &&
                item.targetId
              ) {
                setSelectedPublicProfileUid(item.targetId);
                setView(AppView.PUBLIC_PROFILE);
              } else if (item.targetView) {
                setView(item.targetView);
              }
            }}
          />
        )}

        {/* 1-on-1 Voice Call Experience */}
        {voiceCall.isOpen && (
          <VoiceCallModal
            isOpen={voiceCall.isOpen}
            isIncoming={voiceCall.isIncoming}
            match={voiceCall.match}
            currentUser={userProfile}
            onClose={() => setVoiceCall(prev => ({ ...prev, isOpen: false }))}
          />
        )}

        {/* Pendo Ngao Trust Score, Live Selfie Verification & Date Safety Check-In Modal */}
        {safetyModal.isOpen && (
          <SafetyVerificationModal
            isOpen={safetyModal.isOpen}
            onClose={() => setSafetyModal(prev => ({ ...prev, isOpen: false }))}
            initialTab={safetyModal.tab}
            userProfile={userProfile}
            defaultMatchName={safetyModal.matchName}
            defaultVenue={safetyModal.defaultVenue}
            onProfileVerified={handleProfileVerified}
            onShareSafetyBeaconToChat={(beaconText) => {
              if (activeChatId) {
                handleSendMessageToChat(activeChatId, beaconText);
              }
            }}
          />
        )}

        {/* Alika Rafiki Viral WhatsApp Referral & Community Growth Modal */}
        {isAlikaModalOpen && (
          <AlikaRafikiModal
            isOpen={isAlikaModalOpen}
            onClose={() => setIsAlikaModalOpen(false)}
            userName={userProfile.name}
            userCity={userProfile.location}
            onRewardEarned={handleReferralReward}
          />
        )}

        {isSettingsOpen && (
          <SettingsModal
            open={isSettingsOpen}
            userProfile={userProfile}
            isGuestUser={!authUser || Boolean(authUser.isAnonymous)}
            userEmail={authUser?.email || ''}
            emailVerified={Boolean((authUser as any)?.emailVerified)}
            blockedProfiles={blockedProfilesList}
            onClose={() => setIsSettingsOpen(false)}
            onUpdateSettings={handleUpdateSettings}
            onUnblockUser={handleUnblockUser}
            onSignOut={handleSignOut}
            onDeactivateAccount={handleDeactivateAccount}
            onDeleteAccount={handleDeleteAccount}
            onOpenLegalTab={(tab) => {
              setIsSettingsOpen(false);
              setLegalModalState({ open: true, tab });
            }}
          />
        )}

        {legalModalState.open && (
          <LegalSupportModal
            open={legalModalState.open}
            initialTab={legalModalState.tab}
            userId={activeUserId}
            userEmail={authUser?.email || ''}
            onClose={() => setLegalModalState((prev) => ({ ...prev, open: false }))}
            onSubmitTicket={handlePersistSupportTicket}
          />
        )}

        {reportTarget && (
          <ReportBlockModal
            open={Boolean(reportTarget)}
            targetUserId={reportTarget.id}
            targetUserName={reportTarget.name}
            onClose={() => setReportTarget(null)}
            onSubmitReportAndBlock={handleSubmitReportAndBlock}
          />
        )}

        {isPendoAiOpen && (
          <PendoAiAssistant
            open={isPendoAiOpen}
            onClose={() => setIsPendoAiOpen(false)}
            userProfile={userProfile}
            isGuestUser={!authUser || Boolean(authUser.isAnonymous)}
            userId={activeUserId}
            onNavigateProfile={() => setView(AppView.PROFILE_SETUP)}
            onNavigateCircles={() => setView(AppView.VIBES)}
            onOpenVerification={() => setSafetyModal({ isOpen: true, tab: 'TRUST' })}
            onOpenAuth={() => {
              setAuthModalMode('SIGN_IN');
              setAuthModalOpen(true);
            }}
          />
        )}
        {isConnectionsModalOpen && (
          <ConnectionsModal
            open={isConnectionsModalOpen}
            currentUid={activeUserId}
            currentUserName={userProfile.name || 'Member'}
            followers={followers}
            following={following}
            connections={connections}
            onClose={() => setIsConnectionsModalOpen(false)}
            onOpenPublicProfile={(uid) => {
              setSelectedPublicProfileUid(uid);
              setView(AppView.PUBLIC_PROFILE);
            }}
            onSocialGraphUpdated={() => refreshSocialGraph()}
          />
        )}

        {isCreateMenuOpen && (
          <div
            className="fixed inset-0 z-[170] bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Create and Explore Pendo"
            onClick={() => setIsCreateMenuOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">Create &amp; Explore</h2>
                <button
                  type="button"
                  onClick={() => setIsCreateMenuOpen(false)}
                  aria-label="Close Create Menu"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    setView(AppView.FEED);
                  }}
                  className="min-h-[52px] p-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-left flex items-center gap-2.5 cursor-pointer"
                >
                  <Newspaper size={18} className="text-rose-600 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">New Post / Story</p>
                    <p className="text-[10px] text-slate-600">Share to Social Feed</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    setView(AppView.EVENTS);
                  }}
                  className="min-h-[52px] p-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-left flex items-center gap-2.5 cursor-pointer"
                >
                  <Calendar size={18} className="text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">{t.navEvents}</p>
                    <p className="text-[10px] text-slate-600">Host or RSVP activity</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    setProfileSetupTab('ALBUMS');
                    setView(AppView.PROFILE_SETUP);
                  }}
                  className="min-h-[52px] p-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-left flex items-center gap-2.5 cursor-pointer"
                >
                  <ImageIcon size={18} className="text-amber-600 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">{t.albumsTitle}</p>
                    <p className="text-[10px] text-slate-600">Organize photo albums</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    setView(AppView.SEARCH);
                  }}
                  className="min-h-[52px] p-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-left flex items-center gap-2.5 cursor-pointer"
                >
                  <Search size={18} className="text-indigo-600 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">{t.navSearch}</p>
                    <p className="text-[10px] text-slate-600">Trending &amp; members</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    setView(AppView.HANGOUTS);
                  }}
                  className="min-h-[48px] p-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-left flex items-center gap-2 cursor-pointer"
                >
                  <MapPin size={16} className="text-slate-700 shrink-0" />
                  <span className="text-xs font-bold text-slate-900">Hangout Spots</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    setView(AppView.MEET);
                  }}
                  className="min-h-[48px] p-3 rounded-2xl bg-purple-50 hover:bg-purple-100 text-left flex items-center gap-2 cursor-pointer"
                >
                  <Video size={16} className="text-purple-700 shrink-0" />
                  <span className="text-xs font-bold text-purple-900">Video Date Hub</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </Suspense>

      {showNav && (
        <button
          type="button"
          onClick={() => setIsPendoAiOpen(true)}
          aria-label="Open Pendo AI Assistant"
          title="Ask Pendo AI (English · Kiswahili · Sheng)"
          className="fixed bottom-20 right-4 z-40 min-h-[44px] px-3.5 py-2.5 rounded-full bg-slate-950 hover:bg-rose-600 text-white shadow-xl border border-slate-700 flex items-center gap-2 text-xs font-extrabold transition-colors cursor-pointer"
        >
          <Bot size={16} aria-hidden="true" />
          <span className="hidden sm:inline">Pendo AI</span>
        </button>
      )}

      {showNav && (
        <nav
          aria-label="Primary App Navigation"
          className={`fixed bottom-0 left-1/2 -translate-x-1/2 w-full ${isWideWorkspaceView ? 'max-w-md lg:max-w-5xl xl:max-w-6xl' : 'max-w-md'} bg-white border-t border-slate-100 z-40 pb-3 pt-2 px-1 overflow-x-hidden`}
        >
          <div className="max-w-lg mx-auto flex justify-around items-center">
            <button
              type="button"
              onClick={() => setView(AppView.DASHBOARD)}
              className={`min-h-[44px] min-w-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${view === AppView.DASHBOARD ? 'text-rose-700' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <LayoutDashboard size={19} aria-hidden="true" />
              <span className="text-[10px] font-semibold whitespace-nowrap">{t.navHome}</span>
            </button>

            <button
              type="button"
              onClick={() => setView(AppView.DISCOVERY)}
              className={`min-h-[44px] min-w-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${view === AppView.DISCOVERY ? 'text-rose-700' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <Heart size={19} fill={view === AppView.DISCOVERY ? 'currentColor' : 'none'} aria-hidden="true" />
              <span className="text-[10px] font-semibold whitespace-nowrap">{t.navDiscover}</span>
            </button>

            <button
              type="button"
              onClick={() => setView(AppView.FEED)}
              className={`min-h-[44px] min-w-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${view === AppView.FEED ? 'text-rose-700' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <Newspaper size={19} aria-hidden="true" />
              <span className="text-[10px] font-semibold whitespace-nowrap">{t.navFeed}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCreateMenuOpen(true)}
              aria-label="Create and Explore"
              className="min-h-[44px] min-w-[44px] px-1 flex flex-col items-center justify-center gap-0.5 text-rose-600 hover:text-rose-700 cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm">
                <Plus size={18} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setView(AppView.VIBES)}
              className={`min-h-[44px] min-w-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${view === AppView.VIBES ? 'text-rose-700' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <Users size={19} aria-hidden="true" />
              <span className="text-[10px] font-semibold whitespace-nowrap">{t.navVibes}</span>
            </button>

            <button
              type="button"
              onClick={() => setView(AppView.CHAT_LIST)}
              className={`relative min-h-[44px] min-w-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${view === AppView.CHAT_LIST ? 'text-rose-700' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <MessageCircle size={19} fill={view === AppView.CHAT_LIST ? 'currentColor' : 'none'} aria-hidden="true" />
              <span className="text-[10px] font-semibold whitespace-nowrap">{t.navChats}</span>
              {chats.some(c => c.unreadCount > 0) && (
                <span aria-hidden="true" className="absolute top-1.5 right-2.5 w-2 h-2 bg-rose-600 rounded-full"></span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileSetupTab('DETAILS');
                setView(AppView.PROFILE_SETUP);
              }}
              className="min-h-[44px] min-w-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <UserIcon size={19} aria-hidden="true" />
              <span className="text-[10px] font-semibold whitespace-nowrap">{t.navProfile}</span>
            </button>
          </div>
        </nav>
      )}

      {/* PWA Update Banner & Global Auth Status Notifications */}
      <PwaUpdateBanner />
      <AuthNotification />
    </div>
  );
};

export default App;