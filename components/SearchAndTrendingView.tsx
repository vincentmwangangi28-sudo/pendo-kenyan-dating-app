import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Hash,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  CircleCommunity,
  GlobalSearchResults,
  HashtagRecord,
  MatchProfile,
  SocialEvent,
  SocialPost,
  UserProfile,
} from '../types';
import { SafeAvatar } from './ui/SafeAvatar';
import {
  executeGlobalSearch,
  fetchTrendingHashtags,
  toggleFollowHashtag,
} from '../services/socialService';
import { safeStorage } from '../services/storage';
import { formatLocaleDate } from '../src/lib/i18n';
import { useLanguage } from '../src/contexts/LanguageContext';

interface SearchAndTrendingViewProps {
  currentUser: UserProfile;
  currentUid: string;
  localProfiles: MatchProfile[];
  localCommunities: CircleCommunity[];
  localPosts: SocialPost[];
  localEvents: SocialEvent[];
  blockedUserIds: string[];
  mutedUserIds: string[];
  followedHashtags: string[];
  onToggleFollowHashtagLocal: (tag: string, followed: boolean) => void;
  onOpenHashtagFeed: (tag: string) => void;
  onOpenPublicProfile: (uid: string) => void;
  onOpenVibes: () => void;
  onOpenEvents: () => void;
}

const RECENT_SEARCHES_KEY = 'pendo_recent_searches_v1';

