export interface SeoRouteConfig {
  path: string;
  city: string;
  label: string;
  h1: string;
  heroSubtitle: string;
  title: string;
  description: string;
  keywords: string;
  badge: string;
  priority: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly';
  openModal?: 'ALIKA' | 'AUNTIE_SHOSH';
  openView?: 'VIBES';
  defaultVibe?: string;
}

export const KENYAN_VIBE_CIRCLES = [
  'All Vibes',
  'Kilimani Mums',
  'Mama wa Harrier',
  'Ben 10',
  'Wababa',
  'Soft Life',
  'Sherehe Crew',
  'Serious & Marriage'
] as const;

export const SITE_ORIGIN = 'https://www.pendo.website';
export const SITEMAP_LASTMOD = '2026-12-12';
export const CONTENT_PUBLISHED_DATE = '2026-01-15';

export const LEGACY_REDIRECT_MAP: Record<string, string> = {
  '/home': '/',
  '/index.html': '/',
  '/nairobi': '/nairobi-dating',
  '/westlands': '/westlands-kilimani-karen-dating',
  '/karen': '/westlands-kilimani-karen-dating',
  '/lavington': '/westlands-kilimani-karen-dating',
  '/mombasa': '/mombasa-dating',
  '/kisumu': '/kisumu-dating',
  '/nakuru': '/nakuru-dating',
  '/eldoret': '/eldoret-dating',
  '/kakamega': '/western-kenya-kakamega-bungoma-dating',
  '/bungoma': '/western-kenya-kakamega-bungoma-dating',
  '/kitale': '/western-kenya-kakamega-bungoma-dating',
  '/thika': '/thika-dating',
  '/diani': '/diani-dating',
  '/naivasha': '/naivasha-dating',
  '/nanyuki': '/nanyuki-dating',
  '/nyeri': '/nyeri-dating',
  '/machakos': '/machakos-dating',
  '/lamu': '/swahili-coast-lamu-malindi-dating',
  '/malindi': '/swahili-coast-lamu-malindi-dating',
  '/watamu': '/swahili-coast-lamu-malindi-dating',
  '/diaspora': '/kenyan-diaspora',
  '/kilimani': '/kilimani-mums',
  '/ben10': '/ben10-dating-kenya',
  '/ben-10': '/ben10-dating-kenya',
  '/wababa': '/wababa-soft-life-kenya',
  '/soft-life': '/wababa-soft-life-kenya',
  '/campus': '/campus-dating-kenya',
  '/christian': '/christian-dating-kenya',
  '/muslim': '/muslim-dating-kenya',
  '/halal': '/muslim-dating-kenya',
  '/marriage': '/serious-relationships-kenya',
  '/serious-dating': '/serious-relationships-kenya',
  '/single-parents': '/single-parents-dating-kenya',
  '/single-mums': '/single-parents-dating-kenya',
  '/professionals': '/kenyan-professional-singles',
  '/dating-tips': '/online-dating-tips-kenya',
  '/whatsapp-groups': '/whatsapp-dating-groups-kenya-alternative',
  '/mpesa': '/free-dating-kenya',
  '/pricing': '/free-dating-kenya',
  '/plans': '/free-dating-kenya',
  '/subscribe': '/free-dating-kenya',
  '/premium': '/free-dating-kenya',
  '/vip': '/free-dating-kenya',
  '/free': '/free-dating-kenya',
  '/tinder-alternative': '/tinder-bumble-alternative-kenya',
  '/bumble-alternative': '/tinder-bumble-alternative-kenya',
  '/badoo-kenya': '/tinder-bumble-alternative-kenya',
  '/safety': '/dating-safety-kenya',
  '/trust': '/dating-safety-kenya',
  '/ngao': '/dating-safety-kenya',
  '/verify': '/dating-safety-kenya',
  '/stats': '/kenya-dating-statistics',
  '/statistics': '/kenya-dating-statistics',
  '/report': '/kenya-dating-statistics',
  '/over-30': '/mature-dating-over-30-kenya',
  '/mature-dating': '/mature-dating-over-30-kenya',
  '/sitemap': '/sitemap.xml',
};

