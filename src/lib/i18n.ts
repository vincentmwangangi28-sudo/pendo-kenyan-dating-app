import type { AppLanguage } from '../../types';

export interface LanguageOption {
  code: AppLanguage;
  label: string;
  shortLabel: string;
  intlLocale: string;
  htmlLang: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: 'en',
    label: 'English',
    shortLabel: 'EN',
    intlLocale: 'en-GB',
    htmlLang: 'en',
  },
  {
    code: 'sw',
    label: 'Kiswahili',
    shortLabel: 'SW',
    intlLocale: 'sw-KE',
    htmlLang: 'sw',
  },
  {
    code: 'sheng',
    label: 'Sheng',
    shortLabel: 'SHG',
    intlLocale: 'en-KE',
    htmlLang: 'en-KE',
  },
];

export const LANGUAGE_STORAGE_KEY = 'pendo_lang_v1';

export interface TranslationDictionary {
  skipToMain: string;
  brandSubtitle: string;
  navDiscover: string;
  navHome: string;
  navFeed: string;
  navVibes: string;
  navEvents: string;
  navSearch: string;
  navChats: string;
  navProfile: string;
  navAdmin: string;
  socialFeedTitle: string;
  storiesTitle: string;
  eventsTitle: string;
  albumsTitle: string;
  searchTitle: string;
  followLabel: string;
  followingLabel: string;
  connectLabel: string;
  heroTitleStart: string;
  heroTitleAccent: string;
  heroSubtitle: string;
  heroCtaPrimary: string;
  heroCtaGuest: string;
  heroTrustBadge: string;
  dashboardWelcome: string;
  dashboardSubtitle: string;
  dashboardProfileStrength: string;
  dashboardVerificationStatus: string;
  dashboardVerifiedAdult: string;
  dashboardUnverified: string;
  dashboardQuickActions: string;
  dashboardSuggestedConnections: string;
  dashboardRecentNotifications: string;
  dashboardCommunityUpdates: string;
  dashboardSafetyShortcuts: string;
  discoveryTitle: string;
  discoverySearchPlaceholder: string;
  discoveryCountryLabel: string;
  discoveryCityLabel: string;
  discoveryAllCountries: string;
  discoveryAllLocations: string;
  discoveryIntentLabel: string;
  discoveryLanguageLabel: string;
  discoveryVerifiedOnly: string;
  discoveryNoResultsTitle: string;
  discoveryNoResultsBody: string;
  discoveryResetFilters: string;
  profileTitle: string;
  profileSubtitle: string;
  profilePreviewBtn: string;
  profilePreviewTitle: string;
  profilePromptsTitle: string;
  profilePromptsSubtitle: string;
  profileSaveBtn: string;
  settingsTitle: string;
  settingsLanguageLabel: string;
  settingsReminderFrequency: string;
  settingsBlockedUsers: string;
  settingsAccountLifecycle: string;
  notificationsTitle: string;
  notificationsEmpty: string;
  notificationsMarkAllRead: string;
  notificationsFrequencyLabel: string;
  offlineBanner: string;
  pwaUpdateTitle: string;
  pwaUpdateBody: string;
  pwaUpdateAction: string;
  pwaDismiss: string;
  errorBoundaryTitle: string;
  errorBoundaryBody: string;
  errorBoundaryRetry: string;
  guidelinesTab: string;
  privacyTab: string;
  termsTab: string;
  safetyTab: string;
  helpTab: string;
  closeLabel: string;
  saveChanges: string;
  reminderInstant: string;
  reminderDaily: string;
  reminderWeekly: string;
  reminderOff: string;
  networkTimeoutError: string;
  networkOfflineError: string;
}

