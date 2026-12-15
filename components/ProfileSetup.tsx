import React, { useState, useRef } from 'react';
import { UserProfile } from '../types';
import { Button } from './Button';
import { verifyPhotoGesture } from '../services/geminiService';
import { safeGetMediaStream } from '../services/compat';
import { GoogleAccountCard } from './GoogleAccountCard';
import { KENYAN_VIBE_CIRCLES } from '../src/lib/seoRoutes';
import {
  Sparkles,
  MapPin,
  Camera,
  Navigation,
  Mic,
  Square,
  Trash2,
  ShieldCheck,
  X,
  Loader2,
  CheckCircle2,
  RefreshCw,
  Info,
  Settings,
  LifeBuoy,
  AlertTriangle,
  Plus,
  Clock,
  Eye,
  FolderOpen,
  Lock,
  HardDrive,
} from 'lucide-react';
import { useToast } from './ui/ToastProvider';
import { SafeAvatar } from './ui/SafeAvatar';
import { blobToBoundedAudioDataUrl } from '../services/mediaUtils';
import { auth, deleteStorageFileByUrl, uploadProfilePhotoToStorage, USER_STORAGE_QUOTA_BYTES } from '../services/firebase';
import { calculateProfileCompletion } from '../src/lib/trustScore';
import { submitNgaoVerificationRequest } from '../services/pendoDataService';
import { callProfileAiAssist } from '../services/stage3Service';
import { PhotoAlbumsGallery } from './PhotoAlbumsGallery';
import { fetchMutedUserIds, unmuteUser } from '../services/socialService';
import type { ProfileAssistMode, ProfileAssistResult, ProfilePromptItem } from '../types';
import type { LegalTab } from './LegalSupportModal';
import { useLanguage } from '../src/contexts/LanguageContext';
import {
  GLOBAL_COUNTRIES,
  GLOBAL_LANGUAGES,
  CONNECTION_INTENTS,
  CURATED_PROFILE_PROMPTS,
  inferCountryFromCity,
  getCitiesForCountry,
  getApproximateCoordsForLocation,
} from '../src/lib/globalLocations';

interface ProfileSetupProps {
  initialProfile: UserProfile;
  onSave: (profile: UserProfile) => void;
  onOpenSettings?: () => void;
  onOpenLegal?: (tab: LegalTab) => void;
}

export const KENYAN_CITIES = [
  "Nairobi", "Mombasa", "Kisumu", "Nakuru", "Eldoret", "Thika", "Malindi", "Kitale", "Machakos",
  "Nyeri", "Naivasha", "Lamu", "Meru", "Kericho", "Kakamega", "Garissa", "Isiolo", "Embu",
  "Bungoma", "Busia", "Voi", "Kilifi", "Murang'a", "Homa Bay"
];

const CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  "Nairobi": { lat: -1.2921, lng: 36.8219 },
  "Mombasa": { lat: -4.0435, lng: 39.6682 },
  "Kisumu": { lat: -0.0917, lng: 34.7680 },
  "Nakuru": { lat: -0.3031, lng: 36.0800 },
  "Eldoret": { lat: 0.5143, lng: 35.2698 },
  "Thika": { lat: -1.0388, lng: 37.0834 },
  "Malindi": { lat: -3.2192, lng: 40.1169 },
  "Kitale": { lat: 1.0191, lng: 35.0023 },
  "Machakos": { lat: -1.5177, lng: 37.2634 },
  "Nyeri": { lat: -0.4167, lng: 36.9500 },
  "Naivasha": { lat: -0.7172, lng: 36.4310 },
  "Lamu": { lat: -2.2696, lng: 40.9020 },
  "Meru": { lat: 0.0463, lng: 37.6559 },
  "Kericho": { lat: -0.3689, lng: 35.2863 },
  "Kakamega": { lat: 0.2827, lng: 34.7519 },
  "Garissa": { lat: -0.4532, lng: 39.6461 },
  "Isiolo": { lat: 0.3546, lng: 37.5822 },
  "Embu": { lat: -0.5388, lng: 37.4587 },
  "Bungoma": { lat: 0.5635, lng: 34.5606 },
  "Busia": { lat: 0.4608, lng: 34.1115 },
  "Voi": { lat: -3.3915, lng: 38.5562 },
  "Kilifi": { lat: -3.6305, lng: 39.8499 },
  "Murang'a": { lat: -0.7167, lng: 37.1500 },
  "Homa Bay": { lat: -0.5273, lng: 34.4571 }
};

export const INTERESTS_LIST = [
  "Safari", "Afrobeats", "Tech", "Cooking", "Football", "Rugby", "Hiking",
  "Nyama Choma", "Coffee", "Art", "Politics", "Traveling", "Dancing", "Matatu Culture", "Reggae",
  "Soft Life", "Fine Dining", "Road Trips", "Gym & Fitness", "Brunch", "Jazz & Wine"
];

const LANGUAGES_LIST = Array.from(
  new Set([
    "English", "Kiswahili", "Swahili", "Sheng", "Kikuyu", "Luo", "Kamba", "Kalenjin", "Luhya", "Kisii",
    ...GLOBAL_LANGUAGES,
  ])
);

const VERIFICATION_GESTURES = [
  { id: 'peace', label: 'Peace Sign ✌️', icon: '✌️' },
  { id: 'thumbs_up', label: 'Thumbs Up 👍', icon: '👍' },
  { id: 'open_palm', label: 'Open Palm ✋', icon: '✋' },
  { id: 'ok_sign', label: 'OK Sign 👌', icon: '👌' },
];