export const SEO_ROUTES: SeoRouteConfig[] = [
  {
    path: '/nairobi-dating',
    city: 'Nairobi',
    label: 'Nairobi Singles',
    h1: 'Nairobi Dating — Meet 6,840+ Verified Singles',
    heroSubtitle: 'Connect 100% free with verified singles in Westlands, Kilimani, Lavington, and Karen with Virtual Zawadi, Voice Lounges & Live Date Safety Check-In.',
    title: 'Nairobi Dating App | Verified Nairobi Singles — Pendo',
    description: 'Meet 6,840+ verified Nairobi singles in Westlands, Kilimani, and Karen 100% free. Enjoy safe coffee dates, voice lounges, and Virtual Zawadi on Pendo.',
    keywords: 'Nairobi dating app, Nairobi singles, Westlands dating, Kilimani singles, Pendo Nairobi',
    badge: '6,840+ Active in Nairobi',
    priority: '0.95',
    changefreq: 'daily'
  },
  {
    path: '/mombasa-dating',
    city: 'Mombasa',
    label: 'Mombasa Singles',
    h1: 'Mombasa Dating — Meet 2,410+ Coastal Singles',
    heroSubtitle: 'Discover authentic coastal romance in Nyali, Bamburi, Kizingo, and Old Town with verified profiles and safe beachside date spots.',
    title: 'Mombasa Dating App | Verified Coastal Singles — Pendo',
    description: 'Connect with 2,410+ verified singles in Mombasa, Nyali, Bamburi, and Kizingo. Experience Swahili romance and safe coastal dates on Pendo.',
    keywords: 'Mombasa dating app, Mombasa singles, Nyali dating, Coast Kenya dating, Pendo Mombasa',
    badge: '2,410+ Active in Mombasa',
    priority: '0.95',
    changefreq: 'daily'
  },
  {
    path: '/kisumu-dating',
    city: 'Kisumu',
    label: 'Kisumu Singles',
    h1: 'Kisumu Dating — Meet 1,590+ Lakeside Singles',
    heroSubtitle: 'Connect with verified singles in Milimani, Mega City, and Dunga Hill for lakeside sunset dates, voice lounges, and serious relationships.',
    title: 'Kisumu Dating App | Lakeside Singles in Kenya — Pendo',
    description: 'Discover 1,590+ verified singles in Kisumu, Milimani, and Dunga Hill. Connect for lakeside dates, voice lounges, and real relationships on Pendo.',
    keywords: 'Kisumu dating app, Kisumu singles, Dunga Beach dating, Nyanza singles, Pendo Kisumu',
    badge: '1,590+ Active in Kisumu',
    priority: '0.9',
    changefreq: 'daily'
  },
  {
    path: '/nakuru-dating',
    city: 'Nakuru',
    label: 'Nakuru Singles',
    h1: 'Nakuru Dating — Meet 1,280+ Rift Valley Singles',
    heroSubtitle: 'Meet verified singles across Milimani, Section 58, Naka, and Kiamunyi with curated Rift Valley first-date venues and Ngao Trust Shield.',
    title: 'Nakuru Dating App | Rift Valley Singles — Pendo',
    description: 'Join 1,280+ verified singles in Nakuru, Section 58, and Milimani. Find authentic Rift Valley relationships and safe date spots on Pendo.',
    keywords: 'Nakuru dating app, Nakuru singles, Rift Valley dating, Section 58 singles, Pendo Nakuru',
    badge: '1,280+ Active in Nakuru',
    priority: '0.9',
    changefreq: 'daily'
  },
  {
    path: '/eldoret-dating',
    city: 'Eldoret',
    label: 'Eldoret Singles',
    h1: 'Eldoret Dating — Meet 1,120+ Highland Singles',
    heroSubtitle: 'Connect with verified singles in Elgon View, Pioneer, and Kapsoya for intentional matchmaking, voice lounges, and safe video dates.',
    title: 'Eldoret Dating App | Elgon View & Uasin Gishu — Pendo',
    description: 'Meet 1,120+ verified singles in Eldoret, Elgon View, and Pioneer. Enjoy Highland matchmaking, voice lounges, and safe video dates on Pendo.',
    keywords: 'Eldoret dating app, Eldoret singles, Elgon View dating, Uasin Gishu singles, Pendo Eldoret',
    badge: '1,120+ Active in Eldoret',
    priority: '0.9',
    changefreq: 'daily'
  },
  {
    path: '/thika-dating',
    city: 'Thika',
    label: 'Thika & Kiambu',
    h1: 'Thika & Kiambu Dating — 980+ Verified Singles',
    heroSubtitle: 'Meet verified singles across Thika, Ruiru, Juja, and Kiambu Road 100% free with safe waterfall & mall first-date spots and Virtual Zawadi.',
    title: 'Thika & Kiambu Road Dating | Verified Singles — Pendo',
    description: 'Connect with 980+ verified singles across Thika, Ruiru, Juja, and Kiambu Road. Discover safe date spots and authentic relationships on Pendo.',
    keywords: 'Thika dating, Kiambu Road singles, Ruiru dating, Juja singles, Pendo Thika',
    badge: '980+ Active in Thika',
    priority: '0.85',
    changefreq: 'daily'
  },
  {
    path: '/diani-dating',
    city: 'Diani',
    label: 'Diani & South Coast',
    h1: 'Diani & South Coast Dating — 840+ Singles',
    heroSubtitle: 'Meet verified coastal singles in Diani Beach, Ukunda, and Galu Kinondo for oceanfront sundowners and authentic South Coast connections.',
    title: 'Diani Beach & Ukunda Dating | South Coast — Pendo',
    description: 'Meet 840+ verified singles in Diani Beach, Ukunda, and Kwale. Enjoy coastal sundowners, beach lounges, and verified matchmaking on Pendo.',
    keywords: 'Diani dating, Ukunda singles, South Coast Kenya dating, Kwale singles, Pendo Diani',
    badge: '840+ Active in Diani',
    priority: '0.85',
    changefreq: 'daily'
  },
  {
    path: '/naivasha-dating',
    city: 'Naivasha',
    label: 'Naivasha Singles',
    h1: 'Naivasha Dating — Meet 760+ Lakeside Singles',
    heroSubtitle: 'Connect with verified singles in Naivasha and Moi South Lake Road for lakeside coffee, weekend safaris, and meaningful relationships.',
    title: 'Naivasha Dating App | Lakeside Singles Kenya — Pendo',
    description: 'Meet 760+ verified singles in Naivasha, Moi South Lake Road, and Karagita. Connect for weekend safaris, lakeside dates, and romance on Pendo.',
    keywords: 'Naivasha dating, Naivasha singles, Moi South Lake dating, Nakuru County singles, Pendo Naivasha',
    badge: '760+ Active in Naivasha',
    priority: '0.85',
    changefreq: 'daily'
  },
  {
    path: '/nanyuki-dating',
    city: 'Nanyuki',
    label: 'Nanyuki & Mt Kenya',
    h1: 'Nanyuki & Mt Kenya Dating — 690+ Singles',
    heroSubtitle: 'Meet verified singles across Nanyuki, Timau, and Laikipia with scenic Mount Kenya first-date venues and Ngao Trust Score safety.',
    title: 'Nanyuki & Mt Kenya Dating | Laikipia Singles — Pendo',
    description: 'Discover 690+ verified singles in Nanyuki, Timau, and Laikipia. Connect over scenic Mount Kenya dates and verified matchmaking on Pendo.',
    keywords: 'Nanyuki dating, Laikipia singles, Mount Kenya dating, Timau singles, Pendo Nanyuki',
    badge: '690+ Active in Nanyuki',
    priority: '0.85',
    changefreq: 'daily'
  },
  {
    path: '/nyeri-dating',
    city: 'Nyeri',
    label: 'Nyeri Singles',
    h1: 'Nyeri & Central Kenya Dating — 720+ Singles',
    heroSubtitle: 'Connect with verified singles in Nyeri, Karatina, and Othaya for intentional courtship backed by Pendo Ngao Trust Shield verification.',
    title: 'Nyeri & Central Kenya Dating | Verified Singles — Pendo',
    description: 'Meet 720+ verified singles in Nyeri, Karatina, and Othaya. Build meaningful relationships with Pendo Ngao Trust Shield verification today.',
    keywords: 'Nyeri dating, Karatina singles, Central Kenya dating, Othaya singles, Pendo Nyeri',
    badge: '720+ Active in Nyeri',
    priority: '0.85',
    changefreq: 'daily'
  },
  {
    path: '/machakos-dating',
    city: 'Machakos',
    label: 'Machakos & Syokimau',
    h1: 'Machakos & Syokimau Dating — 890+ Singles',
    heroSubtitle: 'Meet verified singles across Machakos, Syokimau, Athi River, and Kitengela for safe dates, voice lounges, and genuine connections.',
    title: 'Machakos & Syokimau Dating | Verified Singles — Pendo',
    description: 'Connect with 890+ verified singles in Machakos, Syokimau, Athi River, and Kitengela. Enjoy safe dates and intentional matchmaking on Pendo.',
    keywords: 'Machakos dating, Syokimau singles, Kitengela dating, Athi River singles, Pendo Machakos',
    badge: '890+ Active in Machakos',
    priority: '0.85',
    changefreq: 'daily'
  },
  {
    path: '/kenyan-diaspora',
    city: 'Diaspora',
    label: 'UAE & Homecoming Diaspora',
    h1: 'Kenyan Diaspora Homecoming & Gulf Dating — 3,450+ Singles',
    heroSubtitle: 'Connect Kenyans in Dubai, Doha, Riyadh, and Australia with verified matches back home 100% free via video dates and Virtual Zawadi.',
    title: 'Kenyan Diaspora Homecoming & UAE Dating — Pendo',
    description: 'Meet 3,450+ Kenyans in Dubai, Doha, Perth & Nairobi 100% free. Plan Kenyan homecoming dates, safe Google Meet chats & Virtual Zawadi on Pendo.',
    keywords: 'Kenyan diaspora homecoming dating, Kenyans in Dubai singles, Kenyans in UAE dating, Kenyans in Australia dating, Pendo Diaspora',
    badge: 'UAE · Australia · Homecoming',
    priority: '0.95',
    changefreq: 'daily'
  },
  {
    path: '/serious-relationships-kenya',
    city: 'Nairobi',
    label: 'Marriage & Serious',
    h1: 'Serious Relationships & Marriage in Kenya',
    heroSubtitle: 'Meet ID-verified, marriage-minded Kenyan professionals looking for committed courtship with Pendo Ngao 95%+ Trust verification.',
    title: 'Serious Relationships & Marriage in Kenya — Pendo',
    description: 'Looking for a serious relationship or marriage partner in Kenya? Connect with ID-verified, intentional Kenyan professionals on Pendo.',
    keywords: 'serious dating Kenya, Kenyan marriage matchmaking, intentional dating Nairobi, verified Kenyan singles',
    badge: '95%+ Trust Verified',
    priority: '0.9',
    changefreq: 'daily',
    defaultVibe: 'Serious & Marriage'
  },
  {
    path: '/christian-dating-kenya',
    city: 'Nairobi',
    label: 'Christian Singles KE',
    h1: 'Christian Dating Kenya — Faith-First Singles',
    heroSubtitle: 'Connect with verified Kenyan Christian singles from Nairobi, Mombasa, Nakuru & Eldoret for faith-centered courtship and marriage.',
    title: 'Christian Dating Kenya | Faith-First Singles — Pendo',
    description: 'Meet verified Christian singles across Kenya for faith-centered courtship, church hangouts, and marriage-minded connections on Pendo.',
    keywords: 'Christian dating Kenya, Kenyan Christian singles, Christian marriage Kenya, church singles Nairobi',
    badge: 'Faith-Centered Singles',
    priority: '0.9',
    changefreq: 'daily',
    defaultVibe: 'Serious & Marriage'
  },
  {
    path: '/muslim-dating-kenya',
    city: 'Mombasa',
    label: 'Muslim Singles KE',
    h1: 'Muslim Dating & Halal Nikah in Kenya',
    heroSubtitle: 'Meet respectful, verified Kenyan Muslim singles across Mombasa, Nairobi, and the Coast for intentional Halal courtship and Nikah.',
    title: 'Muslim Dating & Halal Nikah Kenya — Pendo',
    description: 'Connect with respectful, verified Kenyan Muslim singles in Mombasa, Nairobi, and the Coast for intentional Halal courtship and Nikah.',
    keywords: 'Muslim dating Kenya, Halal matchmaking Kenya, Kenyan Muslim singles, Mombasa Nikah, Nairobi Muslim singles',
    badge: 'Halal & Verified',
    priority: '0.9',
    changefreq: 'daily',
    defaultVibe: 'Serious & Marriage'
  },
  {
    path: '/voice-lounge',
    city: 'Nairobi',
    label: 'Live Voice Baraza',
    h1: 'Live Kenyan Voice Lounges & Auntie Shosh',
    heroSubtitle: 'Join real-time Kenyan audio speed dating and get witty Sheng & Swahili relationship coaching from Auntie Shosh AI.',
    title: 'Live Kenyan Voice Lounges & Speed Dating — Pendo',
    description: 'Join live audio dating lounges and speak with Auntie Shosh AI for Sheng icebreakers, dating advice, and voice speed dating on Pendo.',
    keywords: 'Kenya voice lounge dating, Auntie Shosh AI, Kenyan speed dating, Sheng dating coach, Pendo voice baraza',
    badge: 'Live Audio Baraza',
    priority: '0.9',
    changefreq: 'always',
    openModal: 'AUNTIE_SHOSH'
  },
  {
    path: '/alika-rafiki',
    city: 'Nairobi',
    label: 'Invite & Free Boost',
    h1: 'Alika Rafiki — Free Pendo Boost & Trust Score',
    heroSubtitle: 'Invite trusted Kenyan friends on WhatsApp to unlock +10% Pendo Ngao Trust Score and a free 30-minute Profile Boost.',
    title: 'Alika Rafiki | Invite Friends & Free Boost — Pendo',
    description: 'Share Pendo with your friends on WhatsApp to earn +10% Ngao Trust Score and unlock a free 30-minute Profile Boost in Kenya.',
    keywords: 'Alika Rafiki Pendo, Kenyan dating referral, free Pendo boost, WhatsApp dating invite Kenya',
    badge: 'Free 30-Min Boost',
    priority: '0.85',
    changefreq: 'daily',
    openModal: 'ALIKA'
  },
  {
    path: '/kilimani-mums',
    city: 'Nairobi',
    label: 'Kilimani Mums',
    h1: 'Kilimani Mums — Nairobi Queens & Companionship',
    heroSubtitle: 'Connect with established, independent Kilimani, Kileleshwa, and Lavington queens 100% free for genuine fun, loyalty, and great vibes.',
    title: 'Kilimani Mums Dating | Meet Nairobi Queens — Pendo',
    description: 'Meet verified Kilimani Mums and established Nairobi queens in Kilimani, Kileleshwa & Lavington 100% free for loyalty and soft-life dates.',
    keywords: 'Kilimani Mums, Nairobi mature women dating, Kilimani singles, Kileleshwa dating, Pendo Kilimani',
    badge: 'Kilimani & Kileleshwa Circle',
    priority: '0.90',
    changefreq: 'daily',
    defaultVibe: 'Kilimani Mums'
  },
  {
    path: '/mama-wa-harrier',
    city: 'Nairobi',
    label: 'Mama wa Harrier',
    h1: 'Mama wa Harrier — Kenyan Boss Ladies & Vibes',
    heroSubtitle: 'Meet confident, self-made Kenyan boss ladies who love Naivasha road trips, fine dining in Westlands, and attentive young energy.',
    title: 'Mama wa Harrier Dating | Kenyan Boss Ladies — Pendo',
    description: 'Connect with verified Mama wa Harrier boss ladies across Nairobi, Mombasa & Nakuru for luxurious road trips, brunch dates, and genuine companionship.',
    keywords: 'Mama wa Harrier Kenya, Kenyan boss ladies dating, Nairobi sugar mummy alternative, mature Kenyan singles, Pendo',
    badge: 'Boss Ladies Circle',
    priority: '0.90',
    changefreq: 'daily',
    defaultVibe: 'Mama wa Harrier'
  },
  {
    path: '/ben10-dating-kenya',
    city: 'Nairobi',
    label: 'Ben 10 Kenya',
    h1: 'Ben 10 Kenya — Charming Young Kings & Vibes',
    heroSubtitle: 'Meet energetic, fit, and attentive young Kenyan gentlemen (21+) ready to spoil queens with great company, road trips, and good vibes.',
    title: 'Ben 10 Kenya Dating | Meet Young Kings — Pendo',
    description: 'Connect with verified Ben 10 young Kenyan gentlemen in Nairobi, Mombasa & Kisumu bringing fitness, style, and attentive companionship on Pendo.',
    keywords: 'Ben 10 Kenya, Kenyan young kings dating, Nairobi Ben 10, Kilimani Mums match, Pendo Kenya',
    badge: 'Young Kings Circle',
    priority: '0.90',
    changefreq: 'daily',
    defaultVibe: 'Ben 10'
  },
  {
    path: '/wababa-soft-life-kenya',
    city: 'Nairobi',
    label: 'Wababa & Soft Life',
    h1: 'Wababa & Soft Life — Free Kenyan Matchmaking',
    heroSubtitle: 'Experience Runda, Karen & Westlands fine dining, Diani weekend flights, and Virtual Zawadi pampering with established Kenyan gentlemen — 100% free.',
    title: 'Wababa & Soft Life Kenya | Free Matchmaking — Pendo',
    description: 'Meet established Kenyan Wababa and Soft Life singles in Runda, Karen & Westlands 100% free for fine dinners, Diani trips & Virtual Zawadi.',
    keywords: 'Wababa Kenya, Soft Life dating Nairobi, Karen Runda dating, free Kenyan matchmaking, Virtual Zawadi',
    badge: 'Soft Life Circle',
    priority: '0.90',
    changefreq: 'daily',
    defaultVibe: 'Wababa'
  },
  {
    path: '/campus-dating-kenya',
    city: 'Nairobi',
    label: 'Campus Singles KE',
    h1: 'Kenyan Campus Dating — UoN, KU, JKUAT & Strathmore',
    heroSubtitle: 'Connect safely with verified Kenyan university and college students across Nairobi, Juja, Eldoret, and Nakuru for study coffee dates and weekend vibes.',
    title: 'Kenyan Campus Dating App | UoN, KU, JKUAT — Pendo',
    description: 'Meet verified Kenyan university singles from UoN, Kenyatta University, JKUAT, Strathmore, Moi & Egerton with Ngao Trust Shield on Pendo.',
    keywords: 'Kenyan campus dating, UoN singles, KU dating app, JKUAT Juja singles, Strathmore dating, Pendo Campus',
    badge: '2,150+ Campus Singles',
    priority: '0.90',
    changefreq: 'daily',
    defaultVibe: 'Sherehe Crew'
  },
  {
    path: '/diaspora-uk-usa-kenyans',
    city: 'Diaspora',
    label: 'UK & USA Kenyans',
    h1: 'Kenyans in UK, USA & Canada — Atlantic Singles Hub',
    heroSubtitle: 'Meet verified Kenyans living across London, Manchester, Dallas, Houston, Atlanta, and Toronto for local coffee dates and serious love.',
    title: 'Kenyans in UK, USA & Canada Dating — Pendo',
    description: 'Meet verified Kenyan singles living in London, Dallas, Atlanta, and Toronto 100% free for local dates and serious courtship on Pendo.',
    keywords: 'Kenyans in UK dating, Kenyans in USA singles, Kenyans in Dallas dating, London Kenyan singles, Toronto Kenyan dating',
    badge: 'London · Dallas · Toronto',
    priority: '0.90',
    changefreq: 'daily',
    defaultVibe: 'Serious & Marriage'
  },
  {
    path: '/vibe-circles',
    city: 'Nairobi',
    label: 'Vibe Circles & Events',
    h1: 'Kenyan Vibe Circles — Lounges, Quizzes & Meetups',
    heroSubtitle: 'Take the 30-second Vibe Compatibility Quiz and RSVP to verified Kilimani Mums, Mama wa Harrier, Ben 10, Wababa & Soft Life meetups in Kenya.',
    title: 'Kenyan Vibe Circles & Meetup Events | Pendo Kenya',
    description: 'Join gated Kenyan Vibe Circles including Kilimani Mums, Mama wa Harrier, Ben 10 & Wababa. Take the Vibe Quiz and RSVP to safe meetups on Pendo.',
    keywords: 'Kenyan Vibe Circles, Pendo meetups Nairobi, Kilimani brunch dating, Naivasha singles road trip, Pendo quiz',
    badge: 'Live Meetups & Quiz',
    priority: '0.95',
    changefreq: 'daily',
    openView: 'VIBES'
  },
  {
    path: '/free-dating-kenya',
    city: 'Nairobi',
    label: '100% Free Dating KE',
    h1: '100% Free Dating Site & App in Kenya — Zero Paywalls',
    heroSubtitle: 'Enjoy unlimited swipes, free Profile Boosts, free Virtual Zawadi gifts, Voice Lounges & messaging across Kenya with zero subscriptions.',
    title: 'Free Dating App in Kenya Without Payment — Pendo',
    description: 'Join Kenya’s 100% free dating app with no subscriptions or hidden fees. Enjoy unlimited swipes, free boosts & verified singles on Pendo.',
    keywords: 'free dating app Kenya, free dating site in Kenya without payment, free matchmaking Kenya, Pendo free tier',
    badge: '100% Free Forever · KES 0',
    priority: '0.95',
    changefreq: 'daily'
  },
  {
    path: '/tinder-bumble-alternative-kenya',
    city: 'Nairobi',
    label: 'Tinder & Bumble Alternative',
    h1: 'Best Tinder & Bumble Alternative in Kenya (No Paywalls)',
    heroSubtitle: 'Compare Pendo vs Tinder, Bumble, and Badoo in Kenya: get free boosts, anti-catfish Ngao Trust verification & local Kenyan date spots.',
    title: 'Best Tinder & Bumble Alternative in Kenya — Pendo',
    description: 'Looking for a better Tinder or Bumble alternative in Kenya? Switch to Pendo for 100% free boosts, selfie verification & Nairobi date spots.',
    keywords: 'Tinder alternative Kenya, Bumble alternative Kenya, Badoo Kenya alternative, best dating app Kenya 2026',
    badge: 'Compare Kenya Dating Apps',
    priority: '0.90',
    changefreq: 'weekly'
  },
  {
    path: '/dating-safety-kenya',
    city: 'Nairobi',
    label: 'Safe Dating & Ngao Shield',
    h1: 'Safe Dating in Kenya — Anti-Catfish & Date Check-In',
    heroSubtitle: 'Learn how Pendo Ngao Trust Score, live camera pose verification, Google video pre-dates & emergency check-ins protect Kenyan singles.',
    title: 'Safe Dating in Kenya | Anti-Catfish Ngao Shield — Pendo',
    description: 'Stay safe dating online in Kenya with Pendo Ngao 0-100% Trust Score, live selfie checks, vetted coffee spots & timed date safety alerts.',
    keywords: 'safe dating Kenya, anti catfish dating Kenya, Pendo Ngao Trust Score, live date safety check-in Kenya',
    badge: 'Pendo Ngao Safety Standard',
    priority: '0.95',
    changefreq: 'weekly'
  },
  {
    path: '/mature-dating-over-30-kenya',
    city: 'Nairobi',
    label: 'Over 30 & Mature Singles',
    h1: 'Dating Over 30 & 40 in Kenya — Mature Singles Hub',
    heroSubtitle: 'Connect with accomplished Kenyan professionals, single parents & mature singles aged 30–55+ across Nairobi, Mombasa & Nakuru 100% free.',
    title: 'Mature Dating Over 30 & 40 in Kenya — Pendo',
    description: 'Meet mature Kenyan singles aged 30, 40 and 50+ across Nairobi, Mombasa & Nakuru 100% free for respectful, verified companionship.',
    keywords: 'mature dating Kenya, dating over 30 Kenya, over 40 singles Nairobi, Kenyan professionals dating',
    badge: 'Ages 30–55+ Verified',
    priority: '0.90',
    changefreq: 'daily'
  },
  {
    path: '/swahili-coast-lamu-malindi-dating',
    city: 'Mombasa',
    label: 'Malindi, Watamu & Lamu',
    h1: 'Malindi, Watamu & Lamu Dating — North Coast Singles',
    heroSubtitle: 'Meet verified coastal singles across Malindi, Watamu, Kilifi & Lamu Island for oceanfront sunsets and authentic Swahili hospitality.',
    title: 'Malindi, Watamu & Lamu Dating | North Coast — Pendo',
    description: 'Connect with verified singles in Malindi, Watamu, Kilifi & Lamu Island 100% free. Discover safe coastal date spots & real matches on Pendo.',
    keywords: 'Malindi dating, Watamu singles, Lamu dating Kenya, Kilifi singles, North Coast Kenya dating',
    badge: 'Kilifi · Malindi · Lamu',
    priority: '0.85',
    changefreq: 'daily'
  },
  {
    path: '/kenya-dating-statistics',
    city: 'Nairobi',
    label: 'Kenya Dating Report 2026',
    h1: 'Kenya Online Dating Statistics & Trust Report (2026)',
    heroSubtitle: 'Explore 2026 insights on Kenyan urban singles hubs, mobile data saver adoption, safety check-in usage & zero-paywall matchmaking trends.',
    title: 'Kenya Online Dating Statistics & Trust Report 2026 — Pendo',
    description: 'Explore Pendo’s 2026 Kenya Dating Report covering regional city activity, anti-catfish verification benchmarks & free dating adoption.',
    keywords: 'Kenya dating statistics 2026, online dating trends Kenya, Nairobi singles demographics, Pendo Kenya report',
    badge: '2026 Research & Benchmarks',
    priority: '0.90',
    changefreq: 'weekly'
  },
  {
    path: '/westlands-kilimani-karen-dating',
    city: 'Nairobi',
    label: 'Westlands, Kilimani & Karen',
    h1: 'Westlands, Kilimani & Karen Dating — Nairobi Upscale Singles',
    heroSubtitle: 'Meet verified Nairobi singles in Westlands, Kilimani, Lavington, Runda, and Karen 100% free with vetted coffee lounges and Ngao verification.',
    title: 'Westlands, Kilimani & Karen Dating | Nairobi — Pendo',
    description: 'Meet verified Nairobi singles in Westlands, Kilimani, Lavington & Karen 100% free with vetted coffee lounges and Ngao Trust Shield on Pendo.',
    keywords: 'Westlands dating, Kilimani singles, Karen Nairobi dating, Lavington singles, Runda Nairobi dating',
    badge: 'Nairobi Premier Neighborhoods',
    priority: '0.90',
    changefreq: 'daily'
  },
  {
    path: '/western-kenya-kakamega-bungoma-dating',
    city: 'Kisumu',
    label: 'Kakamega & Western KE',
    h1: 'Kakamega, Bungoma & Western Kenya Dating — Verified Singles',
    heroSubtitle: 'Connect with verified singles in Kakamega, Bungoma, Kitale, Webuye, and Busia 100% free for genuine relationships and safe local coffee dates.',
    title: 'Kakamega, Bungoma & Western Kenya Dating — Pendo',
    description: 'Connect with verified singles across Kakamega, Bungoma, Kitale & Busia 100% free for genuine relationships, voice lounges & safe dates on Pendo.',
    keywords: 'Kakamega dating, Bungoma singles, Western Kenya dating app, Kitale singles, MMUST dating',
    badge: 'Kakamega · Bungoma · Kitale',
    priority: '0.85',
    changefreq: 'daily'
  },
  {
    path: '/single-parents-dating-kenya',
    city: 'Nairobi',
    label: 'Single Parents KE',
    h1: 'Single Parents Dating in Kenya — Respectful Matchmaking',
    heroSubtitle: 'Meet understanding Kenyan single mums and single dads seeking mature, family-conscious relationships with Ngao Trust verification — 100% free.',
    title: 'Single Parents Dating in Kenya | Verified Singles — Pendo',
    description: 'Meet respectful Kenyan single mums and single dads in Nairobi, Mombasa & nationwide 100% free with Pendo Ngao verification & family-aware matches.',
    keywords: 'single parents dating Kenya, single mums Kenya dating, single dads Nairobi, mature relationships Kenya',
    badge: 'Family-Conscious Singles',
    priority: '0.85',
    changefreq: 'daily',
    defaultVibe: 'Serious & Marriage'
  },
  {
    path: '/online-dating-tips-kenya',
    city: 'Nairobi',
    label: 'Kenya Dating Guide',
    h1: 'Kenya Online Dating Guide — Icebreakers & First-Date Spots',
    heroSubtitle: 'Master authentic Kenyan courtship with Sheng & Swahili conversation starters, vetted Nairobi & Mombasa first-date cafes, and anti-catfish tips.',
    title: 'Kenya Online Dating Tips & First-Date Guide — Pendo',
    description: 'Read Pendo Kenya’s guide to safe online dating, Sheng & Swahili icebreakers, best Nairobi first-date cafes, and anti-catfish protection tips.',
    keywords: 'online dating tips Kenya, Nairobi first date ideas, Sheng pickup lines, Kenyan dating guide, Pendo tips',
    badge: '2026 Dating Playbook',
    priority: '0.85',
    changefreq: 'weekly'
  },
  {
    path: '/kenyan-professional-singles',
    city: 'Nairobi',
    label: 'Kenyan Professionals',
    h1: 'Kenyan Professional Singles — Doctors, Tech & Corporate Hub',
    heroSubtitle: 'Meet verified Kenyan doctors, engineers, advocates, creatives, and entrepreneurs in Upper Hill, Westlands, Mombasa & Kisumu 100% free.',
    title: 'Kenyan Professional Singles Dating | Nairobi & KE — Pendo',
    description: 'Connect with verified Kenyan doctors, engineers, lawyers & tech professionals in Nairobi & Mombasa 100% free for intentional dating on Pendo.',
    keywords: 'Kenyan professional singles, Nairobi corporate dating, Upper Hill professionals, doctors engineers dating Kenya',
    badge: 'Verified Career Singles',
    priority: '0.90',
    changefreq: 'daily',
    defaultVibe: 'Serious & Marriage'
  },
  {
    path: '/whatsapp-dating-groups-kenya-alternative',
    city: 'Nairobi',
    label: 'WhatsApp Groups Alternative',
    h1: 'Safe Alternative to Kenyan WhatsApp & Telegram Dating Groups',
    heroSubtitle: 'Skip spammy group chats and unsolicited DMs—meet selfie-verified Kenyan singles in gated Vibe Circles without exposing your phone number.',
    title: 'Best Alternative to Kenyan WhatsApp Dating Groups — Pendo',
    description: 'Tired of spammy Kenyan WhatsApp dating groups? Switch to Pendo for selfie-verified singles, Vibe Circles & zero phone-number leaks 100% free.',
    keywords: 'Kenya WhatsApp dating groups alternative, Nairobi Telegram dating alternative, safe Kenyan singles chat, Pendo',
    badge: 'Zero Number Leaks',
    priority: '0.90',
    changefreq: 'daily'
  },
  {
    path: '/sw',
    city: 'Nairobi',
    label: 'Pendo Kiswahili',
    h1: 'Pendo — Jukwaa la Kwanza la Uhusiano Salama kwa Watu Wazima 18+',
    heroSubtitle: 'Kutana na watu wazima waliothibitishwa Kenya na kote ulimwenguni bila malipo yoyote. Usajili salama wa 18+, gumzo la faragha, na vikundi vya heshima.',
    title: 'Pendo Kiswahili | Jukwaa la Uhusiano na Uchumba Salama 18+',
    description: 'Kutana na watu wazima waliothibitishwa 18+ Kenya, Afrika Mashariki na ughaibuni bure kabisa kupitia Pendo.',
    keywords: 'Pendo Kiswahili, kuchumbiana Kenya, uhusiano salama, watu wazima 18+, Pendo Africa',
    badge: 'Kiswahili · Bure Kabisa',
    priority: '0.90',
    changefreq: 'weekly'
  }
];