export const SearchAndTrendingView: React.FC<SearchAndTrendingViewProps> = ({
  currentUid,
  localProfiles,
  localCommunities,
  localPosts,
  localEvents,
  blockedUserIds,
  mutedUserIds,
  followedHashtags,
  onToggleFollowHashtagLocal,
  onOpenHashtagFeed,
  onOpenPublicProfile,
  onOpenVibes,
  onOpenEvents,
}) => {
  const { language } = useLanguage();
  const [queryText, setQueryText] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'PEOPLE' | 'COMMUNITIES' | 'POSTS' | 'EVENTS' | 'HASHTAGS'>('ALL');
  const [trendingTags, setTrendingTags] = useState<HashtagRecord[]>([]);
  const [results, setResults] = useState<GlobalSearchResults>({
    profiles: [],
    communities: [],
    posts: [],
    events: [],
    hashtags: [],
  });
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = safeStorage.getItem(RECENT_SEARCHES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    fetchTrendingHashtags(localPosts)
      .then((tags) => setTrendingTags(tags))
      .catch(() => {});
  }, [localPosts.length]);

  useEffect(() => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setResults({
        profiles: [],
        communities: [],
        posts: [],
        events: [],
        hashtags: trendingTags,
      });
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await executeGlobalSearch({
          queryText: trimmed,
          localProfiles,
          localCommunities,
          localPosts,
          localEvents,
          localHashtags: trendingTags,
          blockedIds: blockedUserIds,
          mutedIds: mutedUserIds,
        });
        setResults(res);
      } catch {
        setSearchError('Unable to complete search right now. Try again shortly.');
      } finally {
        setIsSearching(false);
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [queryText, localProfiles, localCommunities, localPosts, localEvents, trendingTags, blockedUserIds, mutedUserIds]);

  const recordSearchTerm = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const updated = [clean, ...recentSearches.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    setRecentSearches(updated);
    safeStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
  };

  const handleToggleFollowTag = async (tag: string) => {
    const clean = tag.toLowerCase().replace(/^#/, '');
    const isCurrently = followedHashtags.includes(clean);
    const next = await toggleFollowHashtag(currentUid, clean, isCurrently);
    onToggleFollowHashtagLocal(clean, next);
  };

  const hasQuery = queryText.trim().length > 0;
  const totalMatches =
    results.profiles.length +
    results.communities.length +
    results.posts.length +
    results.events.length +
    results.hashtags.length;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          Global Search & Trending Topics
        </h1>
        <p className="text-xs text-slate-500">
          Search public 18+ profiles, Vibe Circles, public posts, upcoming events, and hashtags
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          recordSearchTerm(queryText);
        }}
        className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-2"
      >
        <Search size={18} className="text-slate-400 ml-2 shrink-0" />
        <input
          type="search"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search people, cities, communities, events, or #hashtags..."
          aria-label="Global Pendo search"
          className="flex-1 min-h-[44px] bg-transparent text-sm text-slate-900 focus:outline-none"
        />
        {queryText && (
          <button
            type="button"
            onClick={() => setQueryText('')}
            aria-label="Clear search query"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X size={16} />
          </button>
        )}
        <button
          type="submit"
          className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          Search
        </button>
      </form>

      {/* Recent Searches */}
      {!hasQuery && recentSearches.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-500">Recent:</span>
          {recentSearches.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQueryText(term)}
              className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700 cursor-pointer"
            >
              {term}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setRecentSearches([]);
              safeStorage.removeItem(RECENT_SEARCHES_KEY);
            }}
            className="text-slate-400 hover:text-rose-600 font-semibold cursor-pointer ml-1"
          >
            Clear
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'ALL', label: 'All' },
            { id: 'PEOPLE', label: `People (${results.profiles.length})` },
            { id: 'COMMUNITIES', label: `Communities (${results.communities.length})` },
            { id: 'POSTS', label: `Posts (${results.posts.length})` },
            { id: 'EVENTS', label: `Events (${results.events.length})` },
            { id: 'HASHTAGS', label: `Hashtags (${results.hashtags.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeTab === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {searchError && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
          {searchError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main Results Column */}
        <div className="lg:col-span-2 space-y-5">
          {isSearching ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <Loader2 size={24} className="animate-spin text-rose-600 mx-auto mb-2" />
              <p className="text-xs text-slate-500">Searching Pendo...</p>
            </div>
          ) : !hasQuery ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
              <Search size={26} className="text-slate-400 mx-auto" />
              <h2 className="text-sm font-extrabold text-slate-900">Start exploring Pendo</h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Type a city, interest, member name, community, event, or #hashtag above. Private chats and account details never appear in search.
              </p>
            </div>
          ) : totalMatches === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
              <h2 className="text-sm font-extrabold text-slate-900">No matches for &ldquo;{queryText}&rdquo;</h2>
              <p className="text-xs text-slate-500">Try a broader keyword, city, or topic.</p>
            </div>
          ) : (
            <>
              {(activeTab === 'ALL' || activeTab === 'PEOPLE') && results.profiles.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-extrabold text-slate-900">People</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {results.profiles.map((prof) => (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => onOpenPublicProfile(prof.id)}
                        className="bg-white rounded-2xl border border-slate-200 hover:border-rose-300 p-3.5 flex items-center gap-3 text-left transition cursor-pointer"
                      >
                        <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 border border-slate-200">
                          <SafeAvatar src={prof.photoUrl} name={prof.name} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="text-sm font-extrabold text-slate-900 truncate">
                              {prof.name}, {prof.age}
                            </span>
                            {prof.isVerified && <ShieldCheck size={14} className="text-emerald-600 shrink-0" />}
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {prof.location}
                            {prof.country ? `, ${prof.country}` : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {(activeTab === 'ALL' || activeTab === 'COMMUNITIES') && results.communities.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-extrabold text-slate-900">Communities</h2>
                  <div className="space-y-2.5">
                    {results.communities.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={onOpenVibes}
                        className="w-full bg-white rounded-2xl border border-slate-200 hover:border-rose-300 p-4 text-left transition cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-slate-900">{c.name}</span>
                          <span className="text-xs text-slate-500 tabular-nums">{c.memberCount} members</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{c.tagline || c.description}</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {(activeTab === 'ALL' || activeTab === 'EVENTS') && results.events.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-extrabold text-slate-900">Public Events</h2>
                  <div className="space-y-2.5">
                    {results.events.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={onOpenEvents}
                        className="w-full bg-white rounded-2xl border border-slate-200 hover:border-rose-300 p-4 text-left transition cursor-pointer"
                      >
                        <p className="text-xs font-bold text-rose-600">{formatLocaleDate(ev.startsAt, language)}</p>
                        <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">{ev.title}</h3>
                        <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                          <MapPin size={12} /> {ev.city}, {ev.country}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {(activeTab === 'ALL' || activeTab === 'POSTS') && results.posts.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-extrabold text-slate-900">Public Posts</h2>
                  <div className="space-y-2.5">
                    {results.posts.map((post) => (
                      <div
                        key={post.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenPublicProfile(post.authorId)}
                          className="text-xs font-extrabold text-slate-900 hover:text-rose-600 cursor-pointer"
                        >
                          {post.authorName}
                        </button>
                        <p className="text-xs text-slate-700 leading-relaxed">{post.content}</p>
                        {post.hashtags.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {post.hashtags.map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => onOpenHashtagFeed(t)}
                                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                              >
                                #{t}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Trending Hashtags Sidebar */}
        <aside className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-rose-600" />
            <h2 className="text-sm font-extrabold text-slate-900">Trending Hashtags</h2>
          </div>

          {trendingTags.length === 0 ? (
            <p className="text-xs text-slate-500">
              No public hashtags yet. Include #topics in public posts to populate real trends.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {trendingTags.map((tag) => {
                const isFollowing = followedHashtags.includes(tag.tag);
                return (
                  <div key={tag.tag} className="py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenHashtagFeed(tag.tag)}
                      className="text-left min-w-0 cursor-pointer group"
                    >
                      <p className="text-xs font-extrabold text-slate-900 group-hover:text-rose-600 truncate">
                        #{tag.tag}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {tag.postsCount} {tag.postsCount === 1 ? 'public post' : 'public posts'}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFollowTag(tag.tag)}
                      className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold transition cursor-pointer shrink-0 ${
                        isFollowing
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
