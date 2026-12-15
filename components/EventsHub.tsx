import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Flag,
  Globe,
  Info,
  Loader2,
  MapPin,
  Plus,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CircleCommunity,
  ConnectionRequestRecord,
  EventRsvpRecord,
  EventVisibility,
  ReportReason,
  SocialEvent,
  UserProfile,
} from '../types';
import { SafeAvatar } from './ui/SafeAvatar';
import { processPhotoUploadWithThumbnail } from '../services/mediaUtils';
import { uploadSocialMediaToStorage } from '../services/firebase';
import {
  cancelSocialEvent,
  createSocialEvent,
  fetchEventAttendees,
  fetchEventsPage,
  inviteConnectionToEvent,
  rsvpToEvent,
  submitSocialReport,
} from '../services/socialService';
import { formatLocaleDate, formatLocaleTime } from '../src/lib/i18n';
import { useLanguage } from '../src/contexts/LanguageContext';

interface EventsHubProps {
  currentUser: UserProfile;
  currentUid: string;
  circles: CircleCommunity[];
  connections: ConnectionRequestRecord[];
  blockedUserIds: string[];
  localEvents: SocialEvent[];
  onLocalEventsChange: React.Dispatch<React.SetStateAction<SocialEvent[]>>;
  onOpenPublicProfile: (uid: string) => void;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const EventsHub: React.FC<EventsHubProps> = ({
  currentUser,
  currentUid,
  circles,
  connections,
  blockedUserIds,
  localEvents,
  onLocalEventsChange,
  onOpenPublicProfile,
  onNotify,
}) => {
  const { language } = useLanguage();
  const [events, setEvents] = useState<SocialEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [scopeFilter, setScopeFilter] = useState<'UPCOMING' | 'CONNECTIONS' | 'COMMUNITY'>('UPCOMING');
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [searchText, setSearchText] = useState('');
  const [myRsvpMap, setMyRsvpMap] = useState<Record<string, EventRsvpRecord['status']>>({});

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState(currentUser.location || 'Nairobi');
  const [country, setCountry] = useState(currentUser.country || 'Kenya');
  const [venueLabel, setVenueLabel] = useState('');
  const [startsAtInput, setStartsAtInput] = useState(() => {
    const d = new Date(Date.now() + 48 * 3_600_000);
    return d.toISOString().slice(0, 16);
  });
  const [visibility, setVisibility] = useState<EventVisibility>('PUBLIC');
  const [circleId, setCircleId] = useState<string>(circles[0]?.id || '');
  const [maxCapacity, setMaxCapacity] = useState<string>('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Attendees / Invite / Report modals
  const [attendeesModal, setAttendeesModal] = useState<{ event: SocialEvent; list: EventRsvpRecord[] } | null>(null);
  const [inviteModalEvent, setInviteModalEvent] = useState<SocialEvent | null>(null);
  const [invitedSet, setInvitedSet] = useState<Set<string>>(new Set());
  const [reportTarget, setReportTarget] = useState<SocialEvent | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('INAPPROPRIATE_CONTENT');
  const [reportDetails, setReportDetails] = useState('');

  const acceptedConnections = useMemo(() => {
    return connections
      .filter((c) => c.status === 'ACCEPTED')
      .map((c) => {
        const otherId = c.requesterId === currentUid ? c.recipientId : c.requesterId;
        const otherName = c.requesterId === currentUid ? c.recipientName : c.requesterName;
        const otherPhoto = c.requesterId === currentUid ? c.recipientPhoto : c.requesterPhoto;
        return { id: otherId, name: otherName, photo: otherPhoto };
      });
  }, [connections, currentUid]);

  const connectionIds = useMemo(() => acceptedConnections.map((c) => c.id), [acceptedConnections]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    fetchEventsPage({
      visibility: scopeFilter === 'COMMUNITY' ? 'COMMUNITY' : scopeFilter === 'CONNECTIONS' ? 'CONNECTIONS' : 'PUBLIC',
      city: cityFilter !== 'All' ? cityFilter : undefined,
      currentUid,
    })
      .then((list) => {
        if (!active) return;
        const merged = [...list];
        const seen = new Set(merged.map((e) => e.id));
        for (const le of localEvents) {
          if (!seen.has(le.id)) merged.push(le);
        }
        setEvents(merged);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scopeFilter, cityFilter, currentUid]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (createOpen && !isSubmitting) setCreateOpen(false);
        if (attendeesModal) setAttendeesModal(null);
        if (inviteModalEvent) setInviteModalEvent(null);
        if (reportTarget) setReportTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createOpen, isSubmitting, attendeesModal, inviteModalEvent, reportTarget]);

  const availableCities = useMemo(() => {
    const set = new Set<string>(['All', 'Nairobi', 'Mombasa', 'Kisumu', 'London', 'Toronto', 'New York']);
    events.forEach((e) => {
      if (e.city) set.add(e.city);
    });
    return Array.from(set);
  }, [events]);

  const filteredEvents = useMemo(() => {
    const blocked = new Set(blockedUserIds);
    const q = searchText.trim().toLowerCase();
    return events
      .filter((e) => {
        if (e.removed || blocked.has(e.hostId)) return false;
        if (scopeFilter === 'CONNECTIONS' && e.visibility !== 'CONNECTIONS') return false;
        if (scopeFilter === 'COMMUNITY' && e.visibility !== 'COMMUNITY') return false;
        if (cityFilter !== 'All' && e.city.toLowerCase() !== cityFilter.toLowerCase()) return false;
        if (q) {
          const hay = `${e.title} ${e.description} ${e.city} ${e.country} ${e.hostName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.startsAt - b.startsAt);
  }, [events, blockedUserIds, scopeFilter, cityFilter, searchText]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !city.trim() || !country.trim()) {
      setFormError('Title, description, city, and country are required.');
      return;
    }
    const parsedTime = new Date(startsAtInput).getTime();
    if (Number.isNaN(parsedTime) || parsedTime < Date.now() - 3_600_000) {
      setFormError('Please select a valid upcoming date and time.');
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    setUploadPercent(0);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let coverUrl: string | undefined;
      let coverStoragePath: string | undefined;

      if (coverFile) {
        const processed = await processPhotoUploadWithThumbnail(coverFile, {
          maxDimension: 1280,
          thumbDimension: 400,
        });
        const uploaded = await uploadSocialMediaToStorage({
          uid: currentUid,
          folder: 'events',
          fileOrBlob: processed.mainBlob,
          contentType: 'image/jpeg',
          extension: 'jpg',
          fallbackDataUrl: processed.mainDataUrl,
          onProgress: (pct) => setUploadPercent(pct),
          signal: controller.signal,
        });
        coverUrl = uploaded.url;
        coverStoragePath = uploaded.storagePath;
      }

      const selectedCircle = circles.find((c) => c.id === circleId);
      const parsedCap = maxCapacity ? Math.max(2, parseInt(maxCapacity, 10)) : undefined;

      const created = await createSocialEvent({
        host: currentUser,
        hostId: currentUid,
        title: title.trim(),
        description: description.trim(),
        city: city.trim(),
        country: country.trim(),
        venueLabel: venueLabel.trim() || undefined,
        startsAt: parsedTime,
        visibility,
        circleId: visibility === 'COMMUNITY' ? selectedCircle?.id : undefined,
        circleName: visibility === 'COMMUNITY' ? selectedCircle?.name : undefined,
        coverUrl,
        coverStoragePath,
        maxCapacity: Number.isFinite(parsedCap) ? parsedCap : undefined,
        connectionIds,
      });

      setEvents((prev) => [created, ...prev]);
      onLocalEventsChange((prev) => [created, ...prev]);
      setMyRsvpMap((prev) => ({ ...prev, [created.id]: 'GOING' }));
      setTitle('');
      setDescription('');
      setVenueLabel('');
      setCoverFile(null);
      setCreateOpen(false);
      onNotify?.(`Event "${created.title}" published.`, 'success');
    } catch (err: any) {
      if (err?.message !== 'Upload cancelled.') {
        setFormError(err?.message || 'Could not create event.');
      }
    } finally {
      setIsSubmitting(false);
      abortControllerRef.current = null;
    }
  };

  const handleRsvp = async (event: SocialEvent, status: EventRsvpRecord['status']) => {
    const prevStatus = myRsvpMap[event.id] || 'CANCELLED';
    if (prevStatus === status) return;
    setMyRsvpMap((prev) => ({ ...prev, [event.id]: status }));

    let goingDelta = 0;
    let intDelta = 0;
    if (prevStatus === 'GOING') goingDelta -= 1;
    if (prevStatus === 'INTERESTED') intDelta -= 1;
    if (status === 'GOING') goingDelta += 1;
    if (status === 'INTERESTED') intDelta += 1;

    setEvents((prev) =>
      prev.map((e) =>
        e.id === event.id
          ? {
              ...e,
              attendeeCount: Math.max(0, e.attendeeCount + goingDelta),
              interestedCount: Math.max(0, e.interestedCount + intDelta),
            }
          : e
      )
    );

    await rsvpToEvent({
      event,
      userId: currentUid,
      userName: currentUser.name || 'Pendo Member',
      userPhoto: currentUser.photoUrl,
      status,
    }).catch(() => {});
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Pendo Events & Activities</h1>
          <p className="text-xs text-slate-500">
            Free community gatherings, city hangouts, and connection meetups worldwide
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer"
        >
          <Plus size={16} />
          <span>Create Event</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
          {(
            [
              { id: 'UPCOMING', label: 'Upcoming Public' },
              { id: 'CONNECTIONS', label: 'Connections' },
              { id: 'COMMUNITY', label: 'Community Events' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScopeFilter(tab.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                scopeFilter === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial">
          <select
            aria-label="Filter events by city"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 bg-white"
          >
            {availableCities.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Cities' : c}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search events..."
            className="min-h-[44px] flex-1 sm:w-52 rounded-xl border border-slate-200 px-3.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Events List */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Loader2 size={24} className="animate-spin text-rose-600 mx-auto mb-2" />
          <p className="text-xs text-slate-500">Loading events...</p>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Calendar size={28} className="text-slate-400 mx-auto" />
          <h3 className="text-sm font-extrabold text-slate-900">No events match your filters</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Create a free community meetup or broaden your city and audience filters to explore upcoming gatherings.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEvents.map((ev) => {
            const isHost = ev.hostId === currentUid;
            const myStatus = myRsvpMap[ev.id];
            return (
              <article
                key={ev.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
              >
                {ev.coverUrl && (
                  <div className="h-44 bg-slate-100 overflow-hidden">
                    <img
                      src={ev.coverUrl}
                      alt={ev.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-rose-600">
                          {formatLocaleDate(ev.startsAt, language)} · {formatLocaleTime(ev.startsAt, language)}
                        </p>
                        <h3 className="text-base font-extrabold text-slate-900 mt-0.5">{ev.title}</h3>
                      </div>
                      {!isHost && (
                        <button
                          type="button"
                          onClick={() => setReportTarget(ev)}
                          aria-label={`Report event ${ev.title}`}
                          className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Flag size={15} />
                        </button>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} className="text-slate-400" />
                        {ev.city}, {ev.country}
                        {ev.venueLabel ? ` (${ev.venueLabel})` : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {ev.visibility === 'PUBLIC'
                          ? 'Public'
                          : ev.visibility === 'CONNECTIONS'
                          ? 'Connections'
                          : ev.circleName || 'Community'}
                      </span>
                      {ev.cancelled && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-rose-600">Cancelled</span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed line-clamp-3">
                      {ev.description}
                    </p>

                    <button
                      type="button"
                      onClick={() => onOpenPublicProfile(ev.hostId)}
                      className="flex items-center gap-2 pt-1 text-left cursor-pointer group"
                    >
                      <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-200">
                        <SafeAvatar src={ev.hostPhoto} name={ev.hostName} />
                      </div>
                      <span className="text-xs font-bold text-slate-800 group-hover:text-rose-600">
                        Hosted by {ev.hostName}
                      </span>
                      {ev.hostVerified && <ShieldCheck size={13} className="text-emerald-600" />}
                    </button>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <button
                        type="button"
                        onClick={async () => {
                          const list = await fetchEventAttendees(ev.id);
                          setAttendeesModal({ event: ev, list });
                        }}
                        className="font-semibold hover:text-rose-600 tabular-nums cursor-pointer"
                      >
                        {ev.attendeeCount} going · {ev.interestedCount} interested
                        {ev.maxCapacity ? ` · Max ${ev.maxCapacity}` : ''}
                      </button>

                      {isHost && !ev.cancelled && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setInviteModalEvent(ev)}
                            className="font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            Invite
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await cancelSocialEvent(ev.id);
                              setEvents((prev) =>
                                prev.map((x) => (x.id === ev.id ? { ...x, cancelled: true } : x))
                              );
                            }}
                            className="font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            Cancel Event
                          </button>
                        </div>
                      )}
                    </div>

                    {!ev.cancelled && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRsvp(ev, 'GOING')}
                          className={`min-h-[40px] rounded-xl text-xs font-bold transition cursor-pointer ${
                            myStatus === 'GOING'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                          }`}
                        >
                          Going
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRsvp(ev, 'INTERESTED')}
                          className={`min-h-[40px] rounded-xl text-xs font-bold transition cursor-pointer ${
                            myStatus === 'INTERESTED'
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                          }`}
                        >
                          Interested
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRsvp(ev, 'CANCELLED')}
                          className={`min-h-[40px] rounded-xl text-xs font-bold transition cursor-pointer ${
                            myStatus === 'CANCELLED'
                              ? 'bg-slate-800 text-white'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                          }`}
                        >
                          Not Going
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Event Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-[170] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-event-title"
          onClick={() => !isSubmitting && setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateEvent}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 id="create-event-title" className="text-lg font-extrabold text-slate-900">
                Create Free Event
              </h2>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setCreateOpen(false)}
                aria-label="Close event creator"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="ev-title" className="block text-xs font-bold text-slate-700 mb-1">
                Event Title
              </label>
              <input
                id="ev-title"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Saturday Morning Coffee & Board Games"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ev-city" className="block text-xs font-bold text-slate-700 mb-1">
                  City / General Area
                </label>
                <input
                  id="ev-city"
                  type="text"
                  required
                  maxLength={64}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ev-country" className="block text-xs font-bold text-slate-700 mb-1">
                  Country
                </label>
                <input
                  id="ev-country"
                  type="text"
                  required
                  maxLength={64}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ev-starts" className="block text-xs font-bold text-slate-700 mb-1">
                  Date & Time
                </label>
                <input
                  id="ev-starts"
                  type="datetime-local"
                  required
                  value={startsAtInput}
                  onChange={(e) => setStartsAtInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-xs font-semibold"
                />
              </div>
              <div>
                <label htmlFor="ev-cap" className="block text-xs font-bold text-slate-700 mb-1">
                  Max Capacity (optional)
                </label>
                <input
                  id="ev-cap"
                  type="number"
                  min={2}
                  max={500}
                  value={maxCapacity}
                  onChange={(e) => setMaxCapacity(e.target.value)}
                  placeholder="Unlimited"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ev-venue" className="block text-xs font-bold text-slate-700 mb-1">
                General Venue Label (optional)
              </label>
              <input
                id="ev-venue"
                type="text"
                maxLength={120}
                value={venueLabel}
                onChange={(e) => setVenueLabel(e.target.value)}
                placeholder="e.g. Westlands public cafe area"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm"
              />
              <p className="text-[11px] text-slate-500 mt-1 flex items-start gap-1.5">
                <Info size={13} className="shrink-0 mt-0.5" />
                <span>
                  Use public meeting spots only. Pendo does not inspect or certify external venues — use Pendo Safety Check-In before meeting.
                </span>
              </p>
            </div>

            <div>
              <label htmlFor="ev-desc" className="block text-xs font-bold text-slate-700 mb-1">
                Event Details
              </label>
              <textarea
                id="ev-desc"
                rows={3}
                required
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What should guests expect?"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ev-vis" className="block text-xs font-bold text-slate-700 mb-1">
                  Visibility
                </label>
                <select
                  id="ev-vis"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as EventVisibility)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-bold"
                >
                  <option value="PUBLIC">Public (18+ Pendo)</option>
                  <option value="CONNECTIONS">Connections Only</option>
                  <option value="COMMUNITY">Community Circle</option>
                </select>
              </div>

              {visibility === 'COMMUNITY' && circles.length > 0 && (
                <div>
                  <label htmlFor="ev-circle" className="block text-xs font-bold text-slate-700 mb-1">
                    Community Circle
                  </label>
                  <select
                    id="ev-circle"
                    value={circleId}
                    onChange={(e) => setCircleId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-bold"
                  >
                    {circles.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cover Photo (optional)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                className="text-xs text-slate-600"
              />
            </div>

            {isSubmitting && coverFile && (
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Uploading cover... {uploadPercent}%</span>
                <button
                  type="button"
                  onClick={() => abortControllerRef.current?.abort()}
                  className="text-rose-600 font-bold hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setCreateOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                {isSubmitting && <Loader2 size={14} className="animate-spin" />}
                <span>Publish Event</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Attendees Modal */}
      {attendeesModal && (
        <div
          className="fixed inset-0 z-[180] bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendees-title"
          onClick={() => setAttendeesModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="attendees-title" className="text-base font-extrabold text-slate-900">
                Attendees · {attendeesModal.event.title}
              </h2>
              <button
                type="button"
                onClick={() => setAttendeesModal(null)}
                aria-label="Close attendees list"
                className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            {attendeesModal.list.length === 0 ? (
              <p className="text-xs text-slate-500">No RSVPs recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {attendeesModal.list.map((r) => (
                  <button
                    key={r.userId}
                    type="button"
                    onClick={() => {
                      setAttendeesModal(null);
                      onOpenPublicProfile(r.userId);
                    }}
                    className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full overflow-hidden">
                        <SafeAvatar src={r.userPhoto} name={r.userName} />
                      </div>
                      <span className="text-xs font-bold text-slate-900">{r.userName}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {r.status === 'GOING' ? 'Going' : 'Interested'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Invite Connections Modal */}
      {inviteModalEvent && (
        <div
          className="fixed inset-0 z-[180] bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-conn-title"
          onClick={() => setInviteModalEvent(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="invite-conn-title" className="text-base font-extrabold text-slate-900">
                Invite Connections
              </h2>
              <button
                type="button"
                onClick={() => setInviteModalEvent(null)}
                aria-label="Close invite modal"
                className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            {acceptedConnections.length === 0 ? (
              <p className="text-xs text-slate-500">Connect with members first to invite them directly.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {acceptedConnections.map((conn) => {
                  const key = `${inviteModalEvent.id}_${conn.id}`;
                  const sent = invitedSet.has(key);
                  return (
                    <div key={conn.id} className="flex items-center justify-between p-2 rounded-xl border border-slate-100">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full overflow-hidden">
                          <SafeAvatar src={conn.photo} name={conn.name} />
                        </div>
                        <span className="text-xs font-bold text-slate-900">{conn.name}</span>
                      </div>
                      <button
                        type="button"
                        disabled={sent}
                        onClick={async () => {
                          await inviteConnectionToEvent({
                            event: inviteModalEvent,
                            inviterId: currentUid,
                            inviterName: currentUser.name || 'Member',
                            inviteeId: conn.id,
                          });
                          setInvitedSet((prev) => new Set(prev).add(key));
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:bg-emerald-600 cursor-pointer"
                      >
                        {sent ? 'Invited' : 'Invite'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Report Event Modal */}
      {reportTarget && (
        <div
          className="fixed inset-0 z-[180] bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-event-title"
          onClick={() => setReportTarget(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await submitSocialReport({
                reporterId: currentUid,
                reporterName: currentUser.name || 'Pendo Member',
                targetType: 'EVENT',
                targetId: reportTarget.id,
                targetOwnerId: reportTarget.hostId,
                targetExcerpt: `${reportTarget.title} (${reportTarget.city})`,
                reason: reportReason,
                details: reportDetails.trim() || reportReason,
              });
              setReportTarget(null);
              setReportDetails('');
              onNotify?.('Event report submitted.', 'success');
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <h2 id="report-event-title" className="text-base font-extrabold text-slate-900">
              Report Event
            </h2>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as ReportReason)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-semibold"
            >
              <option value="INAPPROPRIATE_CONTENT">Inappropriate Event</option>
              <option value="SCAM_OR_SOLICITATION">Scam or Commercial Solicitation</option>
              <option value="HARASSMENT">Harassment / Unsafe Behavior</option>
              <option value="OTHER">Other Concern</option>
            </select>
            <textarea
              rows={3}
              maxLength={600}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Explain why this event should be reviewed..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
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