export const CANONICAL_URLS: string[] = [
  `${SITE_ORIGIN}/`,
  ...SEO_ROUTES.map(r => `${SITE_ORIGIN}${r.path}`)
];

const CITY_SITEMAP_PATHS = new Set<string>([
  '/nairobi-dating',
  '/mombasa-dating',
  '/kisumu-dating',
  '/nakuru-dating',
  '/eldoret-dating',
  '/thika-dating',
  '/diani-dating',
  '/naivasha-dating',
  '/nanyuki-dating',
  '/nyeri-dating',
  '/machakos-dating',
  '/swahili-coast-lamu-malindi-dating',
  '/westlands-kilimani-karen-dating',
  '/western-kenya-kakamega-bungoma-dating',
  '/kenyan-diaspora',
  '/diaspora-uk-usa-kenyans',
]);

export type SitemapChangefreq = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getSitemapPriority(route: SeoRouteConfig): string {
  const parsed = Number.parseFloat(route.priority);
  if (Number.isFinite(parsed)) {
    return Math.min(1, Math.max(0, parsed)).toFixed(2);
  }
  return route.path.endsWith('-dating') ? '0.85' : '0.80';
}

export function getSitemapChangefreq(route: SeoRouteConfig): SitemapChangefreq {
  const valid: SitemapChangefreq[] = ['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'];
  if (valid.includes(route.changefreq)) {
    return route.changefreq;
  }
  return route.path.endsWith('-dating') ? 'daily' : 'weekly';
}