export const TRANSLATIONS: Record<AppLanguage, TranslationDictionary> = {
  en: {
    skipToMain: 'Skip to main content',
    brandSubtitle: 'Verified 18+ Global Social & Matchmaking Platform',
    navDiscover: 'Discover',
    navHome: 'Home',
    navFeed: 'Feed',
    navVibes: 'Vibes',
    navEvents: 'Events',
    navSearch: 'Search',
    navChats: 'Chats',
    navProfile: 'Profile',
    navAdmin: 'Admin',
    socialFeedTitle: 'Social Feed',
    storiesTitle: 'Stories',
    eventsTitle: 'Events & Activities',
    albumsTitle: 'Photo Albums',
    searchTitle: 'Search & Trending',
    followLabel: 'Follow',
    followingLabel: 'Following',
    connectLabel: 'Connect',
    heroTitleStart: 'Authentic Connections,',
    heroTitleAccent: 'Verified & Global.',
    heroSubtitle:
      'Meet verified 18+ adults in Kenya and across the globe. Safe onboarding, intentional matchmaking, and respectful community circles — 100% free.',
    heroCtaPrimary: 'Get Started Free',
    heroCtaGuest: 'Preview as Guest',
    heroTrustBadge: 'Strict 18+ Verification • Private Data Isolation • Global Circles',
    dashboardWelcome: 'Welcome back',
    dashboardSubtitle: 'Your live connections, community momentum, and safety summary.',
    dashboardProfileStrength: 'Profile Completeness',
    dashboardVerificationStatus: 'Verification & Trust',
    dashboardVerifiedAdult: '18+ Verified Member',
    dashboardUnverified: 'Complete 18+ Verification',
    dashboardQuickActions: 'Next Recommended Steps',
    dashboardSuggestedConnections: 'Suggested Connections',
    dashboardRecentNotifications: 'Recent Activity',
    dashboardCommunityUpdates: 'Active Circles',
    dashboardSafetyShortcuts: 'Safety & Privacy Shortcuts',
    discoveryTitle: 'Discover Verified Adults',
    discoverySearchPlaceholder: 'Search by name, bio, city, country, or interest...',
    discoveryCountryLabel: 'Country',
    discoveryCityLabel: 'City / Region',
    discoveryAllCountries: 'All Countries',
    discoveryAllLocations: 'All Locations',
    discoveryIntentLabel: 'Connection Intent',
    discoveryLanguageLabel: 'Language',
    discoveryVerifiedOnly: 'Verified Adults Only',
    discoveryNoResultsTitle: 'No matching profiles found right now',
    discoveryNoResultsBody:
      'Try widening your country, city, or interest filters to explore more verified adults.',
    discoveryResetFilters: 'Reset Discovery Filters',
    profileTitle: 'Your Pendo Profile',
    profileSubtitle: 'Shape your public presence while keeping verification records private.',
    profilePreviewBtn: 'Preview Profile',
    profilePreviewTitle: 'Public Profile Preview',
    profilePromptsTitle: 'Profile Prompts',
    profilePromptsSubtitle: 'Add up to 3 thoughtful conversation starters (optional).',
    profileSaveBtn: 'Save & Start Matching',
    settingsTitle: 'Account & Privacy Settings',
    settingsLanguageLabel: 'Preferred Language',
    settingsReminderFrequency: 'Email / Activity Reminder Frequency',
    settingsBlockedUsers: 'Blocked Accounts',
    settingsAccountLifecycle: 'Account Lifecycle',
    notificationsTitle: 'Notifications',
    notificationsEmpty: 'You are all caught up. Real matches and replies will appear here.',
    notificationsMarkAllRead: 'Mark all as read',
    notificationsFrequencyLabel: 'Reminder Cadence',
    offlineBanner: 'You appear to be offline. Cached views stay visible while live sync waits.',
    pwaUpdateTitle: 'A fresh version of Pendo is ready',
    pwaUpdateBody: 'Reload to get the latest accessibility, safety, and global discovery updates.',
    pwaUpdateAction: 'Update Now',
    pwaDismiss: 'Later',
    errorBoundaryTitle: 'Something unexpected interrupted this view',
    errorBoundaryBody:
      'Your profile and session remain safe. Reload this section or return home.',
    errorBoundaryRetry: 'Reload Section',
    guidelinesTab: 'Guidelines',
    privacyTab: 'Privacy Policy',
    termsTab: 'Terms of Use',
    safetyTab: 'Safety Center',
    helpTab: 'Help & Support',
    closeLabel: 'Close',
    saveChanges: 'Save Changes',
    reminderInstant: 'Instant alerts',
    reminderDaily: 'Daily digest',
    reminderWeekly: 'Weekly digest',
    reminderOff: 'Paused (in-app only)',
    networkTimeoutError: 'The request timed out. Please check your connection and try again.',
    networkOfflineError: 'You are currently offline. Reconnect to sync changes with Pendo.',
  },
  sw: {
    skipToMain: 'Ruka hadi maudhui makuu',
    brandSubtitle: 'Jukwaa la Kijamii na Uhusiano kwa Watu Wazima 18+',
    navDiscover: 'Gundua',
    navHome: 'Nyumbani',
    navFeed: 'Mlisho',
    navVibes: 'Vikundi',
    navEvents: 'Matukio',
    navSearch: 'Tafuta',
    navChats: 'Gumzo',
    navProfile: 'Wasifu',
    navAdmin: 'Usimamizi',
    socialFeedTitle: 'Mlisho wa Kijamii',
    storiesTitle: 'Hadithi',
    eventsTitle: 'Matukio na Shughuli',
    albumsTitle: 'Albamu za Picha',
    searchTitle: 'Tafuta na Zinazovuma',
    followLabel: 'Fuata',
    followingLabel: 'Unafuata',
    connectLabel: 'Unganisha',
    heroTitleStart: 'Miunganisho ya Kweli,',
    heroTitleAccent: 'Iliyothibitishwa Duniani.',
    heroSubtitle:
      'Kutana na watu wazima 18+ waliothibitishwa Kenya na kote ulimwenguni. Usajili salama, mahusiano yenye nia njema, na vikundi vya heshima — bure kabisa.',
    heroCtaPrimary: 'Anza Bure',
    heroCtaGuest: 'Tazama kama Mgeni',
    heroTrustBadge: 'Uthibitisho Mkali wa 18+ • Faragha Iliyolindwa • Jamii za Kimataifa',
    dashboardWelcome: 'Karibu tena',
    dashboardSubtitle: 'Muhtasari wa miunganisho yako, vikundi, na hali ya usalama.',
    dashboardProfileStrength: 'Ukamilifu wa Wasifu',
    dashboardVerificationStatus: 'Uthibitisho na Uaminifu',
    dashboardVerifiedAdult: 'Mwanachama Aliyethibitishwa 18+',
    dashboardUnverified: 'Kamilisha Uthibitisho wa 18+',
    dashboardQuickActions: 'Hatua Zinazopendekezwa',
    dashboardSuggestedConnections: 'Mapendekezo ya Watu',
    dashboardRecentNotifications: 'Shughuli za Hivi Punde',
    dashboardCommunityUpdates: 'Vikundi Vilivyo Hai',
    dashboardSafetyShortcuts: 'Njia za Haraka za Usalama',
    discoveryTitle: 'Gundua Watu Wazima Waliothibitishwa',
    discoverySearchPlaceholder: 'Tafuta kwa jina, mji, nchi, au mambo unayopenda...',
    discoveryCountryLabel: 'Nchi',
    discoveryCityLabel: 'Mji / Eneo',
    discoveryAllCountries: 'Nchi Zote',
    discoveryAllLocations: 'Maeneo Yote',
    discoveryIntentLabel: 'Lengo la Muunganisho',
    discoveryLanguageLabel: 'Lugha',
    discoveryVerifiedOnly: 'Waliothibitishwa Pekee',
    discoveryNoResultsTitle: 'Hakuna wasifu unaolingana kwa sasa',
    discoveryNoResultsBody:
      'Panua chaguo zako za nchi, mji, au mapendeleo ili kuona watu zaidi.',
    discoveryResetFilters: 'Rejesha Vichujio',
    profileTitle: 'Wasifu Wako wa Pendo',
    profileSubtitle: 'Boresha wasifu wako wa umma huku nyaraka za uthibitisho zikibaki siri.',
    profilePreviewBtn: 'Hakiki Wasifu',
    profilePreviewTitle: 'Muonekano wa Wasifu kwa Umma',
    profilePromptsTitle: 'Maswali ya Wasifu',
    profilePromptsSubtitle: 'Ongeza hadi majibu 3 mafupi ya kuanzisha mazungumzo.',
    profileSaveBtn: 'Hifadhi na Anza Kulinganisha',
    settingsTitle: 'Mipangilio ya Akaunti na Faragha',
    settingsLanguageLabel: 'Lugha Unayopendelea',
    settingsReminderFrequency: 'Kiwango cha Vikumbusho',
    settingsBlockedUsers: 'Akaunti Zilizozuiwa',
    settingsAccountLifecycle: 'Usimamizi wa Akaunti',
    notificationsTitle: 'Arifa',
    notificationsEmpty: 'Huna arifa mpya. Miunganisho na ujumbe halisi utaonekana hapa.',
    notificationsMarkAllRead: 'Weka zote kama zimesomwa',
    notificationsFrequencyLabel: 'Ratiba ya Vikumbusho',
    offlineBanner: 'Huna intaneti kwa sasa. Kurasa zilizohifadhiwa zitaendelea kuonekana.',
    pwaUpdateTitle: 'Toleo jipya la Pendo liko tayari',
    pwaUpdateBody: 'Pakia upya ili kupata maboresho ya usalama na ugunduzi wa kimataifa.',
    pwaUpdateAction: 'Sasisha Sasa',
    pwaDismiss: 'Baadaye',
    errorBoundaryTitle: 'Hitilafu isiyotarajiwa imetokea',
    errorBoundaryBody:
      'Wasifu na kipindi chako viko salama. Pakia upya sehemu hii au rudi nyumbani.',
    errorBoundaryRetry: 'Pakia Upya',
    guidelinesTab: 'Miongozo',
    privacyTab: 'Faragha',
    termsTab: 'Masharti',
    safetyTab: 'Usalama',
    helpTab: 'Msaada',
    closeLabel: 'Funga',
    saveChanges: 'Hifadhi Mabadiliko',
    reminderInstant: 'Arifa za papo hapo',
    reminderDaily: 'Muhtasari wa kila siku',
    reminderWeekly: 'Muhtasari wa kila wiki',
    reminderOff: 'Imezimwa (ndani ya programu pekee)',
    networkTimeoutError: 'Ombi limechukua muda mrefu. Tafadhali jaribu tena.',
    networkOfflineError: 'Huna mtandao kwa sasa. Unganisha tena kuhifadhi mabadiliko.',
  },
  sheng: {
    skipToMain: 'Ruka hadi main content',
    brandSubtitle: 'Platform ya 18+ ya Vibe za Ukweli na Matchmaking Global',
    navDiscover: 'Discover',
    navHome: 'Mtaa',
    navFeed: 'Feed',
    navVibes: 'Vibes',
    navEvents: 'Events',
    navSearch: 'Saka',
    navChats: 'Chats',
    navProfile: 'Profile',
    navAdmin: 'Admin',
    socialFeedTitle: 'Feed ya Mtaa',
    storiesTitle: 'Stories',
    eventsTitle: 'Events & Form',
    albumsTitle: 'Photo Albums',
    searchTitle: 'Saka & Trending',
    followLabel: 'Follow',
    followingLabel: 'Una-follow',
    connectLabel: 'Connect',
    heroTitleStart: 'Form za Ukweli,',
    heroTitleAccent: 'Verified & Global.',
    heroSubtitle:
      'Patana na watu wa 18+ waliothibitishwa Kenya na diaspora yote. Safety iko locked, vibes ni legit, na circles ziko radar — 100% free.',
    heroCtaPrimary: 'Anza Bure Sasa',
    heroCtaGuest: 'Cheki kama Guest',
    heroTrustBadge: 'Strict 18+ Verification • Data Zako Ziko Private • Circles Global',
    dashboardWelcome: 'Sasa',
    dashboardSubtitle: 'Cheki matches zako, circles zilizo moto, na status ya safety.',
    dashboardProfileStrength: 'Nguvu ya Profile',
    dashboardVerificationStatus: 'Status ya Verification',
    dashboardVerifiedAdult: 'Verified 18+ Member',
    dashboardUnverified: 'Maliza Verification ya 18+',
    dashboardQuickActions: 'Steps Zinazofuata',
    dashboardSuggestedConnections: 'Watu Wanakufaa',
    dashboardRecentNotifications: 'Updates za Hivi Karibuni',
    dashboardCommunityUpdates: 'Circles Ziko Active',
    dashboardSafetyShortcuts: 'Shortcuts za Safety',
    discoveryTitle: 'Discover Watu Verified (18+)',
    discoverySearchPlaceholder: 'Saka kwa jina, mtaa, country, ama hobby...',
    discoveryCountryLabel: 'Nchi',
    discoveryCityLabel: 'Mtaa / Mji',
    discoveryAllCountries: 'Nchi Zote',
    discoveryAllLocations: 'Mitaa Zote',
    discoveryIntentLabel: 'Form / Intent',
    discoveryLanguageLabel: 'Lugha',
    discoveryVerifiedOnly: 'Verified Pekee',
    discoveryNoResultsTitle: 'Hakuna matches zimepatikana na filters hizi',
    discoveryNoResultsBody:
      'Jaribu kutanua nchi, mtaa, ama vibes filters uone watu wengine verified.',
    discoveryResetFilters: 'Reset Filters',
    profileTitle: 'Profile Yako ya Pendo',
    profileSubtitle: 'Piga polish profile yako — ID na docs zako zinabaki private kabisa.',
    profilePreviewBtn: 'Cheki Preview',
    profilePreviewTitle: 'Vile Watu Wanaona Profile Yako',
    profilePromptsTitle: 'Prompts za Ku-break Ice',
    profilePromptsSubtitle: 'Weka hadi majibu 3 fresh za kufanya chats zianze smooth.',
    profileSaveBtn: 'Save & Anza Ku-match',
    settingsTitle: 'Settings za Account & Privacy',
    settingsLanguageLabel: 'Lugha ya App',
    settingsReminderFrequency: 'Vile Unapata Reminders',
    settingsBlockedUsers: 'Watu Ume-block',
    settingsAccountLifecycle: 'Controls za Account',
    notificationsTitle: 'Notifications',
    notificationsEmpty: 'Hakuna alert mpya bado. Matches na chats zita-drop hapa.',
    notificationsMarkAllRead: 'Mark zote kama read',
    notificationsFrequencyLabel: 'Speed ya Reminders',
    offlineBanner: 'Network imepotea kiasi. Views zime-save bado ziko hapa.',
    pwaUpdateTitle: 'Update mpya ya Pendo iko ready',
    pwaUpdateBody: 'Reload upate upgrades za safety, speed, na global discovery.',
    pwaUpdateAction: 'Update Sasa',
    pwaDismiss: 'Baadaye',
    errorBoundaryTitle: 'Kitu kidogo kime-hang kwa hii section',
    errorBoundaryBody:
      'Usijali, profile na data zako ziko safe. Reload hii part ama rudi home.',
    errorBoundaryRetry: 'Reload Section',
    guidelinesTab: 'Rules za Mtaa',
    privacyTab: 'Privacy Policy',
    termsTab: 'Terms',
    safetyTab: 'Safety Center',
    helpTab: 'Usaidizi',
    closeLabel: 'Funga',
    saveChanges: 'Save Mabadiliko',
    reminderInstant: 'Papo hapo',
    reminderDaily: 'Mara moja kwa siku',
    reminderWeekly: 'Mara moja kwa wiki',
    reminderOff: 'Zima email (app pekee)',
    networkTimeoutError: 'Network imekuwa slow sana. Jaribu tena.',
    networkOfflineError: 'Huna network sasa hivi. Rudi online ndio u-save.',
  },
};

