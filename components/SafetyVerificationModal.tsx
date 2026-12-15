import React, { useState, useRef, useEffect } from 'react';
import { X, ShieldCheck, Camera, CheckCircle2, Loader2, RefreshCw, MapPin, Clock, AlertTriangle, Share2, Lock, History } from 'lucide-react';
import { UserProfile, SafetyCheckin, VerificationHistoryEntry, VerificationRequest } from '../types';
import { verifyPhotoGesture } from '../services/geminiService';
import { safeGetMediaStream } from '../services/compat';
import { db, auth } from '../services/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { safeStorage } from '../services/storage';
import { useToast } from './ui/ToastProvider';
import { fetchUserVerificationStatus, submitNgaoVerificationRequest } from '../services/pendoDataService';

interface SafetyVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'TRUST' | 'CHECKIN';
  userProfile: UserProfile;
  defaultMatchName?: string;
  defaultVenue?: string;
  onProfileVerified: (updatedFields: Partial<UserProfile>) => void;
  onShareSafetyBeaconToChat?: (messageText: string) => void;
}

const VERIFICATION_GESTURES = [
  { id: 'peace', label: 'Peace Sign ✌️', icon: '✌️' },
  { id: 'thumbs_up', label: 'Thumbs Up 👍', icon: '👍' },
  { id: 'open_palm', label: 'Open Palm ✋', icon: '✋' }
];

const SAFE_KENYAN_DATE_SPOTS = [
  'The Alchemist, Westlands (Nairobi)',
  'Java House, Kimathi Street (Nairobi)',
  'Sarit Centre Atrium, Westlands (Nairobi)',
  'Two Rivers Mall Promenade (Nairobi)',
  'Char-Choma Beach Restaurant, Nyali (Mombasa)',
  'City Mall Nyali Lounge (Mombasa)',
  'Dunga Hill Camp Lakeside (Kisumu)',
  'Westside Mall Courtyard (Nakuru)',
  'Rupas Mall Cafe (Eldoret)'
];

import { calculateTrustScore } from '../src/lib/trustScore';
export { calculateTrustScore };

