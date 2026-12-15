import React, { useEffect, useRef, useState } from 'react';
import { Camera, Film, Loader2, Sparkles, X, Upload, Shield } from 'lucide-react';
import { PendoStory, StoryVisibility, UserProfile } from '../types';
import { processPhotoUploadWithThumbnail, validateVideoStoryFile } from '../services/mediaUtils';
import { uploadSocialMediaToStorage, USER_STORAGE_QUOTA_BYTES } from '../services/firebase';
import { createPendoStory } from '../services/socialService';
import { checkStorageQuota } from '../src/lib/socialHelpers';

interface StoryComposerModalProps {
  open: boolean;
  currentUser: UserProfile;
  currentUid: string;
  connectionIds: string[];
  followerIds: string[];
  onClose: () => void;
  onCreated: (story: PendoStory) => void;
}

export const StoryComposerModal: React.FC<StoryComposerModalProps> = ({
  open,
  currentUser,
  currentUid,
  connectionIds,
  followerIds,
  onClose,
  onCreated,
}) => {
  const [mediaType, setMediaType] = useState<'PHOTO' | 'VIDEO'>('PHOTO');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [textOverlay, setTextOverlay] = useState('');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<StoryVisibility>(
    currentUser.storyVisibilityDefault || 'PUBLIC'
  );
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isSubmitting, onClose]);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!open) return null;

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);

    try {
      const quota = checkStorageQuota(
        currentUser.storageUsedBytes || 0,
        file.size,
        USER_STORAGE_QUOTA_BYTES
      );
      if (!quota.allowed) {
        throw new Error('You have reached your 250MB media storage quota. Delete older media to free space.');
      }

      if (file.type.startsWith('video/')) {
        await validateVideoStoryFile(file, 35);
        setMediaType('VIDEO');
        if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(URL.createObjectURL(file));
        setSelectedFile(file);
      } else {
        const processed = await processPhotoUploadWithThumbnail(file, {
          maxDimension: 1280,
          thumbDimension: 360,
        });
        setMediaType('PHOTO');
        if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(processed.mainDataUrl);
        setSelectedFile(file);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Selected media could not be loaded.');
    }
  };

  const handleCancelUpload = () => {
    abortControllerRef.current?.abort();
    setIsSubmitting(false);
    setUploadProgress(0);
    setErrorMsg('Upload cancelled.');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Please select a photo or short video clip for your story.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    setUploadProgress(5);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let mediaUrl = previewUrl;
      let thumbnailUrl: string | undefined;
      let storagePath: string | undefined;

      if (mediaType === 'PHOTO') {
        const processed = await processPhotoUploadWithThumbnail(selectedFile, {
          maxDimension: 1280,
          thumbDimension: 360,
        });
        const uploadedMain = await uploadSocialMediaToStorage({
          uid: currentUid,
          folder: 'stories',
          fileOrBlob: processed.mainBlob,
          contentType: 'image/jpeg',
          extension: 'jpg',
          fallbackDataUrl: processed.mainDataUrl,
          onProgress: (pct) => setUploadProgress(pct),
          signal: controller.signal,
        });
        mediaUrl = uploadedMain.url;
        storagePath = uploadedMain.storagePath;
        thumbnailUrl = processed.thumbDataUrl;
      } else {
        const videoInfo = await validateVideoStoryFile(selectedFile, 35);
        const uploadedVideo = await uploadSocialMediaToStorage({
          uid: currentUid,
          folder: 'stories',
          fileOrBlob: selectedFile,
          contentType: videoInfo.contentType,
          extension: videoInfo.contentType.includes('webm') ? 'webm' : 'mp4',
          onProgress: (pct) => setUploadProgress(pct),
          signal: controller.signal,
        });
        mediaUrl = uploadedVideo.url;
        storagePath = uploadedVideo.storagePath;
      }

      const allowedViewerIds =
        visibility === 'CONNECTIONS'
          ? connectionIds
          : visibility === 'FOLLOWERS'
          ? followerIds
          : [];

      const created = await createPendoStory({
        author: currentUser,
        authorId: currentUid,
        mediaType,
        mediaUrl,
        thumbnailUrl,
        storagePath,
        textOverlay: textOverlay.trim() || undefined,
        caption: caption.trim() || undefined,
        visibility,
        allowedViewerIds,
      });

      onCreated(created);
      setSelectedFile(null);
      setPreviewUrl('');
      setTextOverlay('');
      setCaption('');
      setUploadProgress(0);
      onClose();
    } catch (err: any) {
      if (err?.message !== 'Upload cancelled.') {
        setErrorMsg(err?.message || 'Unable to publish story right now.');
      }
    } finally {
      setIsSubmitting(false);
      abortControllerRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[170] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-composer-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 id="story-composer-title" className="text-lg font-extrabold text-slate-900">
              Share a 24-Hour Story
            </h2>
            <p className="text-xs text-slate-500">
              Photos (up to 8MB) or short MP4/WebM clips (up to 15MB, 35s) · Expires automatically in 24h
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close story composer"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 transition cursor-pointer disabled:opacity-40"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handlePublish} className="p-6 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          {!previewUrl ? (
            <label className="block border-2 border-dashed border-slate-300 hover:border-rose-400 rounded-2xl p-8 text-center cursor-pointer transition bg-slate-50/70">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
                <Upload size={22} aria-hidden="true" />
              </div>
              <p className="text-sm font-bold text-slate-900">Choose a photo or short video</p>
              <p className="text-xs text-slate-500 mt-1">JPEG, PNG, WebP, MP4 or WebM</p>
              <div className="flex items-center justify-center gap-4 mt-3 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1"><Camera size={14} /> Photo</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1"><Film size={14} /> Short Video</span>
              </div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                onChange={handleFilePick}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/5] max-h-72 mx-auto w-full flex items-center justify-center">
              {mediaType === 'VIDEO' ? (
                <video
                  src={previewUrl}
                  controls
                  playsInline
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt="Story preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              {textOverlay.trim() && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 pt-10">
                  <p className="text-white text-sm font-bold text-center drop-shadow">{textOverlay}</p>
                </div>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl('');
                  setSelectedFile(null);
                }}
                aria-label="Remove selected story media"
                className="absolute top-3 right-3 min-w-[40px] min-h-[40px] rounded-full bg-slate-950/75 text-white flex items-center justify-center hover:bg-slate-950 transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          )}

          <div>
            <label htmlFor="story-overlay-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Text Overlay (optional)
            </label>
            <input
              id="story-overlay-input"
              type="text"
              maxLength={240}
              value={textOverlay}
              onChange={(e) => setTextOverlay(e.target.value)}
              placeholder="e.g. Saturday sunset coffee in Kilimani"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="story-caption-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Caption (optional)
            </label>
            <textarea
              id="story-caption-input"
              rows={2}
              maxLength={500}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add context for friends and followers..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none resize-none"
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-slate-700 mb-1.5">Story Audience</span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
              {(['PUBLIC', 'CONNECTIONS', 'FOLLOWERS'] as StoryVisibility[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setVisibility(opt)}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    visibility === opt
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt === 'PUBLIC' ? 'Public' : opt === 'CONNECTIONS' ? 'Connections' : 'Followers'}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1.5">
              <Shield size={12} aria-hidden="true" />
              <span>Stories auto-expire after 24 hours and private stories are never cached publicly.</span>
            </p>
          </div>

          {isSubmitting && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Uploading story... {uploadProgress}%</span>
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="text-rose-600 hover:underline font-bold cursor-pointer"
                >
                  Cancel upload
                </button>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-600 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedFile}
              className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              <span>Publish Story</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
