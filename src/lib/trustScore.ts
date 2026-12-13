import { UserProfile } from '../../types';

export function calculateTrustScore(profile: UserProfile): {
  total: number;
  breakdown: { label: string; points: number; earned: boolean }[];
} {
  const hasPhotoAndName = Boolean(profile.name && profile.name.trim().length >= 2 && profile.photoUrl);
  const hasRichBioAndInterests = Boolean(profile.bio && profile.bio.length >= 20 && (profile.interests?.length || 0) >= 2);
  const hasVoiceIntro = Boolean(profile.voiceUrl);
  const isSelfieVerified = Boolean(profile.isVerified);

  const breakdown = [
    { label: 'Profile Photo & Display Name', points: 25, earned: hasPhotoAndName },
    { label: 'Bio & Kenyan Interests Completed', points: 25, earned: hasRichBioAndInterests },
    { label: '15s Voice Intro Recorded', points: 20, earned: hasVoiceIntro },
    { label: 'Ngao Verified Member Badge (Admin Approved)', points: 30, earned: isSelfieVerified },
  ];

  const total = breakdown.reduce((sum, item) => sum + (item.earned ? item.points : 0), 0);
  return { total, breakdown };
}

export interface ProfileCompletionItem {
  key: string;
  label: string;
  weight: number;
  completed: boolean;
}

export function calculateProfileCompletion(profile: Partial<UserProfile>): {
  percent: number;
  items: ProfileCompletionItem[];
  missingLabels: string[];
  missing: string[];
} {
  const items: ProfileCompletionItem[] = [
    {
      key: 'photo',
      label: 'Profile photo uploaded',
      weight: 20,
      completed: Boolean(profile.photoUrl && !profile.photoUrl.includes('ui-avatars.com')),
    },
    {
      key: 'identity',
      label: 'Name & verified 18+ age',
      weight: 15,
      completed: Boolean(profile.name && profile.name.trim().length >= 2 && Number(profile.age) >= 18),
    },
    {
      key: 'location',
      label: 'City & connection preference',
      weight: 15,
      completed: Boolean(profile.location && profile.location.trim().length >= 2 && profile.lookingFor),
    },
    {
      key: 'bio',
      label: 'Biography (20+ characters)',
      weight: 20,
      completed: Boolean(profile.bio && profile.bio.trim().length >= 20),
    },
    {
      key: 'interests',
      label: 'At least 2 interests selected',
      weight: 10,
      completed: (profile.interests?.length || 0) >= 2,
    },
    {
      key: 'languages',
      label: 'Languages spoken selected',
      weight: 10,
      completed: (profile.languages?.length || 0) >= 1,
    },
    {
      key: 'vibe_or_voice',
      label: 'Vibe Circle or Voice Intro added',
      weight: 10,
      completed: Boolean(profile.vibeCircle || profile.voiceUrl),
    },
  ];

  const percent = items.reduce((acc, item) => acc + (item.completed ? item.weight : 0), 0);
  const missingLabels = items.filter((i) => !i.completed).map((i) => i.label);
  return { percent, items, missingLabels, missing: missingLabels };
}

export function calculateAgeFromBirthDate(birthDateStr: string, referenceDate = new Date()): number | null {
  if (!birthDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr.trim())) {
    return null;
  }
  const [yStr, mStr, dStr] = birthDateStr.trim().split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (
    dob.getUTCFullYear() !== year ||
    dob.getUTCMonth() !== month - 1 ||
    dob.getUTCDate() !== day
  ) {
    return null;
  }

  let age = referenceDate.getUTCFullYear() - year;
  const currentMonth = referenceDate.getUTCMonth() + 1;
  const currentDay = referenceDate.getUTCDate();
  if (currentMonth < month || (currentMonth === month && currentDay < day)) {
    age -= 1;
  }
  return age;
}

export function validateAdultBirthDate(
  birthDateStr: string,
  referenceDate = new Date()
): { ok: true; age: number; birthYear: number } | { ok: false; error: string } {
  const age = calculateAgeFromBirthDate(birthDateStr, referenceDate);
  if (age === null) {
    return { ok: false, error: 'Please enter a valid date of birth (YYYY-MM-DD).' };
  }
  if (age < 18) {
    return { ok: false, error: 'Pendo is strictly for adults aged 18 and older.' };
  }
  if (age > 99) {
    return { ok: false, error: 'Please verify your birth year (age must be between 18 and 99).' };
  }
  const birthYear = Number(birthDateStr.slice(0, 4));
  return { ok: true, age, birthYear };
}
