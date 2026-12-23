import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Briefcase,
  GraduationCap,
  Heart,
  Share2,
  ShieldCheck,
  ArrowLeft,
  Calendar,
  Sparkles,
  Eye,
  MessageCircle,
  Quote,
  User,
  Phone,
  Video
} from 'lucide-react';
import { Profile, DEFAULT_AVATAR_PLACEHOLDER, isProfileActive } from '../types';
import { fetchPublicProfileBySlug, fetchPublicProfiles, recordProfileView, trackTelemetry } from '../lib/api';
import { updateSEO, injectProfileJsonLd } from '../lib/seo';
import { logProfileView, logProfileDuration, logCallStarted, logRecentlyViewed } from '../lib/analytics';
import { getSimilarProfiles } from '../lib/recommendations';
import { recordRecentlyViewed } from '../lib/recentlyViewed';
import { useOnlinePresence } from '../lib/presence';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ContactModal } from '../components/ContactModal';
import { ShareModal } from '../components/ShareModal';
import { MessageChatModal } from '../components/MessageChatModal';
import { VideoCallModal } from '../components/VideoCallModal';
import { CallLimitModal } from '../components/CallLimitModal';
import { AdInterstitialModal } from '../components/AdInterstitialModal';
import { StoryViewerModal } from '../components/StoryViewerModal';
import { AdsterraBanner } from '../components/AdsterraBanner';
import { ProfileMediaThumbnail } from '../components/ProfileMediaThumbnail';
import { useCallLimit } from '../hooks/useCallLimit';