export const SafetyVerificationModal: React.FC<SafetyVerificationModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'TRUST',
  userProfile,
  defaultMatchName = '',
  defaultVenue = SAFE_KENYAN_DATE_SPOTS[0],
  onProfileVerified,
  onShareSafetyBeaconToChat
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'TRUST' | 'CHECKIN'>(initialTab);

  // Camera Selfie Verification State (NEVER auto-approves on client)
  const [cameraStep, setCameraStep] = useState<'IDLE' | 'STREAMING' | 'VERIFYING' | 'SUBMITTED' | 'FAILED' | 'NO_CAMERA'>('IDLE');
  const [gesture, setGesture] = useState(VERIFICATION_GESTURES[0]);
  const [consentChecked, setConsentChecked] = useState(false);
  const [latestRequest, setLatestRequest] = useState<VerificationRequest | null>(null);
  const [verificationHistory, setVerificationHistory] = useState<VerificationHistoryEntry[]>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Safety Check-In State
  const [matchName, setMatchName] = useState(defaultMatchName || 'My Pendo Date');
  const [venueName, setVenueName] = useState(defaultVenue);
  const [emergencyName, setEmergencyName] = useState('Best Friend / Sister');
  const [emergencyPhone, setEmergencyPhone] = useState('0722000111');
  const [durationMins, setDurationMins] = useState<number>(120);
  const [activeCheckin, setActiveCheckin] = useState<SafetyCheckin | null>(null);
  const [isSavingCheckin, setIsSavingCheckin] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
    if (defaultMatchName) setMatchName(defaultMatchName);
    if (defaultVenue) setVenueName(defaultVenue);
  }, [initialTab, defaultMatchName, defaultVenue, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const saved = safeStorage.getItem('pendo_active_safety_checkin');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as SafetyCheckin;
        if (parsed.status === 'ACTIVE') {
          setActiveCheckin(parsed);
        }
      } catch {}
    }

    const uid = auth.currentUser?.uid || userProfile.uid;
    if (uid && auth.currentUser && !auth.currentUser.isAnonymous) {
      fetchUserVerificationStatus(uid)
        .then(({ latestRequest: lr, history }) => {
          setLatestRequest(lr);
          setVerificationHistory(history);
        })
        .catch(() => {});
    }
  }, [isOpen, userProfile.uid]);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const stopCameraStream = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
  };

  if (!isOpen) return null;

  const trustData = calculateTrustScore(userProfile);
  const currentStatus = userProfile.isVerified
    ? 'APPROVED'
    : latestRequest?.status || userProfile.verificationStatus || 'UNVERIFIED';

  const startLiveSelfieCamera = async () => {
    if (!consentChecked) {
      toast.error('Please review and accept the private verification notice first.');
      return;
    }
    const chosen = VERIFICATION_GESTURES[Math.floor(Math.random() * VERIFICATION_GESTURES.length)];
    setGesture(chosen);

    try {
      const stream = await safeGetMediaStream({ video: { facingMode: 'user' } });
      if (!stream) {
        setCameraStep('NO_CAMERA');
        return;
      }
      setCameraStep('STREAMING');
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch (err) {
      console.warn('Camera unavailable:', err);
      setCameraStep('NO_CAMERA');
    }
  };

  const handleCaptureAndVerify = async () => {
    if (!videoRef.current || !canvasRef.current || videoRef.current.videoWidth <= 0) {
      stopCameraStream();
      setCameraStep('NO_CAMERA');
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let imageBase64 = '';
    if (ctx) {
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      imageBase64 = canvas.toDataURL('image/jpeg', 0.8);
    }
    stopCameraStream();

    if (!imageBase64) {
      setCameraStep('NO_CAMERA');
      return;
    }

    setCameraStep('VERIFYING');

    try {
      const aiPassed = await verifyPhotoGesture(imageBase64, gesture.label).catch(() => false);
      if (!aiPassed) {
        setCameraStep('FAILED');
        return;
      }

      const uid = auth.currentUser?.uid || userProfile.uid || 'guest_user';
      if (!auth.currentUser || auth.currentUser.isAnonymous) {
        toast.info('Sign in with Google or Email to submit your selfie for admin review.');
        setCameraStep('IDLE');
        return;
      }

      const req = await submitNgaoVerificationRequest({
        uid,
        userName: userProfile.name || 'Pendo Member',
        method: 'LIVE_SELFIE',
        selfieDataUrl: imageBase64,
        aiLivenessPassed: true,
        aiLivenessNote: `Automated pose match passed for ${gesture.label}; queued for admin review.`,
      });

      setLatestRequest(req);
      onProfileVerified({
        isVerified: false,
        verificationStatus: 'PENDING',
        verificationMethod: 'LIVE_SELFIE',
        verificationSubmittedAt: req.submittedAt,
      });
      setCameraStep('SUBMITTED');
      toast.success('Verification selfie queued for Pendo Admin review.');
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit verification request.');
      setCameraStep('FAILED');
    }
  };

  const handleActivateSafetyCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingCheckin(true);

    const uid = auth.currentUser?.uid || userProfile.uid || 'guest_user';
    const checkin: SafetyCheckin = {
      id: `chk_${Date.now()}`,
      userId: uid,
      userName: userProfile.name || 'Pendo Member',
      matchName: matchName || 'Date Partner',
      venueName,
      city: userProfile.location || 'Nairobi',
      emergencyContactName: emergencyName,
      emergencyContactPhone: emergencyPhone,
      status: 'ACTIVE',
      createdAt: Date.now(),
      checkInBy: Date.now() + durationMins * 60 * 1000
    };

    try {
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        const idToken = await auth.currentUser.getIdToken();
        await fetch('/api/safety/checkin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(checkin)
        }).catch(() => {});

        await setDoc(doc(db, 'safetyCheckins', checkin.id), checkin).catch(() => {});
      }
    } catch (err) {
      console.warn('Safety check-in saved locally:', err);
    }

    safeStorage.setItem('pendo_active_safety_checkin', JSON.stringify(checkin));
    setActiveCheckin(checkin);
    setIsSavingCheckin(false);
    toast.success('Date Safety Check-In is active.');
  };

  const handleMarkSafe = async () => {
    if (!activeCheckin) return;
    const completed: SafetyCheckin = { ...activeCheckin, status: 'SAFE_COMPLETED' };
    try {
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        await setDoc(doc(db, 'safetyCheckins', activeCheckin.id), completed, { merge: true }).catch(() => {});
      }
    } catch {}
    safeStorage.removeItem('pendo_active_safety_checkin');
    setActiveCheckin(null);
    toast.success('Marked home safely.');
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
      <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 relative">
          <button
            onClick={() => { stopCameraStream(); onClose(); }}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            aria-label="Close Safety Center"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck size={12} /> Pendo Ngao Trust & Safety
            </span>
          </div>

          <h2 className="text-xl font-extrabold tracking-tight">
            {activeTab === 'TRUST' ? 'Explainable Trust Score & Selfie ID' : 'Live Date Safety Check-In'}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Admin-reviewed selfie liveness &amp; public date venue check-ins across Kenya
          </p>

          <div className="grid grid-cols-2 gap-2 bg-slate-800 p-1 rounded-xl mt-4">
            <button
              type="button"
              onClick={() => setActiveTab('TRUST')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'TRUST' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              <ShieldCheck size={14} className={activeTab === 'TRUST' ? 'text-emerald-600' : ''} />
              Trust Score ({trustData.total}%)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CHECKIN')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'CHECKIN' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              <MapPin size={14} className={activeTab === 'CHECKIN' ? 'text-rose-600' : ''} />
              Date Check-In {activeCheckin ? '●' : ''}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1 no-scrollbar">
          {activeTab === 'TRUST' && (
            <div className="space-y-4">
              {/* Trust Meter Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                      Your Pendo Trust Index
                    </span>
                    <div className="text-2xl font-black text-slate-900 flex flex-wrap items-center gap-2">
                      <span>{trustData.total} / 100</span>
                      {currentStatus === 'APPROVED' && (
                        <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1">
                          <CheckCircle2 size={12} /> Verified Kenyan Single
                        </span>
                      )}
                      {currentStatus === 'PENDING' && (
                        <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md border border-amber-200 flex items-center gap-1">
                          <Clock size={12} /> Pending Review
                        </span>
                      )}
                      {currentStatus === 'REJECTED' && (
                        <span className="text-xs font-bold bg-rose-100 text-rose-800 px-2 py-0.5 rounded-md border border-rose-200 flex items-center gap-1">
                          <AlertTriangle size={12} /> Resubmit Required
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black text-sm shadow-md">
                    {trustData.total}%
                  </div>
                </div>

                {currentStatus === 'REJECTED' && (latestRequest?.reviewerReason || userProfile.verificationNote) && (
                  <div className="mb-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    <strong>Reviewer Note:</strong> {latestRequest?.reviewerReason || userProfile.verificationNote}
                  </div>
                )}

                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden mb-3">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-600 transition-all duration-500"
                    style={{ width: `${trustData.total}%` }}
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200/80">
                  {trustData.breakdown.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className={`flex items-center gap-1.5 ${item.earned ? 'text-slate-800 font-semibold' : 'text-slate-400'}`}>
                        <CheckCircle2 size={13} className={item.earned ? 'text-emerald-600' : 'text-slate-300'} />
                        {item.label}
                      </span>
                      <span className={`font-mono font-bold ${item.earned ? 'text-emerald-700' : 'text-slate-400'}`}>
                        +{item.points} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Camera Selfie Verification Box */}
              {cameraStep === 'IDLE' && currentStatus !== 'PENDING' && (
                <div className="border border-slate-200 rounded-2xl p-4 space-y-3 bg-white">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 shrink-0">
                      <Camera size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {currentStatus === 'APPROVED' ? 'Re-Verify Live Camera Selfie' : 'Submit Live Selfie Verification (+30 Trust Pts)'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        Mimic a random hand gesture on camera. Automated liveness checks run first, then a Pendo Trust moderator approves your Verified badge.
                      </p>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-emerald-600"
                    />
                    <span>
                      <strong>Private Verification Notice:</strong> Your verification selfie is stored privately for Trust &amp; Safety review only, never displayed publicly on Discovery, and automatically scheduled for deletion within 90 days.
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={startLiveSelfieCamera}
                    className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Camera size={15} /> Launch Live Selfie Verification
                  </button>
                </div>
              )}

              {currentStatus === 'PENDING' && cameraStep !== 'SUBMITTED' && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-1.5 text-xs text-amber-950">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <Clock size={15} className="text-amber-700" />
                    <span>Verification Under Admin Review</span>
                  </div>
                  <p className="text-amber-800 leading-relaxed">
                    Your live selfie pose has been queued for Pendo Admin confirmation. You will receive a real-time notification as soon as it is approved.
                  </p>
                </div>
              )}

              {cameraStep === 'STREAMING' && (
                <div className="rounded-2xl overflow-hidden bg-slate-950 text-white relative border border-slate-800">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-64 object-cover" />
                  <div className="p-4 bg-slate-900 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold block">
                        Mimic Gesture Now
                      </span>
                      <div className="text-base font-extrabold flex items-center gap-2">
                        <span>{gesture.icon}</span>
                        <span>{gesture.label}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCaptureAndVerify}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs rounded-xl shadow-lg cursor-pointer"
                    >
                      Capture &amp; Submit
                    </button>
                  </div>
                </div>
              )}

              {cameraStep === 'VERIFYING' && (
                <div className="p-8 text-center bg-slate-900 text-white rounded-2xl space-y-3">
                  <Loader2 size={32} className="animate-spin text-emerald-400 mx-auto" />
                  <div className="text-sm font-bold">Checking Liveness &amp; Submitting Securely...</div>
                  <p className="text-xs text-slate-400">Verifying {gesture.label} pose authenticity</p>
                </div>
              )}

              {cameraStep === 'SUBMITTED' && (
                <div className="p-5 bg-amber-50 border border-amber-200 rounded-2xl text-center space-y-2">
                  <Clock size={34} className="text-amber-600 mx-auto" />
                  <h4 className="text-base font-extrabold text-amber-950">Selfie Submitted for Review</h4>
                  <p className="text-xs text-amber-900">
                    Your {gesture.label} liveness check passed and is queued for Pendo Admin approval. Verification badges are granted strictly after review.
                  </p>
                </div>
              )}

              {cameraStep === 'FAILED' && (
                <div className="p-5 bg-rose-50 border border-rose-200 rounded-2xl text-center space-y-3">
                  <AlertTriangle size={28} className="text-rose-600 mx-auto" />
                  <h4 className="text-sm font-bold text-rose-950">Could not verify {gesture.label}</h4>
                  <p className="text-xs text-rose-800">
                    Make sure your hand gesture and face are well-lit and visible inside the camera frame.
                  </p>
                  <button
                    type="button"
                    onClick={startLiveSelfieCamera}
                    className="min-h-[44px] px-4 py-2 bg-rose-600 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={13} /> Try Gesture Again
                  </button>
                </div>
              )}

              {cameraStep === 'NO_CAMERA' && (
                <div className="p-5 bg-amber-50 border border-amber-200 rounded-2xl text-center space-y-3">
                  <AlertTriangle size={28} className="text-amber-600 mx-auto" />
                  <h4 className="text-sm font-bold text-amber-950">Camera Access Required</h4>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Pendo requires an active front camera frame to submit selfie verification so nobody can bypass identity checks. Allow camera permissions in your browser settings and try again.
                  </p>
                  <button
                    type="button"
                    onClick={startLiveSelfieCamera}
                    className="min-h-[44px] px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={13} /> Retry Camera Permission
                  </button>
                </div>
              )}

              {verificationHistory.length > 0 && (
                <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <History size={14} className="text-slate-600" />
                    <span>Verification Audit History</span>
                  </h4>
                  <div className="space-y-1.5">
                    {verificationHistory.slice(0, 5).map((entry) => (
                      <div key={entry.id} className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg p-2">
                        <div className="flex items-center justify-between font-bold">
                          <span>{entry.action}</span>
                          <span className="text-slate-400 font-mono">{new Date(entry.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="text-slate-600 mt-0.5">{entry.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}

          {activeTab === 'CHECKIN' && (
            <div className="space-y-4">
              {activeCheckin ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest bg-emerald-600 text-white px-2.5 py-0.5 rounded-md flex items-center gap-1">
                      <Lock size={10} /> Active Date Safety Beacon
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-800">
                      Timer: Active
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-800">
                    <div><strong>Meeting:</strong> {activeCheckin.matchName}</div>
                    <div><strong>Public Venue:</strong> {activeCheckin.venueName}</div>
                    <div><strong>Trusted Contact:</strong> {activeCheckin.emergencyContactName} ({activeCheckin.emergencyContactPhone})</div>
                    <div><strong>Check-In Deadline:</strong> {new Date(activeCheckin.checkInBy).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    {onShareSafetyBeaconToChat && (
                      <button
                        type="button"
                        onClick={() => {
                          onShareSafetyBeaconToChat(
                            `🛡️ [PENDO SAFETY BEACON ACTIVE]\n📍 Public Venue: ${activeCheckin.venueName}\n⏰ Check-in logged with trusted contact.`
                          );
                          onClose();
                        }}
                        className="flex-1 py-2.5 bg-white border border-emerald-300 text-emerald-800 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 hover:bg-emerald-100 transition-colors cursor-pointer"
                      >
                        <Share2 size={14} /> Share in Chat
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleMarkSafe}
                      className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 size={14} /> I'm Home & Safe
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleActivateSafetyCheckin} className="space-y-3.5">
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900">
                    <strong>Auntie Shosh Safety Rule:</strong> Always meet in a verified public Kenyan venue and log your trusted emergency contact before heading out!
                  </div>

                  <div>
                    <label htmlFor="safety-match-name" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Who are you meeting?
                    </label>
                    <input
                      id="safety-match-name"
                      type="text"
                      value={matchName}
                      onChange={(e) => setMatchName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="safety-venue-select" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Verified Safe Public Venue
                    </label>
                    <select
                      id="safety-venue-select"
                      value={venueName}
                      onChange={(e) => setVenueName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white outline-none focus:border-slate-900"
                    >
                      {SAFE_KENYAN_DATE_SPOTS.map((spot) => (
                        <option key={spot} value={spot}>{spot}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="safety-emergency-name" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Trusted Contact Name
                      </label>
                      <input
                        id="safety-emergency-name"
                        type="text"
                        value={emergencyName}
                        onChange={(e) => setEmergencyName(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="safety-emergency-phone" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Contact Phone (KE)
                      </label>
                      <input
                        id="safety-emergency-phone"
                        type="tel"
                        value={emergencyPhone}
                        onChange={(e) => setEmergencyPhone(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-900 outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="safety-duration-select" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      <Clock size={11} className="inline mr-1" aria-hidden="true" /> Check-In Timer
                    </label>
                    <select
                      id="safety-duration-select"
                      value={durationMins}
                      onChange={(e) => setDurationMins(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white outline-none"
                    >
                      <option value={60}>60 Minutes</option>
                      <option value={120}>2 Hours</option>
                      <option value={180}>3 Hours</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingCheckin}
                    className="w-full py-3.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-rose-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {isSavingCheckin ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={16} />}
                    <span>Activate Live Date Safety Check-In</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
