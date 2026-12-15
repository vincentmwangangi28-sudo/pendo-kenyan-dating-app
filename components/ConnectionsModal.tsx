import React, { useEffect, useState } from 'react';
import { Check, UserCheck, UserMinus, UserPlus, X } from 'lucide-react';
import { ConnectionRequestRecord, FollowRelation } from '../types';
import { SafeAvatar } from './ui/SafeAvatar';
import {
  removeConnection,
  respondConnectionRequest,
  unfollowUser,
} from '../services/socialService';

interface ConnectionsModalProps {
  open: boolean;
  currentUid: string;
  currentUserName: string;
  followers: FollowRelation[];
  following: FollowRelation[];
  connections: ConnectionRequestRecord[];
  initialTab?: 'FOLLOWERS' | 'FOLLOWING' | 'CONNECTIONS';
  onClose: () => void;
  onOpenPublicProfile: (uid: string) => void;
  onSocialGraphUpdated: () => void;
}

export const ConnectionsModal: React.FC<ConnectionsModalProps> = ({
  open,
  currentUid,
  currentUserName,
  followers,
  following,
  connections,
  initialTab = 'CONNECTIONS',
  onClose,
  onOpenPublicProfile,
  onSocialGraphUpdated,
}) => {
  const [tab, setTab] = useState<'FOLLOWERS' | 'FOLLOWING' | 'CONNECTIONS'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const pendingIncoming = connections.filter(
    (c) => c.status === 'PENDING' && c.recipientId === currentUid
  );
  const accepted = connections.filter((c) => c.status === 'ACCEPTED');

  return (
    <div
      className="fixed inset-0 z-[175] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connections-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 id="connections-modal-title" className="text-base font-extrabold text-slate-900">
            Network & Connections
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close network modal"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1.5 bg-slate-100 mx-4 mt-4 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('CONNECTIONS')}
            className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'CONNECTIONS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Friends ({accepted.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('FOLLOWERS')}
            className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'FOLLOWERS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Followers ({followers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('FOLLOWING')}
            className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'FOLLOWING' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Following ({following.length})
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {tab === 'CONNECTIONS' && (
            <>
              {pendingIncoming.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-rose-600">
                    Pending Connection Requests ({pendingIncoming.length})
                  </p>
                  {pendingIncoming.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-50/60 border border-rose-200"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPublicProfile(req.requesterId);
                        }}
                        className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full overflow-hidden shrink-0">
                          <SafeAvatar src={req.requesterPhoto} name={req.requesterName} />
                        </div>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {req.requesterName}
                        </span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await respondConnectionRequest({
                              connection: req,
                              responderId: currentUid,
                              responderName: currentUserName,
                              accept: true,
                            });
                            onSocialGraphUpdated();
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Check size={12} /> Accept
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await respondConnectionRequest({
                              connection: req,
                              responderId: currentUid,
                              responderName: currentUserName,
                              accept: false,
                            });
                            onSocialGraphUpdated();
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {accepted.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No friend connections yet. Send connection requests from any member&apos;s public profile.
                </p>
              ) : (
                <div className="space-y-2">
                  {accepted.map((conn) => {
                    const otherId = conn.requesterId === currentUid ? conn.recipientId : conn.requesterId;
                    const otherName = conn.requesterId === currentUid ? conn.recipientName : conn.requesterName;
                    const otherPhoto = conn.requesterId === currentUid ? conn.recipientPhoto : conn.requesterPhoto;
                    return (
                      <div key={conn.id} className="flex items-center justify-between p-2 rounded-xl border border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPublicProfile(otherId);
                          }}
                          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-full overflow-hidden shrink-0">
                            <SafeAvatar src={otherPhoto} name={otherName} />
                          </div>
                          <span className="text-xs font-bold text-slate-900 truncate">{otherName}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeConnection(conn.id);
                            onSocialGraphUpdated();
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'FOLLOWERS' && (
            followers.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No followers yet.</p>
            ) : (
              <div className="space-y-2">
                {followers.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPublicProfile(f.followerId);
                    }}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 text-left cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full overflow-hidden shrink-0">
                      <SafeAvatar src={f.followerPhoto} name={f.followerName} />
                    </div>
                    <span className="text-xs font-bold text-slate-900 truncate">{f.followerName}</span>
                  </button>
                ))}
              </div>
            )
          )}

          {tab === 'FOLLOWING' && (
            following.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">You are not following anyone yet.</p>
            ) : (
              <div className="space-y-2">
                {following.map((f) => (
                  <div key={f.id} className="flex items-center justify-between p-2 rounded-xl border border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPublicProfile(f.followingId);
                      }}
                      className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-full overflow-hidden shrink-0">
                        <SafeAvatar src={f.followingPhoto} name={f.followingName} />
                      </div>
                      <span className="text-xs font-bold text-slate-900 truncate">{f.followingName}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await unfollowUser(currentUid, f.followingId);
                        onSocialGraphUpdated();
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      Unfollow
                    </button>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