function buildUrlSetXml(routes: SeoRouteConfig[], includeRoot: boolean, safeLastmod: string): string {
  const rootEntry = includeRoot
    ? `  <url>
    <loc>${SITE_ORIGIN}/</loc>
    <lastmod>${safeLastmod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.00</priority>
  </url>\n`
    : '';

  const sortedRoutes = [...routes].sort(
    (a, b) => Number.parseFloat(getSitemapPriority(b)) - Number.parseFloat(getSitemapPriority(a))
  );

  const routeEntries = sortedRoutes
    .map((route) => {
      const url = `${SITE_ORIGIN}${route.path}`;
      const priority = getSitemapPriority(route);
      const changefreq = getSitemapChangefreq(route);
      return `  <url>
    <loc>${escapeXml(url)}</loc>
    <lastmod>${safeLastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rootEntry}${routeEntries}
</urlset>
`;
}

function resolveLastmod(lastmod: string = SITEMAP_LASTMOD): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(lastmod)
    ? lastmod
    : new Date().toISOString().split('T')[0];
}

export function generateSitemapXml(lastmod: string = SITEMAP_LASTMOD): string {
  return buildUrlSetXml(SEO_ROUTES, true, resolveLastmod(lastmod));
}

export function generateCitiesSitemapXml(lastmod: string = SITEMAP_LASTMOD): string {
  const cityPaths = new Set<string>([
    '/nairobi-dating',
    '/mombasa-dating',
    '/kisumu-dating',
    '/nakuru-dating',
    '/eldoret-dating',
    '/thika-dating',
    '/diani-dating',
    '/naivasha-dating',
    '/nanyuki-dating',
    '/nyeri-dating',
    '/machakos-dating',
    '/swahili-coast-lamu-malindi-dating',
    '/westlands-kilimani-karen-dating',
    '/western-kenya-kakamega-bungoma-dating',
  ]);
  const cityRoutes = SEO_ROUTES.filter((r) => cityPaths.has(r.path));
  return buildUrlSetXml(cityRoutes, true, resolveLastmod(lastmod));
}

export function generateDiasporaSitemapXml(lastmod: string = SITEMAP_LASTMOD): string {
  const diasporaPaths = new Set<string>(['/kenyan-diaspora', '/diaspora-uk-usa-kenyans']);
  const diasporaRoutes = SEO_ROUTES.filter((r) => diasporaPaths.has(r.path));
  return buildUrlSetXml(diasporaRoutes, false, resolveLastmod(lastmod));
}

export function generateGuidesSitemapXml(lastmod: string = SITEMAP_LASTMOD): string {
  const guidePaths = new Set<string>([
    '/free-dating-kenya',
    '/tinder-bumble-alternative-kenya',
    '/dating-safety-kenya',
    '/kenya-dating-statistics',
    '/online-dating-tips-kenya',
    '/whatsapp-dating-groups-kenya-alternative',
    '/alika-rafiki',
  ]);
  const guideRoutes = SEO_ROUTES.filter((r) => guidePaths.has(r.path));
  return buildUrlSetXml(guideRoutes, false, resolveLastmod(lastmod));
}

export function generateCommunitiesSitemapXml(lastmod: string = SITEMAP_LASTMOD): string {
  const excluded = new Set<string>([
    ...Array.from(CITY_SITEMAP_PATHS),
    '/free-dating-kenya',
    '/tinder-bumble-alternative-kenya',
    '/dating-safety-kenya',
    '/kenya-dating-statistics',
    '/online-dating-tips-kenya',
    '/whatsapp-dating-groups-kenya-alternative',
    '/alika-rafiki',
  ]);
  const communityRoutes = SEO_ROUTES.filter((r) => !excluded.has(r.path));
  return buildUrlSetXml(communityRoutes, false, resolveLastmod(lastmod));
}

export function generateSitemapIndexXml(lastmod: string = SITEMAP_LASTMOD): string {
  const safeLastmod = resolveLastmod(lastmod);

  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${SITE_ORIGIN}/sitemaps/cities.xml</loc>
    <lastmod>${safeLastmod}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE_ORIGIN}/sitemaps/diaspora.xml</loc>
    <lastmod>${safeLastmod}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE_ORIGIN}/sitemaps/communities.xml</loc>
    <lastmod>${safeLastmod}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE_ORIGIN}/sitemaps/guides.xml</loc>
    <lastmod>${safeLastmod}</lastmod>
  </sitemap>