export function getTranslation(lang: AppLanguage): TranslationDictionary {
  return TRANSLATIONS[lang] || TRANSLATIONS.en;
}

export function getLanguageMeta(lang: AppLanguage): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang) || SUPPORTED_LANGUAGES[0];
}

export function resolveInitialLanguage(explicit?: AppLanguage | null): AppLanguage {
  if (explicit && (explicit === 'en' || explicit === 'sw' || explicit === 'sheng')) {
    return explicit;
  }
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved === 'en' || saved === 'sw' || saved === 'sheng') {
        return saved;
      }
    } catch {
      // Ignore storage access restrictions
    }
  }
  return 'en';
}

export function formatLocaleDate(
  input: Date | string | number,
  lang: AppLanguage = 'en',
  options?: Intl.DateTimeFormatOptions
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  const meta = getLanguageMeta(lang);
  try {
    return new Intl.DateTimeFormat(meta.intlLocale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      ...options,
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function formatLocaleTime(
  input: Date | string | number,
  lang: AppLanguage = 'en'
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  const meta = getLanguageMeta(lang);
  try {
    return new Intl.DateTimeFormat(meta.intlLocale, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

export function formatLocaleNumber(value: number, lang: AppLanguage = 'en'): string {
  const meta = getLanguageMeta(lang);
  try {
    return new Intl.NumberFormat(meta.intlLocale).format(value);
  } catch {
    return String(value);
  }
}