export const ProfileSetup: React.FC<ProfileSetupProps> = ({
  initialProfile,
  onSave,
  onOpenSettings,
  onOpenLegal,
}) => {
  const toast = useToast();
  const { t, language } = useLanguage();
  const [profile, setProfile] = useState<UserProfile>(() => ({
    ...initialProfile,
    country: initialProfile?.country || inferCountryFromCity(initialProfile?.location),
    interests: initialProfile?.interests || [],
    languages: initialProfile?.languages || [],
    prompts: initialProfile?.prompts || [],
    photoUrls: initialProfile?.photoUrls || (initialProfile?.photoUrl ? [initialProfile.photoUrl] : []),
  }));
  const [ageAttested, setAgeAttested] = useState<boolean>(initialProfile?.ageAttested18Plus !== false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [enhancementSuccess, setEnhancementSuccess] = useState(false);
  const [justPolished, setJustPolished] = useState(false);
  const [aiAssistMode, setAiAssistMode] = useState<ProfileAssistMode | null>(null);
  const [pendingAiDraft, setPendingAiDraft] = useState<ProfileAssistResult | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [usingGps, setUsingGps] = useState(initialProfile.locationPrivacyMode === 'PRECISE' && !!initialProfile.coordinates);
  const [showGpsTooltip, setShowGpsTooltip] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [activeProfileTab, setActiveProfileTab] = useState<'DETAILS' | 'ALBUMS' | 'SOCIAL_PRIVACY'>('DETAILS');
  const [mutedIdsList, setMutedIdsList] = useState<string[]>(initialProfile?.mutedUserIds || []);
  const [draftPromptQuestion, setDraftPromptQuestion] = useState<string>(CURATED_PROFILE_PROMPTS[0]);
  const [draftPromptAnswer, setDraftPromptAnswer] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Audio Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(profile.voiceUrl || null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Verification State
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [verificationStep, setVerificationStep] = useState<'idle' | 'camera' | 'verifying' | 'submitted' | 'failed'>('idle');
  const [targetGesture, setTargetGesture] = useState(VERIFICATION_GESTURES[0]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const completion = calculateProfileCompletion(profile);
  const activeCountry = profile.country || inferCountryFromCity(profile.location);
  const availableCitiesForCountry = activeCountry === 'Kenya'
    ? Array.from(new Set([...KENYAN_CITIES, ...getCitiesForCountry('Kenya')]))
    : getCitiesForCountry(activeCountry);

  const resolvedUid = auth.currentUser?.uid || profile.uid || 'guest_user';
  const storageUsedBytes = profile.storageUsedBytes || 0;
  const storagePercent = Math.min(100, Math.round((storageUsedBytes / USER_STORAGE_QUOTA_BYTES) * 100));

  React.useEffect(() => {
    if (activeProfileTab !== 'SOCIAL_PRIVACY' || !auth.currentUser || auth.currentUser.isAnonymous) return;
    fetchMutedUserIds(auth.currentUser.uid)
      .then((ids) => {
        if (ids.length > 0) setMutedIdsList(ids);
      })
      .catch(() => {});
  }, [activeProfileTab]);

  React.useEffect(() => {
    if (!showPreviewModal && !showVerificationModal && !showGpsTooltip) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showPreviewModal) setShowPreviewModal(false);
        if (showGpsTooltip) setShowGpsTooltip(false);
        if (showVerificationModal) {
          if (videoRef.current && videoRef.current.srcObject) {
            const stream = videoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
          }
          setShowVerificationModal(false);
          setVerificationStep('idle');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPreviewModal, showVerificationModal, showGpsTooltip]);

  const handleInterestToggle = (interest: string) => {
    setProfile(prev => {
      const currentInterests = prev.interests || [];
      const exists = currentInterests.includes(interest);
      if (exists) {
        return { ...prev, interests: currentInterests.filter(i => i !== interest) };
      }
      if (currentInterests.length >= 5) return prev;
      return { ...prev, interests: [...currentInterests, interest] };
    });
  };

  const handleLanguageToggle = (lang: string) => {
    setProfile(prev => {
      const currentLanguages = prev.languages || [];
      const exists = currentLanguages.includes(lang);
      if (exists) {
        return { ...prev, languages: currentLanguages.filter(l => l !== lang) };
      }
      return { ...prev, languages: [...currentLanguages, lang] };
    });
  };

  const handleAIEnhance = async () => {
    await handleProfileAiStudio('ENHANCE_BIO');
  };

  const handleProfileAiStudio = async (mode: ProfileAssistMode) => {
    if (isEnhancing) return;
    setIsEnhancing(true);
    setAiAssistMode(mode);
    setEnhancementSuccess(false);
    try {
      const isSignedIn = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);
      if (isSignedIn) {
        const result = await callProfileAiAssist({
          mode,
          targetLanguage: mode === 'TRANSLATE_EN_SW'
            ? (/\b(mimi|nina|napenda|kutana|kenya|rafiki|maisha)\b/i.test(profile.bio || '') ? 'en' : 'sw')
            : undefined,
          profile,
        });
        setPendingAiDraft(result);
        return;
      }

      // Guest/local preview fallback grounded strictly in user-supplied fields
      const baseFields = {
        requiresUserApproval: true as const,
        aiGenerated: true as const,
        fallbackUsed: true,
        cached: false,
        model: 'local-preview',
        estimatedCostUsd: 0,
        remainingDailyQuota: 20,
      };

      if (mode === 'SUGGEST_INTERESTS') {
        const current = new Set(profile.interests || []);
        const available = INTERESTS_LIST.filter((item) => !current.has(item));
        const picked = available.slice(0, Math.max(0, 5 - current.size));
        setPendingAiDraft({
          ...baseFields,
          mode,
          originalText: (profile.interests || []).join(', '),
          previewText: '',
          suggestedInterests: picked,
          notes: ['Guest preview based on open Kenyan interest slots. Approve to add them.'],
        });
        return;
      }

      if (mode === 'TRANSLATE_EN_SW') {
        const base = (profile.bio || '').trim();
        const isSwahili = /\b(mimi|nina|napenda|kutana|kenya|rafiki|maisha)\b/i.test(base);
        const translated = isSwahili
          ? `Based in ${profile.location || 'Kenya'}. ${base || 'Looking for genuine connections.'}`
          : `Niko ${profile.location || 'Kenya'}. ${base || 'Natafuta uhusiano wa kweli na mazungumzo mazuri.'}`;
        setPendingAiDraft({
          ...baseFields,
          mode,
          originalText: base,
          previewText: translated,
          suggestedInterests: [],
          translationLang: isSwahili ? 'en' : 'sw',
          notes: ['Local English ↔ Kiswahili preview. Review and apply only if accurate.'],
        });
        return;
      }

      const baseBio = (profile.bio || '').trim();
      const city = profile.location || 'Kenya';
      const interestsText =
        profile.interests && profile.interests.length > 0
          ? profile.interests.slice(0, 3).join(', ')
          : 'good conversation & weekend plans';
      const polished =
        mode === 'CLARITY_GRAMMAR'
          ? (baseBio || `Based in ${city}, looking for genuine connections.`)
              .replace(/\s+/g, ' ')
              .replace(/(^\w|[.!?]\s+\w)/g, (m) => m.toUpperCase())
              .trim()
          : baseBio
          ? `${baseBio.replace(/\s+/g, ' ').trim()} Based in ${city}, enjoying ${interestsText}${profile.vibeCircle ? ` (${profile.vibeCircle})` : ''}. Looking for genuine connections.`
          : `Based in ${city} and looking for meaningful, respectful connections. Enjoying ${interestsText}.`;

      setPendingAiDraft({
        ...baseFields,
        mode,
        originalText: profile.bio || '',
        previewText: polished,
        suggestedInterests: [],
        notes: ['Preview draft grounded in your entered city and interests. Nothing saves until you confirm.'],
      });
    } catch (err: any) {
      toast.error(err?.message || 'Could not generate profile suggestion right now.');
    } finally {
      setIsEnhancing(false);
      setAiAssistMode(null);
    }
  };

  const handleApplyAiDraft = () => {
    if (!pendingAiDraft) return;
    setProfile((prev) => {
      const nextBio = pendingAiDraft.previewText ? pendingAiDraft.previewText.trim() : prev.bio;
      let nextInterests = prev.interests || [];
      if (pendingAiDraft.suggestedInterests && pendingAiDraft.suggestedInterests.length > 0) {
        const merged = [...nextInterests];
        for (const item of pendingAiDraft.suggestedInterests) {
          if (merged.length >= 5) break;
          if (!merged.includes(item)) merged.push(item);
        }
        nextInterests = merged;
      }
      return { ...prev, bio: nextBio, interests: nextInterests };
    });
    setPendingAiDraft(null);
    setEnhancementSuccess(true);
    setJustPolished(true);
    toast.success('AI draft applied to your profile form. Click Save when ready.');
    setTimeout(() => setEnhancementSuccess(false), 2000);
    setTimeout(() => setJustPolished(false), 1200);
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>, asGalleryItem = false) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const uid = auth.currentUser?.uid || profile.uid || 'guest_user';
    setIsUploadingPhoto(true);
    try {
      const { url, usedStorage } = await uploadProfilePhotoToStorage(uid, file);
      setProfile((prev) => {
        const existingPhotos = Array.isArray(prev.photoUrls) ? prev.photoUrls : [];
        if (asGalleryItem) {
          const nextGallery = [...existingPhotos.filter((p) => p !== url), url].slice(0, 6);
          return {
            ...prev,
            photoUrl: prev.photoUrl || url,
            photoUrls: nextGallery,
          };
        }
        const nextGallery = [url, ...existingPhotos.filter((p) => p !== url && p !== prev.photoUrl)].slice(0, 6);
        return { ...prev, photoUrl: url, photoUrls: nextGallery };
      });
      toast.success(
        usedStorage
          ? 'Photo uploaded securely to Firebase Storage.'
          : 'Profile photo updated and compressed for fast Kenyan mobile loading.'
      );
    } catch (err: any) {
      toast.error(err?.message || 'Could not process selected photo.');
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handleRemoveGalleryPhoto = async (photoToRemove: string) => {
    await deleteStorageFileByUrl(photoToRemove);
    setProfile((prev) => {
      const remaining = (prev.photoUrls || []).filter((p) => p !== photoToRemove);
      return {
        ...prev,
        photoUrls: remaining,
        photoUrl: prev.photoUrl === photoToRemove ? (remaining[0] || '') : prev.photoUrl,
      };
    });
    toast.info('Photo removed from profile.');
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextCountry = e.target.value;
    const countryCities = nextCountry === 'Kenya'
      ? Array.from(new Set([...KENYAN_CITIES, ...getCitiesForCountry('Kenya')]))
      : getCitiesForCountry(nextCountry);
    const nextCity = countryCities[0] || profile.location || '';
    let newCoords = profile.coordinates;
    if (!usingGps && nextCity) {
      const approx = getApproximateCoordsForLocation(nextCity, nextCountry);
      newCoords = { latitude: approx.lat, longitude: approx.lng };
    }
    setProfile({
      ...profile,
      country: nextCountry,
      location: nextCity,
      coordinates: newCoords,
    });
  };

  const handleCityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const city = e.target.value;
    let newCoords = profile.coordinates;

    if (!usingGps) {
      if (city && CITY_COORDINATES[city]) {
        newCoords = {
          latitude: CITY_COORDINATES[city].lat,
          longitude: CITY_COORDINATES[city].lng
        };
      } else if (city) {
        const approx = getApproximateCoordsForLocation(city, activeCountry);
        newCoords = { latitude: approx.lat, longitude: approx.lng };
      } else {
        newCoords = undefined;
      }
    }

    setProfile({
      ...profile,
      location: city,
      coordinates: newCoords
    });
  };

  const handleAddPrompt = () => {
    const cleanAnswer = draftPromptAnswer.trim().slice(0, 240);
    if (!cleanAnswer) return;
    setProfile((prev) => {
      const existing = prev.prompts || [];
      const filtered = existing.filter((p) => p.question !== draftPromptQuestion);
      const next: ProfilePromptItem[] = [...filtered, { question: draftPromptQuestion, answer: cleanAnswer }].slice(0, 3);
      return { ...prev, prompts: next };
    });
    setDraftPromptAnswer('');
    toast.success('Profile prompt added.');
  };

  const handleRemovePrompt = (question: string) => {
    setProfile((prev) => ({
      ...prev,
      prompts: (prev.prompts || []).filter((p) => p.question !== question),
    }));
  };

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      toast.warning("Geolocation is not supported in this browser. Pick your Kenyan city above instead.");
      return;
    }
    setGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setProfile(prev => ({
          ...prev,
          locationPrivacyMode: 'PRECISE',
          coordinates: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          }
        }));
        setUsingGps(true);
        setGettingLocation(false);
        toast.success("Location updated for local Kenyan discovery.");
      },
      (error: any) => {
        let msg = "Unable to retrieve your location.";
        if (error.code === 1) {
          msg = "Location permission denied. You can still match accurately by choosing your city above.";
        } else if (error.code === 2) {
          msg = "Location information is unavailable. Ensure GPS is enabled.";
        } else if (error.code === 3) {
          msg = "Location request timed out. Please try again.";
        }
        toast.warning(msg);
        setGettingLocation(false);
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
    );
  };

  const handleRemoveLocation = () => {
    setUsingGps(false);
    if (profile.location && CITY_COORDINATES[profile.location]) {
      setProfile(prev => ({
        ...prev,
        locationPrivacyMode: 'CITY_ONLY',
        coordinates: {
          latitude: CITY_COORDINATES[profile.location].lat,
          longitude: CITY_COORDINATES[profile.location].lng
        }
      }));
    } else {
      setProfile(prev => ({ ...prev, locationPrivacyMode: 'CITY_ONLY', coordinates: undefined }));
    }
  };

  // --- Audio Handlers ---
  const startRecording = async () => {
    try {
      const stream = await safeGetMediaStream({ audio: true });
      if (!stream) {
        throw new Error("Could not acquire microphone channel. Permissions blocked in sandboxed preview.");
      }
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        try {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const dataUrl = await blobToBoundedAudioDataUrl(audioBlob);
          setAudioUrl(dataUrl);
          setProfile(prev => ({ ...prev, voiceUrl: dataUrl }));
          toast.success('Voice intro saved to your profile.');
        } catch (err: any) {
          toast.error(err?.message || 'Could not save voice recording. Try a shorter clip under 15s.');
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      toast.warning("Microphone access is blocked or unavailable in this browser.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const deleteRecording = () => {
    setAudioUrl(null);
    setProfile(prev => ({ ...prev, voiceUrl: undefined }));
  };

  // --- Verification Handlers (Submits PENDING request; Admin confirms badge) ---
  const startVerification = async () => {
    const randomGesture = VERIFICATION_GESTURES[Math.floor(Math.random() * VERIFICATION_GESTURES.length)];
    setTargetGesture(randomGesture);
    setVerificationStep('camera');
    setShowVerificationModal(true);

    try {
      const stream = await safeGetMediaStream({ video: { facingMode: 'user' } });
      if (!stream) {
        throw new Error("Could not acquire video feed. Camera permissions are required.");
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      toast.warning("Camera permission is required for live selfie gesture verification.");
      setShowVerificationModal(false);
      setVerificationStep('idle');
    }
  };

  const captureAndVerify = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    if (context) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const imageBase64 = canvas.toDataURL('image/jpeg', 0.8);

      const stream = video.srcObject as MediaStream;
      stream?.getTracks().forEach(track => track.stop());

      setVerificationStep('verifying');

      const isMatch = await verifyPhotoGesture(imageBase64, targetGesture.label);

      if (isMatch) {
        const uid = auth.currentUser?.uid || profile.uid || 'guest_user';
        await submitNgaoVerificationRequest({
          uid,
          userName: profile.name || 'Pendo Member',
          method: 'LIVE_SELFIE',
          selfieDataUrl: imageBase64,
          aiLivenessPassed: true,
          aiLivenessNote: `Gesture ${targetGesture.label} passed liveness pre-check.`,
        }).catch(() => {});

        setVerificationStep('submitted');
        setProfile(prev => ({
          ...prev,
          verificationStatus: 'PENDING',
          verificationSubmittedAt: Date.now(),
        }));
        toast.success('Verification selfie submitted to Admin review queue!');
        setTimeout(() => {
          setShowVerificationModal(false);
        }, 2500);
      } else {
        setVerificationStep('failed');
      }
    }
  };

  const closeVerification = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
    }
    setShowVerificationModal(false);
    setVerificationStep('idle');
  };

  const verifStatus = profile.isVerified
    ? 'APPROVED'
    : profile.verificationStatus || 'UNVERIFIED';

  return (
    <div className="max-w-lg mx-auto p-6 pb-24">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-slate-900">{t.profileTitle}</h2>
        <p className="text-slate-600 text-sm">{t.profileSubtitle}</p>
      </div>

      {/* Profile Completion Meter + Preview Action */}
      <div className="mb-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              {t.dashboardProfileStrength}
            </span>
            <span className="ml-2 text-sm font-black text-rose-600 tabular-nums">{completion.percent}%</span>
          </div>
          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye size={14} aria-hidden="true" />
            <span>{t.profilePreviewBtn}</span>
          </button>
        </div>
        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-rose-500 to-emerald-500 transition-all duration-300"
            style={{ width: `${completion.percent}%` }}
          />
        </div>
        {completion.missingLabels.length > 0 && (
          <p className="text-[11px] text-slate-600">
            Next to boost visibility: <span className="font-semibold text-slate-800">{completion.missingLabels.slice(0, 2).join(' · ')}</span>
          </p>
        )}
      </div>

      {/* Section Tabs: Profile Details / Photo Albums / Social Privacy & Storage */}
      <div className="mb-6 grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-2xl" role="tablist" aria-label="Profile sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeProfileTab === 'DETAILS'}
          onClick={() => setActiveProfileTab('DETAILS')}
          className={`min-h-[44px] px-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            activeProfileTab === 'DETAILS' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Profile Details
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeProfileTab === 'ALBUMS'}
          onClick={() => setActiveProfileTab('ALBUMS')}
          className={`min-h-[44px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeProfileTab === 'ALBUMS' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FolderOpen size={14} aria-hidden="true" />
          <span>Photo Albums</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeProfileTab === 'SOCIAL_PRIVACY'}
          onClick={() => setActiveProfileTab('SOCIAL_PRIVACY')}
          className={`min-h-[44px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeProfileTab === 'SOCIAL_PRIVACY' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Lock size={14} aria-hidden="true" />
          <span>Social Privacy</span>
        </button>
      </div>

      {activeProfileTab === 'ALBUMS' && (
        <div className="mb-6">
          <PhotoAlbumsGallery
            ownerId={resolvedUid}
            ownerName={profile.name || 'You'}
            viewerId={resolvedUid}
            viewerName={profile.name || 'You'}
            isOwner={true}
            currentUserStorageBytes={storageUsedBytes}
            defaultVisibility={profile.albumVisibilityDefault || 'PUBLIC'}
            onSetProfilePhoto={(url) => {
              setProfile((prev) => ({
                ...prev,
                photoUrl: url,
                photoUrls: Array.from(new Set([url, ...(prev.photoUrls || [])])).slice(0, 6),
              }));
              toast.success('Profile photo updated! Click Save in Profile Details to persist.');
            }}
            onNotify={(msg, tone) => {
              if (tone === 'error') toast.error(msg);
              else if (tone === 'info') toast.info(msg);
              else toast.success(msg);
            }}
          />
        </div>
      )}

      {activeProfileTab === 'SOCIAL_PRIVACY' && (
        <div className="mb-6 space-y-5">
          {/* 250 MB Media Storage Meter */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <HardDrive size={15} className="text-rose-600" aria-hidden="true" />
                Media Storage Quota
              </span>
              <span className="text-xs font-mono font-bold tabular-nums text-slate-700">
                {(storageUsedBytes / (1024 * 1024)).toFixed(1)} MB / 250 MB
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  storagePercent > 90 ? 'bg-rose-600' : 'bg-emerald-500'
                }`}
                style={{ width: `${storagePercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Covers profile photos, feed attachments, stories, and albums. 100% free on Pendo.
            </p>
          </div>

          {/* Default Privacy Settings */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">Social Visibility &amp; Tagging Defaults</h3>

            <div>
              <label htmlFor="privacy-posts-default" className="block text-xs font-bold text-slate-700 mb-1">
                Default Post Visibility
              </label>
              <select
                id="privacy-posts-default"
                value={profile.profilePostVisibility || 'PUBLIC'}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    profilePostVisibility: e.target.value as 'PUBLIC' | 'CONNECTIONS',
                  }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="PUBLIC">Public (Discoverable on Social Feed)</option>
                <option value="CONNECTIONS">Connections Only</option>
              </select>
            </div>

            <div>
              <label htmlFor="privacy-stories-default" className="block text-xs font-bold text-slate-700 mb-1">
                Default 24h Story Visibility
              </label>
              <select
                id="privacy-stories-default"
                value={profile.storyVisibilityDefault || 'PUBLIC'}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    storyVisibilityDefault: e.target.value as 'PUBLIC' | 'CONNECTIONS' | 'FOLLOWERS',
                  }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="PUBLIC">Public</option>
                <option value="FOLLOWERS">Followers</option>
                <option value="CONNECTIONS">Connections Only</option>
              </select>
            </div>

            <div>
              <label htmlFor="privacy-albums-default" className="block text-xs font-bold text-slate-700 mb-1">
                Default Photo Album Visibility
              </label>
              <select
                id="privacy-albums-default"
                value={profile.albumVisibilityDefault || 'PUBLIC'}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    albumVisibilityDefault: e.target.value as 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE',
                  }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="PUBLIC">Public Gallery</option>
                <option value="CONNECTIONS">Connections Only</option>
                <option value="PRIVATE">Private (Only Me)</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div>
                <p className="text-xs font-bold text-slate-900">Allow Connections to Tag Me</p>
                <p className="text-[11px] text-slate-500">Only accepted connections can tag your profile in posts.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={profile.allowTagging !== false}
                aria-label="Allow Connections to Tag Me"
                onClick={() =>
                  setProfile((prev) => ({ ...prev, allowTagging: prev.allowTagging === false }))
                }
                className={`min-h-[44px] min-w-[68px] px-3 rounded-xl text-xs font-extrabold cursor-pointer ${
                  profile.allowTagging !== false ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {profile.allowTagging !== false ? 'Allowed' : 'Off'}
              </button>
            </div>
          </div>

          {/* Muted Accounts */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">Muted Accounts ({mutedIdsList.length})</h3>
            {mutedIdsList.length === 0 ? (
              <p className="text-xs text-slate-500">You have not muted any accounts.</p>
            ) : (
              <div className="space-y-2">
                {mutedIdsList.map((mId) => (
                  <div key={mId} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-xs font-mono text-slate-700 truncate">{mId}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await unmuteUser(resolvedUid, mId);
                        setMutedIdsList((prev) => prev.filter((id) => id !== mId));
                        setProfile((prev) => ({
                          ...prev,
                          mutedUserIds: (prev.mutedUserIds || []).filter((id) => id !== mId),
                        }));
                        toast.info('Account unmuted.');
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      Unmute
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Button
            onClick={() => {
              onSave({
                ...profile,
                country: activeCountry,
                preferredLanguage: language,
                ageVerified: true,
                ageAttested18Plus: true,
                profileCompletionPercent: completion.percent,
              });
            }}
            className="w-full"
          >
            Save Social Privacy Preferences
          </Button>
        </div>
      )}

      {activeProfileTab === 'DETAILS' && (
      <div className="space-y-6">
        {/* Primary Photo Upload */}
        <div className="flex flex-col items-center gap-3">
          <div className="relative group cursor-pointer" onClick={triggerFileInput}>
            <div className={`w-32 h-32 rounded-full overflow-hidden border-4 shadow-xl bg-slate-100 relative transition-colors duration-300 ${profile.isVerified ? 'border-emerald-500 ring-4 ring-emerald-100' : 'border-white'}`}>
              <SafeAvatar src={profile.photoUrl} alt={profile.name || 'Profile'} name={profile.name || 'Pendo'} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <span className="text-white text-xs font-medium">{isUploadingPhoto ? 'Uploading...' : 'Change'}</span>
              </div>
            </div>

            {profile.isVerified && (
              <div className="absolute top-0 right-0 bg-emerald-500 text-white p-1.5 rounded-full border-2 border-white shadow-sm z-10" title="Admin-Verified Pendo Ngao Profile">
                <ShieldCheck size={16} fill="currentColor" />
              </div>
            )}

            <button
              type="button"
              aria-label="Upload profile photo"
              disabled={isUploadingPhoto}
              className="absolute bottom-0 right-0 bg-rose-600 p-2.5 rounded-full text-white shadow-lg hover:bg-rose-700 transition-colors z-10"
            >
              {isUploadingPhoto ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} aria-hidden="true" />}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Upload profile photo file"
              className="hidden"
              onChange={(e) => handlePhotoUpload(e, false)}
            />
          </div>

          {/* Multi-photo gallery strip */}
          <div className="w-full">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-600">Profile Gallery ({(profile.photoUrls || []).length}/6)</span>
              {(profile.photoUrls || []).length < 6 && (
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="text-xs font-bold text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} /> Add Photo
                </button>
              )}
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Add gallery photo"
                className="hidden"
                onChange={(e) => handlePhotoUpload(e, true)}
              />
            </div>
            {(profile.photoUrls || []).length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {(profile.photoUrls || []).map((url, idx) => (
                  <div key={`${idx}_${url.slice(0, 24)}`} className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img src={url} alt={`Profile gallery photo ${idx + 1}`} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemoveGalleryPhoto(url)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white hover:bg-rose-600 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                    {url === profile.photoUrl && (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-bold text-white">
                        Primary
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Ngao Verification Status Card */}
        <div className={`border rounded-xl p-4 flex items-center justify-between gap-3 transition-colors duration-300 ${
          verifStatus === 'APPROVED'
            ? 'bg-emerald-50 border-emerald-200'
            : verifStatus === 'PENDING'
            ? 'bg-amber-50 border-amber-200'
            : verifStatus === 'REJECTED'
            ? 'bg-rose-50 border-rose-200'
            : 'bg-slate-50 border-slate-200'
        }`}>
          <div>
            <h3 className="font-bold text-sm flex items-center gap-1.5 text-slate-900">
              <ShieldCheck size={18} className={verifStatus === 'APPROVED' ? "text-emerald-600" : "text-slate-500"} />
              {verifStatus === 'APPROVED' && 'Ngao Verified Member'}
              {verifStatus === 'PENDING' && 'Verification Pending Review'}
              {verifStatus === 'REJECTED' && 'Verification Needs Resubmission'}
              {verifStatus === 'UNVERIFIED' && 'Pendo Ngao Verification'}
            </h3>
            <p className="text-xs mt-1 text-slate-600">
              {verifStatus === 'APPROVED' && 'Confirmed by Pendo Admin review.'}
              {verifStatus === 'PENDING' && 'Your private selfie was received and is awaiting Admin confirmation.'}
              {verifStatus === 'REJECTED' && (profile.verificationNote || 'Please submit a clear front-camera gesture selfie.')}
              {verifStatus === 'UNVERIFIED' && 'Submit a live gesture selfie for Admin verification review.'}
            </p>
          </div>
          {verifStatus === 'APPROVED' ? (
            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1.5 rounded-full border border-emerald-200 flex items-center gap-1 shrink-0">
              <CheckCircle2 size={12} /> Verified
            </span>
          ) : verifStatus === 'PENDING' ? (
            <span className="bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1.5 rounded-full border border-amber-200 flex items-center gap-1 shrink-0">
              <Clock size={12} /> Pending
            </span>
          ) : (
            <button
              type="button"
              onClick={startVerification}
              className="bg-slate-900 text-white text-xs font-bold px-4 py-2.5 min-h-[44px] rounded-xl hover:bg-slate-800 shadow-md transition-colors cursor-pointer shrink-0"
            >
              Verify Me
            </button>
          )}
        </div>

        {/* Profile Discovery Visibility Toggle */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Eye size={18} className="text-rose-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-slate-900">Show My Profile in Discovery</p>
              <p className="text-xs text-slate-600">
                Turn off anytime to pause discovery without losing existing matches.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.isDiscoverable !== false}
            aria-label="Toggle Profile Discovery Visibility"
            onClick={() => setProfile(prev => ({ ...prev, isDiscoverable: prev.isDiscoverable === false }))}
            className={`min-h-[44px] min-w-[72px] px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
              profile.isDiscoverable !== false ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {profile.isDiscoverable !== false ? 'Visible' : 'Hidden'}
          </button>
        </div>

        {/* Basic Info */}
        <div className="space-y-4">
          <div>
            <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-1">Name</label>
            <input 
              id="profile-name"
              type="text" 
              value={profile.name}
              onChange={(e) => setProfile({...profile, name: e.target.value})}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none transition-colors"
              placeholder="e.g. Kamau"
            />
          </div>

          <div>
            <label htmlFor="profile-age" className="block text-sm font-medium text-slate-700 mb-1">Age (Must be 18+)</label>
            <input 
              id="profile-age"
              type="number" 
              min={18}
              max={99}
              value={profile.age === 0 ? '' : profile.age}
              onChange={(e) => {
                setValidationError(null);
                const raw = e.target.value;
                const parsed = raw === '' ? 0 : parseInt(raw, 10);
                setProfile({ ...profile, age: Number.isFinite(parsed) ? parsed : 0 });
              }}
              className={`w-full px-4 py-3 rounded-xl border outline-none ${
                profile.age > 0 && profile.age < 18
                  ? 'border-rose-500 bg-rose-50/40 focus:ring-1 focus:ring-rose-500'
                  : 'border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
              }`}
            />
            {profile.age > 0 && profile.age < 18 && (
              <p className="text-xs font-bold text-rose-600 mt-1" role="alert">
                Pendo is strictly for adults aged 18 and older.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">I Identify As</label>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Your Gender">
                {['Female', 'Male', 'Non-binary'].map((option) => {
                  const label = option === 'Female' ? 'Woman' : option === 'Male' ? 'Man' : 'Non-binary';
                  const isActive = (profile.gender || '').toLowerCase() === option.toLowerCase();
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setProfile({ ...profile, gender: option })}
                      className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="profile-looking-for" className="block text-sm font-medium text-slate-700 mb-1.5">Interested In</label>
              <select
                id="profile-looking-for"
                aria-label="Interested In"
                value={profile.lookingFor || 'Everyone'}
                onChange={(e) => setProfile({ ...profile, lookingFor: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none bg-white text-sm font-medium text-slate-800"
              >
                <option value="Everyone">Everyone</option>
                <option value="Women">Women</option>
                <option value="Men">Men</option>
                <option value="Non-binary">Non-binary</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="profile-zodiac" className="block text-sm font-medium text-slate-700 mb-1">Zodiac Sign</label>
            <select 
              id="profile-zodiac"
              value={profile.zodiacSign || ''}
              onChange={(e) => setProfile({...profile, zodiacSign: e.target.value})}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none bg-white"
            >
              <option value="">Select Zodiac...</option>
              {['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'].map(z => (
                <option key={z} value={z}>{z}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="profile-vibe-circle" className="block text-sm font-medium text-slate-700 mb-1">Kenyan Vibe Circle</label>
            <select 
              id="profile-vibe-circle"
              value={profile.vibeCircle || ''}
              onChange={(e) => setProfile({...profile, vibeCircle: e.target.value})}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none bg-white"
            >
              <option value="">Select Your Kenyan Vibe...</option>
              {KENYAN_VIBE_CIRCLES.filter(v => v !== 'All Vibes').map(vibe => (
                <option key={vibe} value={vibe}>{vibe}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="profile-connection-intent" className="block text-sm font-medium text-slate-700 mb-1">
              {t.discoveryIntentLabel}
            </label>
            <select
              id="profile-connection-intent"
              value={profile.connectionIntent || ''}
              onChange={(e) => setProfile({ ...profile, connectionIntent: e.target.value })}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none bg-white"
            >
              <option value="">Select Connection Intent...</option>
              {CONNECTION_INTENTS.map((intent) => (
                <option key={intent} value={intent}>{intent}</option>
              ))}
            </select>
          </div>

          {/* Global Location Section */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <MapPin size={16} className="text-rose-500" aria-hidden="true" /> Global Location Details
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="profile-country" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.discoveryCountryLabel}
                </label>
                <select
                  id="profile-country"
                  value={activeCountry}
                  onChange={handleCountryChange}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none bg-white text-sm"
                >
                  {GLOBAL_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.name}>{c.name}</option>
                  ))}
                  {!GLOBAL_COUNTRIES.some((c) => c.name === activeCountry) && (
                    <option value={activeCountry}>{activeCountry}</option>
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="profile-city" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.discoveryCityLabel}
                </label>
                <select 
                  id="profile-city"
                  value={profile.location}
                  onChange={handleCityChange}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none bg-white text-sm"
                >
                  <option value="">Select...</option>
                  {availableCitiesForCountry.map(city => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                  {profile.location && !availableCitiesForCountry.includes(profile.location) && (
                    <option value={profile.location}>{profile.location}</option>
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="profile-neighborhood" className="block text-xs font-medium text-slate-700 mb-1">Neighborhood (Optional)</label>
                <input 
                  id="profile-neighborhood"
                  type="text"
                  value={profile.neighborhood || ''}
                  onChange={(e) => setProfile({...profile, neighborhood: e.target.value})}
                  placeholder="e.g. Westlands, Soho..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 outline-none bg-white text-sm"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200">
               <div className="flex items-center justify-between mb-3 relative">
                 <div className="flex flex-col relative z-0">
                     <span className="text-xs font-medium text-slate-700 flex items-center gap-1">
                       <Navigation size={12} aria-hidden="true" /> High Accuracy GPS
                       <button 
                         type="button" 
                         onClick={() => setShowGpsTooltip(!showGpsTooltip)}
                         className="text-slate-600 hover:text-rose-600 transition-colors cursor-pointer"
                         aria-label="GPS Info"
                       >
                         <Info size={12} aria-hidden="true" />
                       </button>
                     </span>
                     <span className="text-[10px] text-slate-600">
                        {usingGps ? "Using precise device location" : "Using selected city center"}
                     </span>
                 </div>
                 
                 {/* Tooltip */}
                 {showGpsTooltip && (
                   <div className="absolute top-full left-0 mt-2 z-20 w-64 p-3 bg-slate-900 text-white text-xs rounded-xl shadow-xl animate-fade-in border border-slate-700">
                      <div className="space-y-2">
                        <div>
                          <span className="font-bold text-green-400 block mb-0.5">High Accuracy (GPS)</span>
                          <span className="text-slate-300 leading-snug">Shares your precise device location for exact distance matching with others.</span>
                        </div>
                        <div className="w-full h-px bg-slate-700"></div>
                        <div>
                          <span className="font-bold text-slate-300 block mb-0.5">City Center</span>
                          <span className="text-slate-300 leading-snug">Uses the approximate location of your selected city. Better for privacy.</span>
                        </div>
                      </div>
                      <div className="absolute -top-1.5 left-9 w-3 h-3 bg-slate-900 border-t border-l border-slate-700 rotate-45"></div>
                      <button 
                        type="button"
                        onClick={() => setShowGpsTooltip(false)}
                        aria-label="Close GPS info"
                        className="absolute top-2 right-2 text-slate-300 hover:text-white p-1 cursor-pointer"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                   </div>
                 )}
                 
                 {/* Toggle Switch */}
                 <button 
                    type="button"
                    role="switch"
                    aria-checked={usingGps}
                    aria-label="Toggle High Accuracy GPS"
                    disabled={gettingLocation}
                    onClick={() => usingGps ? handleRemoveLocation() : handleGetLocation()}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${usingGps ? 'bg-rose-600' : 'bg-slate-300'} ${gettingLocation ? 'opacity-70 cursor-wait' : ''}`}
                    title={usingGps ? "Disable GPS" : "Enable GPS"}
                 >
                    <span 
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ease-in-out ${usingGps ? 'translate-x-6' : 'translate-x-1'}`} 
                    />
                 </button>
               </div>
               
               {usingGps && (
                  <button
                    type="button"
                    onClick={handleGetLocation}
                    disabled={gettingLocation}
                    className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 hover:text-rose-600 transition-colors"
                  >
                     <RefreshCw size={12} className={gettingLocation ? "animate-spin" : ""} />
                     {gettingLocation ? "Updating..." : "Refresh Current Location"}
                  </button>
               )}
               
               {gettingLocation && (
                   <div className="text-center text-xs text-slate-500 py-2">
                       <Loader2 size={14} className="animate-spin inline mr-1" /> Locating...
                   </div>
               )}
            </div>
          </div>
        </div>

        {/* Bio Section */}
        <div>
          <label htmlFor="profile-bio" className="block text-sm font-medium text-slate-700 mb-1">About You</label>
          <div className="relative">
            <textarea 
              id="profile-bio"
              value={profile.bio}
              disabled={isEnhancing}
              onChange={(e) => setProfile({...profile, bio: e.target.value})}
              className={`w-full px-4 py-3 rounded-xl border outline-none min-h-[120px] transition-all duration-500 
                ${isEnhancing 
                    ? 'bg-slate-50 text-slate-500 border-slate-200' 
                    : justPolished 
                        ? 'bg-green-50 text-slate-900 border-green-400 ring-1 ring-green-400' 
                        : 'bg-white border-slate-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
                }
              `}
              placeholder="Tell us about yourself..."
            />
            <button 
              type="button"
              onClick={handleAIEnhance}
              disabled={isEnhancing || !profile.bio}
              className={`absolute bottom-3 right-3 text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 transition-all disabled:opacity-50 cursor-pointer ${
                  enhancementSuccess 
                    ? 'bg-green-100 text-green-800' 
                    : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
              }`}
            >
              {isEnhancing && aiAssistMode === 'ENHANCE_BIO' ? (
                  <>
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    Drafting...
                  </>
              ) : enhancementSuccess ? (
                  <>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Applied!
                  </>
              ) : (
                  <>
                    <Sparkles size={14} aria-hidden="true" />
                    AI Polish
                  </>
              )}
            </button>
          </div>

          {/* Stage 3 Module 4: Pendo AI Profile Studio (Explicit Preview & Confirmation) */}
          <div className="mt-3 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
                <Sparkles size={14} className="text-indigo-600" aria-hidden="true" />
                Pendo AI Profile Studio
              </span>
              <span className="text-[10px] font-bold text-indigo-700">
                Preview only · Saves after your confirmation
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { mode: 'ENHANCE_BIO', label: 'Enhance Bio' },
                  { mode: 'CLARITY_GRAMMAR', label: 'Clarity & Grammar' },
                  { mode: 'TRANSLATE_EN_SW', label: 'EN ↔ Kiswahili' },
                  { mode: 'SUGGEST_INTERESTS', label: 'Suggest Hobbies' },
                ] as const
              ).map((action) => (
                <button
                  key={action.mode}
                  type="button"
                  disabled={isEnhancing}
                  onClick={() => handleProfileAiStudio(action.mode)}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {isEnhancing && aiAssistMode === action.mode ? 'Working...' : action.label}
                </button>
              ))}
            </div>

            {pendingAiDraft && (
              <div className="bg-white rounded-xl border border-indigo-300 p-3 space-y-2.5 animate-fade-in">
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                  <span>AI Draft Preview · Confirm Before Applying</span>
                  {pendingAiDraft.fallbackUsed && <span className="text-amber-700">Offline/Fallback Draft</span>}
                </div>
                {pendingAiDraft.previewText && (
                  <p className="text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-2.5 leading-relaxed">
                    {pendingAiDraft.previewText}
                  </p>
                )}
                {pendingAiDraft.suggestedInterests && pendingAiDraft.suggestedInterests.length > 0 && (
                  <p className="text-xs text-slate-800">
                    <span className="font-bold">Suggested Interests:</span>{' '}
                    {pendingAiDraft.suggestedInterests.join(' · ')}
                  </p>
                )}
                {pendingAiDraft.notes && pendingAiDraft.notes.length > 0 && (
                  <p className="text-[11px] text-slate-500">{pendingAiDraft.notes.join(' · ')}</p>
                )}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleApplyAiDraft}
                    className="min-h-[36px] px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Apply Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingAiDraft(null)}
                    className="min-h-[36px] px-3.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Voice Intro Section */}
        <div className="bg-rose-50 rounded-xl p-4 border border-rose-100">
          <span className="block text-sm font-bold text-rose-800 mb-2 flex items-center gap-2">
            <Mic size={16} aria-hidden="true" /> Voice Intro
          </span>
          <p className="text-xs text-rose-800 mb-3">Record a short greeting (max 15s) to let matches hear your voice.</p>
          
          <div className="flex items-center gap-3">
            {!audioUrl ? (
              <button 
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                className={`flex-1 py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  isRecording 
                    ? 'bg-red-600 text-white animate-pulse' 
                    : 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-100'
                }`}
              >
                {isRecording ? (
                  <> <Square size={16} fill="currentColor" aria-hidden="true" /> Stop Recording </>
                ) : (
                  <> <Mic size={16} aria-hidden="true" /> Record Intro </>
                )}
              </button>
            ) : (
              <div className="flex-1 flex items-center gap-2 bg-white p-2 rounded-lg border border-rose-200">
                <audio src={audioUrl} controls className="w-full h-8" />
                <button 
                  type="button"
                  onClick={deleteRecording}
                  className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-full cursor-pointer"
                  title="Delete recording"
                  aria-label="Delete voice intro"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Languages */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Languages Spoken</label>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES_LIST.map(lang => (
              <button
                key={lang}
                onClick={() => handleLanguageToggle(lang)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                  (profile.languages || []).includes(lang)
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>

        {/* Interests */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Interests (Pick up to 5)</label>
          <div className="flex flex-wrap gap-2">
            {INTERESTS_LIST.map(interest => (
              <button
                key={interest}
                type="button"
                onClick={() => handleInterestToggle(interest)}
                className={`px-4 py-2 rounded-full text-sm transition-all cursor-pointer ${
                  (profile.interests || []).includes(interest)
                    ? 'bg-rose-600 text-white shadow-md'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {interest}
              </button>
            ))}
          </div>
        </div>

        {/* Profile Prompts (Up to 3 Authentic Conversation Starters) */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{t.profilePromptsTitle}</h3>
            <p className="text-xs text-slate-600">{t.profilePromptsSubtitle}</p>
          </div>

          {(profile.prompts || []).length > 0 && (
            <div className="space-y-2">
              {(profile.prompts || []).map((prompt) => (
                <div key={prompt.question} className="bg-white border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-rose-700">{prompt.question}</p>
                    <p className="text-xs text-slate-800 mt-0.5 leading-relaxed">{prompt.answer}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePrompt(prompt.question)}
                    aria-label={`Remove prompt ${prompt.question}`}
                    className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg cursor-pointer shrink-0"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {(profile.prompts || []).length < 3 && (
            <div className="space-y-2 pt-1">
              <label htmlFor="profile-prompt-question" className="block text-xs font-semibold text-slate-700">
                Choose a prompt ({(profile.prompts || []).length}/3)
              </label>
              <select
                id="profile-prompt-question"
                value={draftPromptQuestion}
                onChange={(e) => setDraftPromptQuestion(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 outline-none focus:border-rose-500"
              >
                {CURATED_PROFILE_PROMPTS.map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
              <label htmlFor="profile-prompt-answer" className="sr-only">Prompt Answer</label>
              <textarea
                id="profile-prompt-answer"
                rows={2}
                maxLength={240}
                value={draftPromptAnswer}
                onChange={(e) => setDraftPromptAnswer(e.target.value)}
                placeholder="Write a genuine, concise response (max 240 chars)..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 outline-none focus:border-rose-500"
              />
              <button
                type="button"
                onClick={handleAddPrompt}
                disabled={!draftPromptAnswer.trim()}
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add Prompt</span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile Data Saver Mode (Safaricom / Airtel Low-Data Toggle) */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">Mobile Data Saver Mode</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Compresses profile thumbnails & pauses heavy animations to save Kenyan mobile bundles.
            </p>
          </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(profile.dataSaverEnabled)}
              aria-label="Toggle Mobile Data Saver Mode"
              onClick={() =>
                setProfile((prev) => ({
                  ...prev,
                  dataSaverEnabled: !prev.dataSaverEnabled,
                  ageVerified: (prev.age || 18) >= 18,
                }))
              }
              className={`min-h-[44px] min-w-[68px] px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                profile.dataSaverEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              {profile.dataSaverEnabled ? 'ON' : 'OFF'}
            </button>
        </div>

        {/* Google Account & Profile Sync Card */}
        <div className="pt-2">
          <GoogleAccountCard />
        </div>

        {/* Strict 18+ Adult Attestation & Terms */}
        <label className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
          <input
            type="checkbox"
            checked={ageAttested}
            onChange={(e) => {
              setValidationError(null);
              setAgeAttested(e.target.checked);
            }}
            className="mt-0.5 w-4 h-4 accent-rose-600 rounded shrink-0"
          />
          <span className="text-xs text-slate-700 leading-relaxed">
            I confirm that I am at least <strong>18 years old</strong> and agree to Pendo&apos;s{' '}
            {onOpenLegal ? (
              <>
                <button type="button" onClick={() => onOpenLegal('TERMS')} className="text-rose-600 font-bold underline cursor-pointer">
                  Terms &amp; 18+ Rules
                </button>{' '}
                and{' '}
                <button type="button" onClick={() => onOpenLegal('PRIVACY')} className="text-rose-600 font-bold underline cursor-pointer">
                  Privacy Policy
                </button>
              </>
            ) : (
              'Terms & Privacy Policy'
            )}
            .
          </span>
        </label>

        {validationError && (
          <div role="alert" className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        <Button
          onClick={() => {
            const cleanName = (profile.name || '').trim();
            if (cleanName.length < 2) {
              const msg = 'Please enter a display name of at least 2 characters.';
              setValidationError(msg);
              toast.error(msg);
              return;
            }
            if (!Number.isFinite(profile.age) || profile.age < 18 || profile.age > 99) {
              const msg = 'Pendo is strictly for verified adults aged 18 to 99.';
              setValidationError(msg);
              toast.error(msg);
              return;
            }
            if (!ageAttested) {
              const msg = 'Please confirm that you are 18+ and accept Pendo community terms.';
              setValidationError(msg);
              toast.error(msg);
              return;
            }
            setValidationError(null);
            onSave({
              ...profile,
              country: activeCountry,
              preferredLanguage: language,
              name: cleanName,
              ageVerified: true,
              ageAttested18Plus: true,
              profileCompletionPercent: completion.percent,
              birthYear: new Date().getFullYear() - profile.age,
              coordinates: usingGps ? profile.coordinates : undefined,
              locationPrivacyMode: usingGps ? 'PRECISE' : 'CITY_ONLY',
            });
          }}
          className="w-full mt-2"
        >
          {t.profileSaveBtn}
        </Button>

        {(onOpenSettings || onOpenLegal) && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <Settings size={14} aria-hidden="true" />
                <span>Account &amp; Privacy Settings</span>
              </button>
            )}
            {onOpenLegal && (
              <button
                type="button"
                onClick={() => onOpenLegal('SUPPORT')}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <LifeBuoy size={14} aria-hidden="true" />
                <span>Help &amp; Support</span>
              </button>
            )}
          </div>
        )}
      </div>
      )}

      {/* Public Profile Preview Modal */}
      {showPreviewModal && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.profilePreviewTitle}
          onClick={() => setShowPreviewModal(false)}
        >
          <div
            className="bg-white w-full max-w-md max-h-[88vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-60 bg-slate-200 shrink-0">
              <SafeAvatar
                src={profile.photoUrl}
                name={profile.name || 'Pendo Member'}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                aria-label="Close Public Profile Preview"
                className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
              >
                <X size={20} aria-hidden="true" />
              </button>
              <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-bold">
                {t.profilePreviewTitle}
              </span>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-black text-slate-900">
                    {profile.name || 'Your Name'}, {profile.age || 18}
                  </h3>
                  {profile.isVerified ? (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                      Ngao Verified
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                      {verifStatus === 'PENDING' ? 'Verification Pending' : 'Unverified'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {profile.location || 'City'}, {activeCountry}
                  {profile.neighborhood ? ` · ${profile.neighborhood}` : ''}
                  {profile.connectionIntent ? ` · ${profile.connectionIntent}` : ''}
                </p>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{profile.bio || 'No bio added yet.'}</p>

              {(profile.prompts || []).length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Prompts</p>
                  {(profile.prompts || []).map((p) => (
                    <div key={p.question} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-[11px] font-bold text-rose-700">{p.question}</p>
                      <p className="text-xs text-slate-800 mt-0.5">{p.answer}</p>
                    </div>
                  ))}
                </div>
              )}

              {(profile.photoUrls || []).length > 1 && (
                <div className="grid grid-cols-3 gap-2">
                  {(profile.photoUrls || []).map((url, idx) => (
                    <SafeAvatar
                      key={idx}
                      src={url}
                      name={`${profile.name || 'Profile'} ${idx + 1}`}
                      loading="lazy"
                      className="w-full aspect-square rounded-xl object-cover border border-slate-200"
                    />
                  ))}
                </div>
              )}

              {(profile.languages || []).length > 0 && (
                <p className="text-xs text-slate-700">
                  <span className="font-bold text-slate-900">Languages:</span> {profile.languages.join(' · ')}
                </p>
              )}

              {(profile.interests || []).length > 0 && (
                <p className="text-xs text-slate-700">
                  <span className="font-bold text-slate-900">Interests:</span> {profile.interests.join(' · ')}
                </p>
              )}

              <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-3">
                Private privacy guard: email, birth year, GPS coordinates, and selfie files never appear publicly.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Verification Modal */}
      {showVerificationModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ngao Live Selfie Verification"
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-6 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
        >
          <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden relative shadow-2xl">
            <button type="button" onClick={closeVerification} aria-label="Close selfie verification" className="absolute top-4 right-4 z-10 p-2 bg-black/40 hover:bg-black/60 rounded-full text-white transition-colors cursor-pointer">
              <X size={20} aria-hidden="true" />
            </button>
            
            {verificationStep === 'camera' && (
              <div className="relative bg-black">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-[450px] object-cover" />
                <div className="absolute inset-0 flex flex-col items-center justify-between p-6 pointer-events-none">
                  <div className="bg-black/50 text-white px-4 py-2 rounded-full text-sm font-medium backdrop-blur-sm">
                    Mimic this gesture
                  </div>
                  <div className="flex flex-col items-center gap-3 mb-10 animate-bounce">
                     <div className="text-7xl drop-shadow-xl">{targetGesture.icon}</div>
                     <div className="text-2xl font-bold text-white drop-shadow-md bg-black/30 px-3 py-1 rounded-lg">{targetGesture.label}</div>
                  </div>
                </div>
                <div className="absolute bottom-8 left-0 right-0 flex justify-center pointer-events-auto">
                  <button 
                    onClick={captureAndVerify}
                    className="w-16 h-16 rounded-full border-4 border-white bg-white/20 hover:bg-white/40 flex items-center justify-center transition-all active:scale-95"
                    aria-label="Take Photo"
                  >
                    <div className="w-12 h-12 rounded-full bg-white shadow-inner"></div>
                  </button>
                </div>
              </div>
            )}
            
            {verificationStep === 'verifying' && (
              <div className="h-[450px] flex flex-col items-center justify-center p-8 bg-slate-900 text-white text-center">
                <div className="relative">
                  <div className="absolute inset-0 bg-blue-500 blur-xl opacity-20 rounded-full animate-pulse"></div>
                  <Loader2 size={48} className="animate-spin text-blue-500 mb-6 relative z-10" />
                </div>
                <h3 className="text-xl font-bold mb-2">Analyzing Gesture...</h3>
                <p className="text-slate-400">Checking live pose before queueing for Admin confirmation.</p>
              </div>
            )}
            
            {verificationStep === 'submitted' && (
               <div className="h-[450px] flex flex-col items-center justify-center p-8 bg-gradient-to-br from-amber-500 to-orange-600 text-white text-center">
                 <div className="w-24 h-24 bg-white text-amber-600 rounded-full flex items-center justify-center mb-6 shadow-2xl">
                   <Clock size={48} />
                 </div>
                 <h3 className="text-2xl font-bold mb-2">Submitted for Review</h3>
                 <p className="text-amber-50 text-sm">Liveness check passed! An administrator will review and issue your Ngao Verified badge shortly.</p>
               </div>
            )}
            
            {verificationStep === 'failed' && (
               <div className="h-[450px] flex flex-col items-center justify-center p-8 bg-slate-900 text-white text-center">
                 <div className="text-6xl mb-6">😕</div>
                 <h3 className="text-xl font-bold mb-2">Couldn't verify</h3>
                 <p className="text-slate-400 mb-8 max-w-[200px] mx-auto">We couldn't clearly see the <strong>{targetGesture.label}</strong> gesture. Please try again.</p>
                 <button 
                   onClick={startVerification}
                   className="bg-white text-slate-900 px-8 py-3 rounded-full font-bold hover:bg-slate-200 transition-colors flex items-center gap-2"
                 >
                   <RefreshCw size={18} /> Try Again
                 </button>
               </div>
            )}
            
            <canvas ref={canvasRef} className="hidden" />
          </div>
        </div>
      )}
    </div>
  );
};