</sitemapindex>
`;
}

export function generateRobotsTxt(): string {
  return `User-agent: Googlebot
Allow: /
Allow: /assets/
Disallow: /api/
Disallow: /admin
Disallow: /dashboard
Disallow: /chat
Disallow: /profile
Disallow: /settings
Disallow: /offline.html

User-agent: Googlebot-Image
Allow: /

User-agent: Googlebot-Mobile
Allow: /
Disallow: /api/
Disallow: /admin
Disallow: /dashboard
Disallow: /chat
Disallow: /profile
Disallow: /settings

User-agent: Google-InspectionTool
Allow: /
Allow: /assets/
Disallow: /api/
Disallow: /admin

User-agent: Google-Extended
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: GoogleOther
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: Bingbot
Allow: /
Allow: /assets/
Disallow: /api/
Disallow: /admin
Disallow: /dashboard
Disallow: /chat
Disallow: /profile
Disallow: /settings

User-agent: OAI-SearchBot
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: ChatGPT-User
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: GPTBot
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: PerplexityBot
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: ClaudeBot
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: Applebot
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: DuckDuckBot
Allow: /
Disallow: /api/
Disallow: /admin

User-agent: AhrefsBot
Allow: /
Disallow: /admin

User-agent: AhrefsSiteAudit
Allow: /
Disallow: /admin