export const ProfileDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const lastTrackedProfileSlugRef = useRef<string | null>(null);

  // Call Limit Management
  const { callsUsed, callsRemaining, canCall, consumeCall } = useCallLimit();
  const [isLimitModalOpen, setIsLimitModalOpen] = useState(false);
  const [isAdInterstitialOpen, setIsAdInterstitialOpen] = useState(false);

  // Modals
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isMessageOpen, setIsMessageOpen] = useState(false);
  const [isVideoCallOpen, setIsVideoCallOpen] = useState(false);
  const [isStoryOpen, setIsStoryOpen] = useState(false);

  // Keep session presence lifecycle active; display published profile Active status
  useOnlinePresence(profile);
  const isActive = isProfileActive(profile);

  // Compute similarity-ranked recommendations cleanly with memoization
  const relatedProfiles = useMemo(
    () => getSimilarProfiles(profile, allProfiles, 3),
    [profile, allProfiles]
  );

  // Initiate call with limit check + standardized call_started tracking
  const handleInitiateCall = () => {
    if (!profile) return;
    logCallStarted({
      profileSlug: profile.slug,
      source: 'profile_detail',
      limitBlocked: !canCall,
    });
    if (!canCall) {
      setIsLimitModalOpen(true);
    } else {
      setIsVideoCallOpen(true);
    }
  };

  const handleAdInterstitialComplete = () => {
    setIsAdInterstitialOpen(false);
    setIsVideoCallOpen(true);
  };

  // Load full profile collection once for similarity scoring (avoids redundant reads on navigation)
  useEffect(() => {
    if (allProfiles.length > 0) return;
    let isMounted = true;
    fetchPublicProfiles().then((all) => {
      if (isMounted && Array.isArray(all)) {
        setAllProfiles(all);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [allProfiles.length]);

  useEffect(() => {
    if (!slug) return;

    let isMounted = true;
    setLoading(true);
    setError(null);

    // Fetch from Express API
    fetchPublicProfileBySlug(slug)
      .then((data) => {
        if (!isMounted) return;
        if (!data) {
          setError('The requested matrimonial portfolio could not be found.');
          setLoading(false);
          return;
        }

        setProfile(data);
        setLoading(false);

        // SEO & Analytics
        updateSEO({
          title: `${data.fullName} - Matrimonial Portfolio & Proposal | Call Me`,
          description: `${data.fullName}, ${data.age} yrs, ${data.profession} based in ${data.city}, ${data.country}. ${data.proposalMessage || data.bio}`,
          image: data.image,
          url: window.location.href
        });

        injectProfileJsonLd(data);
        recordProfileView(data.slug);
        trackTelemetry({
          type: 'page_view',
          profileSlug: data.slug,
          timestamp: new Date().toISOString()
        });

        // Fire profile_view and record Recently Viewed once per unique route slug load
        if (lastTrackedProfileSlugRef.current !== data.slug) {
          lastTrackedProfileSlugRef.current = data.slug;
          logProfileView({
            profileSlug: data.slug,
            profession: data.profession,
            country: data.country,
            isFeatured: Boolean(data.featured),
          });

          if (isProfileActive(data)) {
            const historyResult = recordRecentlyViewed(data);
            if (historyResult.recorded) {
              logRecentlyViewed({
                profileSlug: data.slug,
                historyCount: historyResult.entries.length,
                isRevisit: historyResult.isRevisit,
              });
            }
          }
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err.message || 'Error loading profile.');
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [slug]);

  // Track active profile engagement duration (visibilitychange + pagehide + unmount, >= 2s, no double-counting)
  useEffect(() => {
    if (!profile?.slug) return;

    const targetSlug = profile.slug;
    let accumulatedMs = 0;
    let activeStartMs: number | null = document.hidden ? null : Date.now();
    let hasSent = false;

    const flushDuration = () => {
      if (hasSent) return;
      hasSent = true;
      if (activeStartMs !== null) {
        accumulatedMs += Date.now() - activeStartMs;
        activeStartMs = null;
      }
      const durationSeconds = Math.round(accumulatedMs / 1000);
      if (durationSeconds >= 2) {
        logProfileDuration({
          profileSlug: targetSlug,
          durationSeconds,
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (activeStartMs !== null) {
          accumulatedMs += Date.now() - activeStartMs;
          activeStartMs = null;
        }
      } else if (!hasSent && activeStartMs === null) {
        activeStartMs = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushDuration);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushDuration);
      flushDuration();
    };
  }, [profile?.slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
          <div className="w-12 h-12 border-3 border-rose-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-500">Retrieving candidate portfolio...</p>
        </div>
        <Footer />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
        <Navbar />
        <div className="max-w-md mx-auto my-auto p-8 bg-white rounded-3xl border border-slate-200 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <Heart className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold font-serif-luxury text-slate-900">Portfolio Unavailable</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            {error || 'This candidate portfolio is currently unpublished or has been archived.'}
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Directory</span>
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col selection:bg-amber-500 selection:text-black">
      <Navbar />

      <main className="flex-1 pb-16">
        {/* Back breadcrumb */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-amber-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-amber-300" />
            <span>Back to Candidate Directory</span>
          </Link>
        </div>

        {/* Hero Portfolio Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-4">
          <div className="bg-[#090e1a]/95 rounded-3xl border border-amber-200/20 shadow-[0_16px_50px_rgba(0,0,0,0.6)] overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Column: Image & Media Gallery */}
              <div className="lg:col-span-5 relative bg-[#050811] min-h-[420px] lg:min-h-[540px] flex flex-col justify-end p-6 overflow-hidden">
                <ProfileMediaThumbnail
                  profile={profile}
                  alt={profile.fullName}
                  loading="eager"
                  priorityBoost
                  className="absolute inset-0 w-full h-full overflow-hidden bg-[#050811]"
                  imgClassName="w-full h-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090e1a] via-[#090e1a]/30 to-black/20" />

                {/* Top Overlay Badges */}
                <div className="absolute top-4 inset-x-4 flex items-center justify-between z-10">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#050811]/90 text-amber-200 border border-amber-300/30 shadow-md backdrop-blur-md flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                      <span>Verified Portfolio</span>
                    </span>
                    <span
                      className="px-3 py-1 rounded-full text-xs font-semibold bg-[#050811]/90 border border-white/10 shadow-md backdrop-blur-md flex items-center gap-1.5"
                      title={isActive ? 'Active published profile' : 'Inactive profile'}
                    >
                      {isActive ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-[#00D084] shadow-[0_0_8px_rgba(0,208,132,0.85)]" />
                          <span className="text-[#00D084]">Active</span>
                        </>
                      ) : (
                        <>
                          <span className="w-2 h-2 rounded-full bg-[#64748B]" />
                          <span className="text-slate-400">Inactive</span>
                        </>
                      )}
                    </span>
                    {profile.featured && (
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/40 shadow-md flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-300 fill-amber-300/30" />
                        Featured
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Overlay Badges: Story on Left & Video Call Ready on Right */}
                <div className="relative z-10 flex items-center justify-between gap-2 pt-6">
                  {profile.story?.slides && profile.story.slides.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setIsStoryOpen(true)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#050811]/90 hover:bg-black text-amber-200 hover:text-white border border-amber-300/35 backdrop-blur-md flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap active:scale-95"
                      title="View candidate story portfolio"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 fill-amber-300/30 shrink-0" />
                      <span>View Story Portfolio</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <span
                    className="ml-auto px-3 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-pink-500 via-rose-500 to-pink-600 text-white border border-white/20 shadow-md shadow-pink-950/40 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    title="Video Call Ready"
                  >
                    <Video className="w-3.5 h-3.5 text-white fill-white/20 shrink-0" />
                    <span className="leading-none">Video Call Ready</span>
                  </span>
                </div>
              </div>

              {/* Right Column: Key Details & Proposal */}
              <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-amber-300 bg-amber-500/10 px-3 py-1 rounded-lg border border-amber-400/20">
                      {profile.profession}
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      ID: {profile.id}
                    </span>
                  </div>

                  <div>
                    <h1 className="text-3xl sm:text-4xl font-bold font-serif-luxury text-white leading-tight">
                      {profile.fullName}
                    </h1>
                    <p className="text-sm text-slate-300 flex items-center gap-1.5 mt-1">
                      <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{profile.city}, {profile.state ? `${profile.state}, ` : ''}{profile.country}</span>
                    </p>
                  </div>

                  {/* Highlight Stats Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                    <div className="p-3.5 rounded-2xl bg-[#050811]/90 border border-white/5">
                      <span className="text-[11px] font-medium text-slate-400 block">Age &amp; Status</span>
                      <span className="text-sm font-bold text-white">{profile.age} yrs • {profile.maritalStatus}</span>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#050811]/90 border border-white/5">
                      <span className="text-[11px] font-medium text-slate-400 block">Education</span>
                      <span className="text-sm font-bold text-white truncate block" title={profile.education}>
                        {profile.education}
                      </span>
                    </div>
                    {profile.religion && (
                      <div className="p-3.5 rounded-2xl bg-[#050811]/90 border border-white/5">
                        <span className="text-[11px] font-medium text-slate-400 block">Faith / Values</span>
                        <span className="text-sm font-bold text-white truncate block">{profile.religion}</span>
                      </div>
                    )}
                  </div>

                  {/* Personal Bio */}
                  {profile.bio && (
                    <div className="space-y-1.5 pt-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Personal Background</h3>
                      <p className="text-sm text-slate-200 leading-relaxed font-normal">{profile.bio}</p>
                    </div>
                  )}

                  {/* Formal Matrimonial Proposal Message */}
                  {profile.proposalMessage && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#050811] border border-amber-200/15 relative space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200 uppercase tracking-wider">
                        <Quote className="w-3.5 h-3.5 text-amber-300" />
                        <span>Direct Matrimonial Proposal Statement</span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed italic">
                        "{profile.proposalMessage}"
                      </p>
                    </div>
                  )}
                </div>

                {/* Primary Action Buttons: [ Inquire Privately ] [ Video Call ] [ Share ] */}
                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsMessageOpen(true)}
                    className="flex-1 min-w-[140px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer"
                    title={`Send inquiry to ${profile.fullName}`}
                  >
                    <MessageCircle className="w-4 h-4 text-slate-950" />
                    <span>Inquire Privately</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleInitiateCall}
                    className="flex-1 min-w-[140px] py-3.5 px-6 rounded-2xl bg-[#050811] hover:bg-[#10182b] text-slate-100 hover:text-white border border-amber-200/20 hover:border-amber-300/50 font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                    title={`Call ${profile.fullName}`}
                  >
                    <Phone className="w-4 h-4 text-rose-400" />
                    <span>Call Me</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsShareOpen(true)}
                    className="py-3.5 px-4 rounded-2xl bg-[#050811] hover:bg-[#10182b] text-slate-300 hover:text-white border border-white/10 flex items-center gap-2 transition-colors cursor-pointer"
                    title="Share Profile"
                  >
                    <Share2 className="w-4 h-4 text-amber-300" />
                    <span className="hidden sm:inline">Share</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Detailed Attribute Matrix */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-6">
          <div className="bg-[#090e1a]/95 rounded-3xl border border-amber-200/15 p-6 sm:p-8 space-y-6 shadow-xl">
            <h2 className="text-xl font-bold font-serif-luxury text-white border-b border-white/10 pb-3">
              Candidate Attributes &amp; Preferences
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              {profile.height && (
                <div className="p-3 rounded-xl bg-[#050811]/80 border border-white/5 space-y-1">
                  <span className="text-slate-400 font-medium">Height</span>
                  <p className="font-semibold text-white text-sm">{profile.height}</p>
                </div>
              )}
              {profile.motherTongue && (
                <div className="p-3 rounded-xl bg-[#050811]/80 border border-white/5 space-y-1">
                  <span className="text-slate-400 font-medium">Languages</span>
                  <p className="font-semibold text-white text-sm">{profile.motherTongue}</p>
                </div>
              )}
              {profile.religion && (
                <div className="p-3 rounded-xl bg-[#050811]/80 border border-white/5 space-y-1">
                  <span className="text-slate-400 font-medium">Religion &amp; Values</span>
                  <p className="font-semibold text-white text-sm">{profile.religion}</p>
                </div>
              )}
              {profile.maritalStatus && (
                <div className="p-3 rounded-xl bg-[#050811]/80 border border-white/5 space-y-1">
                  <span className="text-slate-400 font-medium">Marital Status</span>
                  <p className="font-semibold text-white text-sm">{profile.maritalStatus}</p>
                </div>
              )}
            </div>

            {/* Hobbies & Interests */}
            {profile.hobbies && profile.hobbies.length > 0 && (
              <div className="pt-4 border-t border-white/10 space-y-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Interests &amp; Passions
                </span>
                <div className="flex flex-wrap gap-2">
                  {profile.hobbies.map((hobby, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-full text-xs font-medium bg-[#050811] text-amber-200 border border-amber-300/20"
                    >
                      {hobby}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Profile Tags */}
            {profile.tags && profile.tags.length > 0 && (
              <div className="pt-4 border-t border-white/10 space-y-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Focus Tags
                </span>
                <div className="flex flex-wrap gap-2">
                  {profile.tags.map((tag, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-lg text-xs font-medium bg-[#11192d] text-slate-200 border border-white/5"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Network Banner (320x50) */}
          <AdsterraBanner slotName="profile_inline" placementKey="profileBanner" lazy />

          {/* Gallery if present */}
          {profile.gallery && profile.gallery.filter(Boolean).length > 0 && (
            <div className="bg-[#090e1a]/95 rounded-3xl border border-amber-200/15 p-6 sm:p-8 space-y-4 shadow-xl">
              <h3 className="text-xl font-bold font-serif-luxury text-white">
                Portfolio Gallery
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {profile.gallery.filter(img => Boolean(img && img.trim())).map((imgUrl, i) => (
                  <div key={i} className="aspect-square rounded-2xl overflow-hidden bg-[#050811] border border-white/10">
                    <img
                      src={imgUrl}
                      alt={`Gallery item ${i + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Similar Candidates Section */}
        {relatedProfiles.length > 0 && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-bold font-serif-luxury text-white">
                  Recommended Matches
                </h3>
                <p className="text-xs text-slate-400">Other verified candidates with compatible preferences</p>
              </div>
              <Link to="/" className="text-xs font-semibold text-amber-300 hover:text-amber-200">
                View All Directory →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {relatedProfiles.map((rel) => (
                <div
                  key={rel.id}
                  className="bg-[#090e1a]/95 rounded-3xl border border-amber-200/15 overflow-hidden shadow-md hover:shadow-xl transition-all group"
                >
                  <Link to={`/profile/${rel.slug}`} className="block relative aspect-[4/3] bg-[#050811] overflow-hidden">
                    <ProfileMediaThumbnail
                      profile={rel}
                      alt={rel.fullName}
                      loading="lazy"
                      className="relative w-full h-full overflow-hidden bg-[#050811]"
                      imgClassName="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#050811]/80 text-amber-100 border border-white/10 backdrop-blur-md">
                      {rel.age} yrs
                    </div>
                    <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gradient-to-r from-pink-500 via-rose-500 to-pink-600 text-white border border-white/20 shadow-md shadow-pink-950/40 flex items-center gap-1 whitespace-nowrap shrink-0">
                      <Video className="w-2.5 h-2.5 text-white fill-white/20 shrink-0" />
                      <span>Video Call Ready</span>
                    </span>
                  </Link>
                  <div className="p-4 space-y-2">
                    <h4 className="font-bold font-serif-luxury text-white group-hover:text-amber-200 transition-colors">
                      {rel.fullName}
                    </h4>
                    <p className="text-xs text-slate-300 truncate">{rel.profession}</p>
                    <p className="text-[11px] text-slate-400">{rel.city}, {rel.country}</p>
                    <div className="pt-2">
                      <Link
                        to={`/profile/${rel.slug}`}
                        className="block text-center py-2.5 rounded-xl bg-[#050811] hover:bg-[#121c32] text-amber-200 hover:text-white border border-amber-300/20 text-xs font-semibold transition-colors"
                      >
                        View Profile
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-6 w-full">
        <AdsterraBanner slotName="footer" placementKey="footerBanner" lazy />
      </div>

      <Footer />

      {/* Contact Channels Modal */}
      <ContactModal
        profile={profile}
        isOpen={isContactOpen}
        onClose={() => setIsContactOpen(false)}
      />

      {/* Share Modal */}
      <ShareModal
        profile={profile}
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
      />

      {/* Message Chat Modal */}
      <MessageChatModal
        profile={profile}
        isOpen={isMessageOpen}
        onClose={() => setIsMessageOpen(false)}
        source="profile_detail"
      />

      {/* Simulated Video Call Modal */}
      {isVideoCallOpen && (
        <VideoCallModal
          profile={profile}
          isOpen={isVideoCallOpen}
          onClose={() => setIsVideoCallOpen(false)}
          onCallCompleted={() => consumeCall()}
          onOpenContact={() => {
            setIsVideoCallOpen(false);
            setIsContactOpen(true);
          }}
        />
      )}

      {/* Story Viewer Modal */}
      {isStoryOpen && profile && (
        <StoryViewerModal
          profile={profile}
          isOpen={isStoryOpen}
          onClose={() => setIsStoryOpen(false)}
          onOpenContact={() => {
            setIsStoryOpen(false);
            setIsContactOpen(true);
          }}
        />
      )}

      {/* Call Limit Reached Modal */}
      {isLimitModalOpen && (
        <CallLimitModal
          isOpen={isLimitModalOpen}
          callsUsed={callsUsed}
          onClose={() => setIsLimitModalOpen(false)}
          onWatchAd={() => {
            setIsLimitModalOpen(false);
            setIsAdInterstitialOpen(true);
          }}
        />
      )}

      {/* 10-Second Sponsor Ad Interstitial */}
      {isAdInterstitialOpen && (
        <AdInterstitialModal
          isOpen={isAdInterstitialOpen}
          onComplete={handleAdInterstitialComplete}
        />
      )}
    </div>
  );
};
