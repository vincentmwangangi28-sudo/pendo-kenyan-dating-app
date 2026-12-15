import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flag,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AlbumPhoto,
  AlbumVisibility,
  PhotoAlbum,
  ReportReason,
  UserProfile,
} from '../types';
import { processPhotoUploadWithThumbnail } from '../services/mediaUtils';
import { uploadSocialMediaToStorage, USER_STORAGE_QUOTA_BYTES } from '../services/firebase';
import {
  addAlbumPhoto,
  createPhotoAlbum,
  deleteAlbumPhoto,
  deletePhotoAlbum,
  fetchAlbumPhotos,
  fetchUserAlbums,
  reorderAlbumPhotos,
  submitSocialReport,
  updatePhotoAlbum,
} from '../services/socialService';
import { checkStorageQuota } from '../src/lib/socialHelpers';
import { ConfirmDialog } from './ui/ConfirmDialog';

interface PhotoAlbumsGalleryProps {
  ownerId: string;
  ownerName: string;
  viewerId: string;
  viewerName: string;
  isOwner: boolean;
  isConnected?: boolean;
  connectionIds?: string[];
  currentUserStorageBytes?: number;
  defaultVisibility?: AlbumVisibility;
  onSetProfilePhoto?: (url: string) => void;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const PhotoAlbumsGallery: React.FC<PhotoAlbumsGalleryProps> = ({
  ownerId,
  ownerName,
  viewerId,
  viewerName,
  isOwner,
  isConnected = false,
  connectionIds = [],
  currentUserStorageBytes = 0,
  defaultVisibility = 'PUBLIC',
  onSetProfilePhoto,
  onNotify,
}) => {
  const [albums, setAlbums] = useState<PhotoAlbum[]>([]);
  const [selectedAlbum, setSelectedAlbum] = useState<PhotoAlbum | null>(null);
  const [photos, setPhotos] = useState<AlbumPhoto[]>([]);
  const [loadingAlbums, setLoadingAlbums] = useState(true);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  // Create/Edit album form
  const [createOpen, setCreateOpen] = useState(false);
  const [albumTitle, setAlbumTitle] = useState('');
  const [albumDesc, setAlbumDesc] = useState('');
  const [albumVisibility, setAlbumVisibility] = useState<AlbumVisibility>(defaultVisibility);
  const [renamingTitle, setRenamingTitle] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  // Upload state
  const [uploadPercent, setUploadPercent] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Confirm delete / Report / Lightbox
  const [albumToDelete, setAlbumToDelete] = useState<PhotoAlbum | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<AlbumPhoto | null>(null);
  const [reportPhoto, setReportPhoto] = useState<AlbumPhoto | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('INAPPROPRIATE_CONTENT');
  const [reportDetails, setReportDetails] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingAlbums(true);
    fetchUserAlbums(ownerId, viewerId, isConnected)
      .then((list) => {
        if (active) setAlbums(list);
      })
      .finally(() => {
        if (active) setLoadingAlbums(false);
      });
    return () => {
      active = false;
    };
  }, [ownerId, viewerId, isConnected]);

  useEffect(() => {
    if (!selectedAlbum) {
      setPhotos([]);
      return;
    }
    let active = true;
    setLoadingPhotos(true);
    fetchAlbumPhotos(selectedAlbum.id)
      .then((list) => {
        if (active) setPhotos(list);
      })
      .finally(() => {
        if (active) setLoadingPhotos(false);
      });
    return () => {
      active = false;
    };
  }, [selectedAlbum?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxPhoto) setLightboxPhoto(null);
        else if (reportPhoto) setReportPhoto(null);
        else if (createOpen) setCreateOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto, reportPhoto, createOpen]);

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!albumTitle.trim()) return;
    setErrorMsg(null);
    const created = await createPhotoAlbum({
      ownerId,
      ownerName,
      title: albumTitle.trim(),
      description: albumDesc.trim() || undefined,
      visibility: albumVisibility,
      connectionIds,
    });
    setAlbums((prev) => [created, ...prev]);
    setSelectedAlbum(created);
    setAlbumTitle('');
    setAlbumDesc('');
    setCreateOpen(false);
    onNotify?.(`Album "${created.title}" created.`, 'success');
  };

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedAlbum) return;
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setErrorMsg(null);
    const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
    const quota = checkStorageQuota(currentUserStorageBytes, totalBytes, USER_STORAGE_QUOTA_BYTES);
    if (!quota.allowed) {
      setErrorMsg('Upload exceeds your 250MB media storage quota.');
      return;
    }

    setIsUploading(true);
    setUploadPercent(0);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let nextOrder = photos.length;
      const addedList: AlbumPhoto[] = [];

      for (let i = 0; i < files.length; i++) {
        const processed = await processPhotoUploadWithThumbnail(files[i], {
          maxDimension: 1280,
          thumbDimension: 360,
        });
        const uploaded = await uploadSocialMediaToStorage({
          uid: ownerId,
          folder: 'albums',
          subId: selectedAlbum.id,
          fileOrBlob: processed.mainBlob,
          contentType: 'image/jpeg',
          extension: 'jpg',
          fallbackDataUrl: processed.mainDataUrl,
          onProgress: (pct) => {
            setUploadPercent(Math.round(((i + pct / 100) / files.length) * 100));
          },
          signal: controller.signal,
        });
        const photo = await addAlbumPhoto({
          albumId: selectedAlbum.id,
          ownerId,
          url: uploaded.url,
          thumbnailUrl: processed.thumbDataUrl,
          storagePath: uploaded.storagePath,
          orderIndex: nextOrder++,
          sizeBytes: uploaded.sizeBytes,
        });
        addedList.push(photo);
      }

      setPhotos((prev) => [...prev, ...addedList]);
      setAlbums((prev) =>
        prev.map((a) =>
          a.id === selectedAlbum.id
            ? {
                ...a,
                photosCount: a.photosCount + addedList.length,
                coverUrl: a.coverUrl || addedList[0]?.thumbnailUrl,
              }
            : a
        )
      );
      onNotify?.(`Uploaded ${addedList.length} photo(s) to ${selectedAlbum.title}.`, 'success');
    } catch (err: any) {
      if (err?.message !== 'Upload cancelled.') {
        setErrorMsg(err?.message || 'Failed to upload selected photos.');
      }
    } finally {
      setIsUploading(false);
      setUploadPercent(0);
      abortControllerRef.current = null;
      e.target.value = '';
    }
  };

  const handleMovePhoto = async (idx: number, direction: -1 | 1) => {
    if (!selectedAlbum) return;
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= photos.length) return;
    const next = [...photos];
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    const reindexed = next.map((p, i) => ({ ...p, orderIndex: i }));
    setPhotos(reindexed);
    await reorderAlbumPhotos(selectedAlbum.id, reindexed);
  };

  const handleSetAlbumCover = async (photo: AlbumPhoto) => {
    if (!selectedAlbum) return;
    await updatePhotoAlbum({
      albumId: selectedAlbum.id,
      ownerId,
      coverUrl: photo.thumbnailUrl || photo.url,
    });
    setSelectedAlbum({ ...selectedAlbum, coverUrl: photo.thumbnailUrl || photo.url });
    setAlbums((prev) =>
      prev.map((a) =>
        a.id === selectedAlbum.id ? { ...a, coverUrl: photo.thumbnailUrl || photo.url } : a
      )
    );
    onNotify?.('Album cover updated.', 'success');
  };

  const handleSaveRename = async () => {
    if (!selectedAlbum || !renamingTitle.trim()) return;
    const nextTitle = renamingTitle.trim();
    await updatePhotoAlbum({
      albumId: selectedAlbum.id,
      ownerId,
      title: nextTitle,
      visibility: selectedAlbum.visibility,
      connectionIds,
    });
    setSelectedAlbum({ ...selectedAlbum, title: nextTitle });
    setAlbums((prev) => prev.map((a) => (a.id === selectedAlbum.id ? { ...a, title: nextTitle } : a)));
    setIsRenaming(false);
  };

  const handleDeleteAlbumConfirm = async () => {
    if (!albumToDelete) return;
    await deletePhotoAlbum(albumToDelete.id);
    setAlbums((prev) => prev.filter((a) => a.id !== albumToDelete.id));
    if (selectedAlbum?.id === albumToDelete.id) setSelectedAlbum(null);
    setAlbumToDelete(null);
    onNotify?.('Album deleted.', 'info');
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportPhoto) return;
    await submitSocialReport({
      reporterId: viewerId,
      reporterName: viewerName,
      targetType: 'MEDIA',
      targetId: reportPhoto.id,
      parentId: reportPhoto.albumId,
      targetOwnerId: reportPhoto.ownerId,
      targetExcerpt: reportPhoto.caption || 'Album photo',
      reason: reportReason,
      details: reportDetails.trim() || reportReason,
    });
    setReportPhoto(null);
    setReportDetails('');
    onNotify?.('Media report sent to human safety reviewers.', 'success');
  };

  return (
    <div className="space-y-4">
      {!selectedAlbum ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Photo Albums</h3>
              <p className="text-xs text-slate-500">
                Organized photo collections with per-album visibility
              </p>
            </div>
            {isOwner && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer"
              >
                <FolderPlus size={16} />
                <span>Create Album</span>
              </button>
            )}
          </div>

          {loadingAlbums ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading albums...</div>
          ) : albums.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-8 text-center space-y-2">
              <ImageIcon size={24} className="text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No photo albums yet</p>
              <p className="text-xs text-slate-500">
                {isOwner
                  ? 'Create an album to share travel, lifestyle, or event photos.'
                  : `${ownerName} has not shared any visible albums yet.`}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {albums.map((album) => (
                <div
                  key={album.id}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAlbum(album);
                      setRenamingTitle(album.title);
                      setIsRenaming(false);
                    }}
                    className="aspect-[4/3] bg-slate-100 w-full overflow-hidden text-left cursor-pointer relative group"
                  >
                    {album.coverUrl ? (
                      <img
                        src={album.coverUrl}
                        alt={album.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <ImageIcon size={28} />
                      </div>
                    )}
                  </button>
                  <div className="p-3.5 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedAlbum(album)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <h4 className="text-sm font-extrabold text-slate-900 truncate">{album.title}</h4>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {album.photosCount} {album.photosCount === 1 ? 'photo' : 'photos'} ·{' '}
                        {album.visibility === 'PUBLIC'
                          ? 'Public'
                          : album.visibility === 'CONNECTIONS'
                          ? 'Connections'
                          : 'Private'}
                      </p>
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => setAlbumToDelete(album)}
                        aria-label={`Delete album ${album.title}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {/* Selected Album Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedAlbum(null)}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>All Albums</span>
              </button>
              {isRenaming ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={80}
                    value={renamingTitle}
                    onChange={(e) => setRenamingTitle(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleSaveRename}
                    className="min-h-[36px] px-3 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">{selectedAlbum.title}</h3>
                  <p className="text-xs text-slate-500">
                    {photos.length} photos ·{' '}
                    {selectedAlbum.visibility === 'PUBLIC'
                      ? 'Public'
                      : selectedAlbum.visibility === 'CONNECTIONS'
                      ? 'Connections'
                      : 'Private'}
                  </p>
                </div>
              )}
            </div>

            {isOwner && (
              <div className="flex flex-wrap items-center gap-2">
                {!isRenaming && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingTitle(selectedAlbum.title);
                      setIsRenaming(true);
                    }}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Rename
                  </button>
                )}

                <select
                  aria-label="Album visibility"
                  value={selectedAlbum.visibility}
                  onChange={async (e) => {
                    const nextVis = e.target.value as AlbumVisibility;
                    await updatePhotoAlbum({
                      albumId: selectedAlbum.id,
                      ownerId,
                      visibility: nextVis,
                      connectionIds,
                    });
                    setSelectedAlbum({ ...selectedAlbum, visibility: nextVis });
                    setAlbums((prev) =>
                      prev.map((a) => (a.id === selectedAlbum.id ? { ...a, visibility: nextVis } : a))
                    );
                  }}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700"
                >
                  <option value="PUBLIC">Public</option>
                  <option value="CONNECTIONS">Connections</option>
                  <option value="PRIVATE">Private</option>
                </select>

                <label className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                  <Plus size={15} />
                  <span>Add Photos</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleUploadPhotos}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          {isUploading && (
            <div className="space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Uploading album photos... {uploadPercent}%</span>
                <button
                  type="button"
                  onClick={() => abortControllerRef.current?.abort()}
                  className="text-rose-600 font-bold hover:underline cursor-pointer"
                >
                  Cancel upload
                </button>
              </div>
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div className="h-full bg-rose-600 transition-all" style={{ width: `${uploadPercent}%` }} />
              </div>
            </div>
          )}

          {loadingPhotos ? (
            <div className="p-8 text-center text-xs text-slate-500">
              <Loader2 size={20} className="animate-spin text-rose-600 mx-auto mb-2" />
              Loading album photos...
            </div>
          ) : photos.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              No photos inside this album yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {photos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(photo)}
                    className="aspect-square bg-slate-100 overflow-hidden cursor-pointer"
                  >
                    <img
                      src={photo.thumbnailUrl || photo.url}
                      alt={photo.caption || `Album photo ${idx + 1}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="p-2 flex flex-wrap items-center justify-between gap-1 border-t border-slate-100">
                    {isOwner ? (
                      <>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMovePhoto(idx, -1)}
                            aria-label="Move photo left"
                            className="min-w-[32px] min-h-[32px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowLeft size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === photos.length - 1}
                            onClick={() => handleMovePhoto(idx, 1)}
                            aria-label="Move photo right"
                            className="min-w-[32px] min-h-[32px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowRight size={13} />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleSetAlbumCover(photo)}
                            title="Use as album cover"
                            className="min-h-[32px] px-2 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Cover
                          </button>
                          {onSetProfilePhoto && (
                            <button
                              type="button"
                              onClick={() => onSetProfilePhoto(photo.url)}
                              title="Set as profile photo"
                              className="min-h-[32px] px-2 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-1 cursor-pointer"
                            >
                              <UserCheck size={12} />
                              <span>Avatar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteAlbumPhoto(selectedAlbum.id, photo);
                              setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
                            }}
                            aria-label="Delete photo"
                            className="min-w-[32px] min-h-[32px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setReportPhoto(photo)}
                        className="min-h-[32px] px-2 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer ml-auto"
                      >
                        <Flag size={12} />
                        <span>Report</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Album Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-[170] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-album-title"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateAlbum}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="create-album-title" className="text-base font-extrabold text-slate-900">
                Create Photo Album
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close album creator"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div>
              <label htmlFor="album-title-input" className="block text-xs font-bold text-slate-700 mb-1">
                Album Title
              </label>
              <input
                id="album-title-input"
                type="text"
                required
                maxLength={80}
                value={albumTitle}
                onChange={(e) => setAlbumTitle(e.target.value)}
                placeholder="e.g. Weekend in Naivasha"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="album-desc-input" className="block text-xs font-bold text-slate-700 mb-1">
                Description (optional)
              </label>
              <textarea
                id="album-desc-input"
                rows={2}
                maxLength={500}
                value={albumDesc}
                onChange={(e) => setAlbumDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <span className="block text-xs font-bold text-slate-700 mb-1">Visibility</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                {(['PUBLIC', 'CONNECTIONS', 'PRIVATE'] as AlbumVisibility[]).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setAlbumVisibility(vis)}
                    className={`min-h-[40px] rounded-lg text-xs font-bold transition cursor-pointer ${
                      albumVisibility === vis ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {vis === 'PUBLIC' ? 'Public' : vis === 'CONNECTIONS' ? 'Connections' : 'Private'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={15} />
                <span>Create Album</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(albumToDelete)}
        title="Delete Photo Album"
        description={`Delete "${albumToDelete?.title}" and all photos inside it?`}
        confirmLabel="Delete Album"
        tone="danger"
        onCancel={() => setAlbumToDelete(null)}
        onConfirm={handleDeleteAlbumConfirm}
      />

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[190] bg-slate-950/90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Photo lightbox"
          onClick={() => setLightboxPhoto(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Close photo"
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X size={20} />
          </button>
          <img
            src={lightboxPhoto.url}
            alt={lightboxPhoto.caption || 'Album photo'}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}

      {reportPhoto && (
        <div
          className="fixed inset-0 z-[180] bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-photo-title"
          onClick={() => setReportPhoto(null)}
        >
          <form
            onSubmit={handleReportSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <h2 id="report-photo-title" className="text-base font-extrabold text-slate-900">
              Report Photo
            </h2>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as ReportReason)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-semibold"
            >
              <option value="INAPPROPRIATE_CONTENT">Inappropriate Content</option>
              <option value="HARASSMENT">Harassment or Abuse</option>
              <option value="FAKE_PROFILE">Impersonation</option>
              <option value="OTHER">Other Concern</option>
            </select>
            <textarea
              rows={3}
              maxLength={600}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional context..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportPhoto(null)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