User-agent: SemrushBot
Allow: /
Disallow: /admin

User-agent: *
Allow: /
Allow: /assets/
Disallow: /api/
Disallow: /admin
Disallow: /dashboard
Disallow: /chat
Disallow: /profile
Disallow: /settings
Disallow: /offline.html

Sitemap: ${SITE_ORIGIN}/sitemap_index.xml
Sitemap: ${SITE_ORIGIN}/sitemap.xml
Sitemap: ${SITE_ORIGIN}/sitemaps/cities.xml
Sitemap: ${SITE_ORIGIN}/sitemaps/diaspora.xml
Sitemap: ${SITE_ORIGIN}/sitemaps/communities.xml
Sitemap: ${SITE_ORIGIN}/sitemaps/guides.xml
`;
}

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export const KENYAN_DATING_FAQS: SeoFaqItem[] = [
  {
    question: 'What is the best dating app in Kenya for serious relationships?',
    answer:
      'Pendo is Kenya’s leading verified dating and matchmaking app for intentional relationships and marriage, connecting ID- and selfie-verified singles across Nairobi, Mombasa, Kisumu, Nakuru, Eldoret, and the Kenyan diaspora.'
  },
  {
    question: 'Is Pendo 100% free to use for singles in Kenya?',
    answer:
      'Yes! Pendo is 100% free with no subscriptions or paywalls. Creating a verified profile, unlimited swipes, Profile Boosts, Virtual Zawadi gifts, Vibe Circles, live Voice Lounges, and chatting with matches are completely free.'
  },
  {
    question: 'How does Pendo verify Kenyan singles to prevent catfishing?',
    answer:
      'Every Pendo profile receives a 0–100% Pendo Ngao Trust Score combining Google Authentication, live camera pose selfie checks, voice intro, and profile authenticity so you only meet real, verified Kenyan singles.'
  },
  {
    question: 'Which Kenyan cities and diaspora hubs are supported on Pendo?',
    answer:
      'Pendo connects verified singles in Nairobi, Mombasa, Kisumu, Nakuru, Eldoret, Thika, Diani, Naivasha, Nanyuki, Nyeri, Machakos, and Kenyan diaspora communities across the UK, USA, UAE, Canada, and Australia.'
  },
  {
    question: 'Where are the safest first-date spots in Nairobi and Mombasa?',
    answer:
      'Pendo recommends vetted public Kenyan venues including Westlands rooftops, Kilimani coffee lounges, and Karura Forest trails in Nairobi, plus Nyali oceanfront lounges and Old Town cafes in Mombasa.'
  },
  {
    question: 'Are Virtual Zawadi gifts and table invites free on Pendo?',
    answer:
      'Yes. Sending Virtual Zawadi gifts (Chai, Dawa, Nyama Choma), sharing date table invites at Kenyan hangout spots, RSVP’ing to Vibe Meetups, and activating Profile Boosts are 100% free with zero fees.'
  },
  {
    question: 'What is Live Date Safety Check-In on Pendo?',
    answer:
      'Pendo Ngao Live Date Safety Check-In lets you share your meeting venue, date details, and timed check-in alerts with trusted emergency contacts for safe in-person dates in Kenya.'
  },
  {
    question: 'How do Pendo Live Voice Lounges and Auntie Shosh AI work?',
    answer:
      'Live Voice Lounges let Kenyan singles break the ice through real-time voice speed dating before sharing numbers, while Auntie Shosh AI offers witty Sheng and Swahili dating advice and conversation starters.'
  },
  {
    question: 'Does Pendo support Christian and Muslim dating in Kenya?',
    answer:
      'Yes. Pendo offers dedicated faith-centered matching for Christian singles seeking church-aligned courtship and respectful Halal/Nikah matchmaking for Kenyan Muslim singles in Mombasa, Nairobi, and nationwide.'
  },
  {
    question: 'How do Kenyan diaspora singles connect with matches back home?',
    answer:
      'The Pendo Kenyan Diaspora hub connects Kenyans in London, Dallas, Dubai, Toronto, and Perth with verified matches at home using live Google Meet video dates, Voice Lounges, and free Virtual Zawadi.'
  },
  {
    question: 'How can I get a free profile boost on Pendo Kenya?',
    answer:
      'All Profile Boosts on Pendo are 100% free! Tap Boost in Discover anytime or share Alika Rafiki on WhatsApp to earn +10% Pendo Ngao Trust Score.'
  },
  {
    question: 'Can I install Pendo as an app on Android or iPhone in Kenya?',
    answer:
      'Yes. Pendo is an installable Progressive Web App (PWA) optimized for low-data Kenyan mobile networks—tap Install Pendo on Android Chrome or Share > Add to Home Screen on iOS Safari.'
  },
  {
    question: 'Does Pendo have Kilimani Mums, Mama wa Harrier, Ben 10, and Wababa Soft Life circles?',
    answer:
      'Yes. Pendo features Kenyan Vibe Circles including Kilimani Mums, Mama wa Harrier, Ben 10, Wababa, Soft Life, and Sherehe Crew so consenting verified adults (18+) can filter and match by their exact Kenyan dating lifestyle.'
  }
];

export function getFaqsForRoute(route: SeoRouteConfig | null): SeoFaqItem[] {
  if (!route) return KENYAN_DATING_FAQS;

  const routeSpecific: SeoFaqItem[] = [
    {
      question: `How can I meet verified singles on ${route.label} (${route.city})?`,
      answer: `${route.heroSubtitle} Sign in with Google to preview ${route.badge} profiles and filter by Pendo Ngao Trust Score.`
    },
    {
      question: `Is ${route.label} safe for first dates in ${route.city}?`,
      answer: `Yes. Pendo pairs ${route.city} members with curated public first-date venues, live Google Meet video pre-dates, and Pendo Ngao Live Date Safety check-ins.`
    }
  ];

  return [...routeSpecific, ...KENYAN_DATING_FAQS.slice(0, 8)];
}

export function buildFaqPageSchema(faqs: SeoFaqItem[]) {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer
      }
    }))
  };
}

export interface EditorialInternalLink {
  href: string;
  anchorText: string;
}

export interface RouteEditorialData {
  quickAnswerQuestion: string;
  quickAnswerText: string;
  editorialHeading: string;
  editorialParagraphs: string[];
  highlights: string[];
  relatedLinks: EditorialInternalLink[];
  datePublished: string;
  dateModified: string;
}

export function getRouteEditorialData(route: SeoRouteConfig | null): RouteEditorialData {
  if (!route) {
    return {
      quickAnswerQuestion: 'Which is the best 100% free verified dating app in Kenya in 2026?',
      quickAnswerText:
        'Pendo is a 100% free Kenyan dating and matchmaking platform built for verified singles across Nairobi, Mombasa, Kisumu, Nakuru, Eldoret, and the Diaspora. Every profile is scored with the Pendo Ngao Trust Shield (0–100%) and includes unlimited swipes, free Profile Boosts, Live Voice Lounges, and Date Safety Check-Ins.',
      editorialHeading: 'Why Verified Kenyan Singles Choose Pendo Over Paid Dating Apps',
      editorialParagraphs: [
        'Unlike global dating apps that lock basic likes, boosts, and filters behind costly monthly subscriptions, Pendo keeps discovery, Virtual Zawadi gifts, Vibe Circles, and meetup RSVPs completely free across Safaricom, Airtel, and Telkom networks.',
        'Whether you are meeting coffee-date matches in Westlands and Kilimani, exploring coastal sunset spots in Nyali and Diani, or connecting from the UK, USA, or UAE ahead of your next Nairobi trip, Pendo combines low-data performance with curated Kenyan public venues.'
      ],
      highlights: [
        'Zero subscriptions or hidden M-Pesa/card paywalls — every feature is KES 0.',
        'Pendo Ngao 0–100% Trust Score combining selfie pose verification and Google Auth.',
        'Built-in Mobile Data Saver mode optimized for Kenyan 3G/4G/5G networks.',
        'Curated safe public Kenyan first-date venues plus timed Date Safety Check-In.'
      ],
      relatedLinks: [
        { href: '/free-dating-kenya', anchorText: 'Browse 100% Free Dating in Kenya (Zero Paywalls)' },
        { href: '/nairobi-dating', anchorText: 'Explore Verified Nairobi Singles & Westlands Date Spots' },
        { href: '/tinder-bumble-alternative-kenya', anchorText: 'Compare Pendo vs Tinder & Bumble in Kenya' },
        { href: '/dating-safety-kenya', anchorText: 'Read the Pendo Ngao Anti-Catfish Safety Standard' },
        { href: '/kenya-dating-statistics', anchorText: 'View the 2026 Kenya Online Dating Trust Report' }
      ],
      datePublished: CONTENT_PUBLISHED_DATE,
      dateModified: SITEMAP_LASTMOD
    };
  }

  const linkCatalog: Record<string, EditorialInternalLink> = {
    '/': { href: '/', anchorText: 'Pendo Kenya Home & Full Singles Directory' },
    '/nairobi-dating': { href: '/nairobi-dating', anchorText: 'Verified Nairobi Singles & Westlands Coffee Dates' },
    '/mombasa-dating': { href: '/mombasa-dating', anchorText: 'Mombasa & Nyali Coastal Singles Hub' },
    '/diani-dating': { href: '/diani-dating', anchorText: 'Diani Beach & South Coast Dating Guide' },
    '/swahili-coast-lamu-malindi-dating': { href: '/swahili-coast-lamu-malindi-dating', anchorText: 'Malindi, Watamu & Lamu Island Singles' },
    '/kisumu-dating': { href: '/kisumu-dating', anchorText: 'Kisumu Lakeside Dating & Dunga Hill Spots' },
    '/nakuru-dating': { href: '/nakuru-dating', anchorText: 'Nakuru & Section 58 Singles Hub' },
    '/eldoret-dating': { href: '/eldoret-dating', anchorText: 'Eldoret & Elgon View Singles Directory' },
    '/thika-dating': { href: '/thika-dating', anchorText: 'Thika, Ruiru & Kiambu Road Singles' },
    '/naivasha-dating': { href: '/naivasha-dating', anchorText: 'Naivasha & South Lake Weekend Dating' },
    '/nanyuki-dating': { href: '/nanyuki-dating', anchorText: 'Nanyuki & Mount Kenya Singles Guide' },
    '/nyeri-dating': { href: '/nyeri-dating', anchorText: 'Nyeri, Karatina & Central Highlands Singles' },
    '/machakos-dating': { href: '/machakos-dating', anchorText: 'Machakos, Syokimau & Kitengela Dating' },
    '/kenyan-diaspora': { href: '/kenyan-diaspora', anchorText: 'UAE, Gulf & Homecoming Diaspora Matchmaking' },
    '/diaspora-uk-usa-kenyans': { href: '/diaspora-uk-usa-kenyans', anchorText: 'Kenyans in UK, USA & Canada Singles Hub' },
    '/serious-relationships-kenya': { href: '/serious-relationships-kenya', anchorText: 'Serious Relationships & Marriage in Kenya' },
    '/christian-dating-kenya': { href: '/christian-dating-kenya', anchorText: 'Christian Singles & Faith-First Courtship' },
    '/muslim-dating-kenya': { href: '/muslim-dating-kenya', anchorText: 'Kenyan Muslim Singles & Halal Nikah' },
    '/mature-dating-over-30-kenya': { href: '/mature-dating-over-30-kenya', anchorText: 'Mature Kenyan Singles Over 30 & 40' },
    '/kilimani-mums': { href: '/kilimani-mums', anchorText: 'Kilimani Mums & Lavington Circle' },
    '/mama-wa-harrier': { href: '/mama-wa-harrier', anchorText: 'Mama wa Harrier Kenyan Boss Ladies' },
    '/ben10-dating-kenya': { href: '/ben10-dating-kenya', anchorText: 'Ben 10 Kenya Verified Young Gentlemen' },
    '/wababa-soft-life-kenya': { href: '/wababa-soft-life-kenya', anchorText: 'Wababa & Soft Life Fine Dining Circle' },
    '/campus-dating-kenya': { href: '/campus-dating-kenya', anchorText: 'Kenyan University & Campus Singles (UoN, KU, JKUAT)' },
    '/vibe-circles': { href: '/vibe-circles', anchorText: 'Kenyan Vibe Circles Quiz & Safe Meetups' },
    '/voice-lounge': { href: '/voice-lounge', anchorText: 'Live Kenyan Voice Lounges & Auntie Shosh AI' },
    '/alika-rafiki': { href: '/alika-rafiki', anchorText: 'Alika Rafiki WhatsApp Invite & Free Boost' },
    '/free-dating-kenya': { href: '/free-dating-kenya', anchorText: '100% Free Dating in Kenya (Zero Paywalls)' },
    '/tinder-bumble-alternative-kenya': { href: '/tinder-bumble-alternative-kenya', anchorText: 'Compare Pendo vs Tinder & Bumble in Kenya' },
    '/dating-safety-kenya': { href: '/dating-safety-kenya', anchorText: 'Pendo Ngao Anti-Catfish & Live Date Safety' },
    '/kenya-dating-statistics': { href: '/kenya-dating-statistics', anchorText: '2026 Kenya Online Dating Trust Report' },
    '/westlands-kilimani-karen-dating': { href: '/westlands-kilimani-karen-dating', anchorText: 'Westlands, Kilimani & Karen Upscale Nairobi Singles' },
    '/western-kenya-kakamega-bungoma-dating': { href: '/western-kenya-kakamega-bungoma-dating', anchorText: 'Kakamega, Bungoma & Western Kenya Singles' },
    '/single-parents-dating-kenya': { href: '/single-parents-dating-kenya', anchorText: 'Single Mums & Single Dads Dating in Kenya' },
    '/online-dating-tips-kenya': { href: '/online-dating-tips-kenya', anchorText: 'Kenya Online Dating Guide & First-Date Spots' },
    '/kenyan-professional-singles': { href: '/kenyan-professional-singles', anchorText: 'Kenyan Doctors, Tech & Corporate Professionals' },
    '/whatsapp-dating-groups-kenya-alternative': { href: '/whatsapp-dating-groups-kenya-alternative', anchorText: 'Safe Alternative to Kenyan WhatsApp Dating Groups' },
  };

  let clusterPaths: string[] = ['/free-dating-kenya', '/dating-safety-kenya', '/nairobi-dating', '/vibe-circles'];
  if (['/mombasa-dating', '/diani-dating', '/swahili-coast-lamu-malindi-dating'].includes(route.path)) {
    clusterPaths = ['/mombasa-dating', '/diani-dating', '/swahili-coast-lamu-malindi-dating', '/muslim-dating-kenya'];
  } else if (['/kilimani-mums', '/mama-wa-harrier', '/ben10-dating-kenya', '/wababa-soft-life-kenya', '/vibe-circles', '/westlands-kilimani-karen-dating'].includes(route.path)) {
    clusterPaths = ['/westlands-kilimani-karen-dating', '/kilimani-mums', '/mama-wa-harrier', '/ben10-dating-kenya', '/wababa-soft-life-kenya', '/vibe-circles'];
  } else if (['/serious-relationships-kenya', '/christian-dating-kenya', '/muslim-dating-kenya', '/mature-dating-over-30-kenya', '/single-parents-dating-kenya', '/kenyan-professional-singles'].includes(route.path)) {
    clusterPaths = ['/serious-relationships-kenya', '/kenyan-professional-singles', '/single-parents-dating-kenya', '/christian-dating-kenya', '/muslim-dating-kenya', '/mature-dating-over-30-kenya'];
  } else if (['/kenyan-diaspora', '/diaspora-uk-usa-kenyans'].includes(route.path)) {
    clusterPaths = ['/kenyan-diaspora', '/diaspora-uk-usa-kenyans', '/nairobi-dating', '/dating-safety-kenya'];
  } else if (['/kisumu-dating', '/nakuru-dating', '/eldoret-dating', '/naivasha-dating', '/nanyuki-dating', '/nyeri-dating', '/thika-dating', '/machakos-dating', '/campus-dating-kenya', '/western-kenya-kakamega-bungoma-dating'].includes(route.path)) {
    clusterPaths = ['/nairobi-dating', '/kisumu-dating', '/western-kenya-kakamega-bungoma-dating', '/nakuru-dating', '/eldoret-dating', '/campus-dating-kenya'];
  } else if (['/free-dating-kenya', '/tinder-bumble-alternative-kenya', '/dating-safety-kenya', '/kenya-dating-statistics', '/online-dating-tips-kenya', '/whatsapp-dating-groups-kenya-alternative'].includes(route.path)) {
    clusterPaths = ['/free-dating-kenya', '/whatsapp-dating-groups-kenya-alternative', '/online-dating-tips-kenya', '/tinder-bumble-alternative-kenya', '/dating-safety-kenya', '/kenya-dating-statistics'];
  }

  const orderedCandidatePaths = Array.from(
    new Set(['/', ...clusterPaths, '/free-dating-kenya', '/dating-safety-kenya', '/kenya-dating-statistics'])
  ).filter((p) => p !== route.path);

  const relatedLinks: EditorialInternalLink[] = orderedCandidatePaths
    .slice(0, 6)
    .map((p) => linkCatalog[p])
    .filter(Boolean);

  return {
    quickAnswerQuestion: `How does ${route.label} work on Pendo Kenya?`,
    quickAnswerText: `${route.heroSubtitle} On Pendo, ${route.label} members unlock unlimited matching, age and gender preference filtering, Live Date Safety Check-In, and Virtual Zawadi completely free with a transparent Pendo Ngao Trust Score (${route.badge}).`,
    editorialHeading: `${route.city} Local Guide & ${route.label} Matchmaking Standards`,
    editorialParagraphs: [
      `${route.description} Profiles in the ${route.label} hub are filterable by age range, gender preference, neighborhood, spoken languages (English, Swahili, Sheng), and Pendo Ngao verification level so you avoid fake accounts.`,
      `Before meeting in person in ${route.city}, couples can break the ice in a moderated Live Voice Lounge or schedule a Google Meet video pre-date, then share a timed Pendo Ngao Live Date Safety Check-In with trusted contacts.`
    ],
    highlights: [
      `Active Hub Status: ${route.badge} with zero subscription fees.`,
      `Targeted Discovery: Filter ${route.city} matches by age, gender preference & trust score.`,
      'Featured Snippets & Safety: Vetted public coffee lounges and timed date check-ins.',
      'Low-Data PWA: Toggle Data Saver anytime on Android, iOS, or desktop browsers.'
    ],
    relatedLinks,
    datePublished: CONTENT_PUBLISHED_DATE,
    dateModified: SITEMAP_LASTMOD
  };
}

export function findSeoRouteByPathOrHash(pathname: string, hash: string): SeoRouteConfig | null {
  const cleanPath = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  const directMatch = SEO_ROUTES.find(r => r.path.toLowerCase() === cleanPath);
  if (directMatch) return directMatch;

  const redirectTarget = LEGACY_REDIRECT_MAP[cleanPath];
  if (redirectTarget) {
    const redirectedMatch = SEO_ROUTES.find(r => r.path.toLowerCase() === redirectTarget.toLowerCase());
    if (redirectedMatch) return redirectedMatch;
  }

  const combined = `${cleanPath} ${(hash || '').toLowerCase()}`;
  for (const route of SEO_ROUTES) {
    const slug = route.path.replace('/', '').replace('-dating', '');
    if (combined.includes(slug) || combined.includes(route.city.toLowerCase())) {
      return route;
    }
  }
  return null;
}
