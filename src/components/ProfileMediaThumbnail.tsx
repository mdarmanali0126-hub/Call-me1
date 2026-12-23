import React, { useEffect, useRef, useState } from 'react';
import { Play, RefreshCw, VideoOff } from 'lucide-react';
import { Profile, DEFAULT_AVATAR_PLACEHOLDER } from '../types';
import { getProfileVideoConfig } from '../lib/profileVideo';

interface ProfileMediaThumbnailProps {
  profile: Profile;
  alt?: string;
  className?: string;
  imgClassName?: string;
  videoClassName?: string;
  loading?: 'lazy' | 'eager';
  compact?: boolean;
}

/**
 * Video-first profile card media component with unlimited simultaneous playback:
 *
 * - When a profile has a valid HTTPS `videoUrl`:
 *   - Renders ONLY the `<video>` element on a neutral dark loading surface.
 *   - Never renders the old profile `<img>`, never sets a `poster` attribute,
 *     and never crossfades from or silently reverts to the old image.
 *   - Immediately requests muted, inline, looping autoplay on mount without
 *     waiting for scroll, click, hover, or any concurrency cap.
 *   - Continues playing while scrolling.
 *   - Shows a clear Play button if autoplay is blocked, or a subtle retry state
 *     if the video fails to load.
 *   - Cleans up media buffers on unmount.
 *
 * - When `videoUrl` is empty or invalid:
 *   - Renders the existing profile `<img>` unchanged.
 */
const ProfileMediaThumbnailInner: React.FC<ProfileMediaThumbnailProps> = ({
  profile,
  alt,
  className = 'relative w-full h-full overflow-hidden bg-[#08080A]',
  imgClassName = 'w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500 ease-out',
  videoClassName = 'w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500 ease-out pointer-events-none',
  loading = 'lazy',
  compact = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoConfig = getProfileVideoConfig(profile);
  const hasVideo = videoConfig.enabled && Boolean(videoConfig.url);

  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const displayAlt =
    alt || (profile.fullName && profile.fullName.trim()) || 'Candidate Portfolio';

  // Reset playback status whenever URL or retry counter changes
  useEffect(() => {
    setIsLoaded(false);
    setHasError(false);
    setAutoplayBlocked(false);
  }, [videoConfig.url, retryCount]);

  // Immediately load and request muted inline looping autoplay — no concurrency limit, no scroll gating
  useEffect(() => {
    if (!hasVideo) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    let retriedOnCanPlay = false;

    const applyPlaybackProps = () => {
      video.muted = true;
      video.defaultMuted = true;
      video.setAttribute('muted', '');
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
    };

    const requestPlay = (fromCanPlay = false) => {
      if (cancelled) return;
      applyPlaybackProps();

      const playPromise = video.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (!cancelled) {
              setIsLoaded(true);
              setAutoplayBlocked(false);
              setHasError(false);
            }
          })
          .catch((err: unknown) => {
            if (cancelled) return;
            const errName = err instanceof Error ? err.name : '';
            if (errName === 'AbortError') return;
            if (errName === 'NotSupportedError') {
              setHasError(true);
              setAutoplayBlocked(false);
              return;
            }
            if (!fromCanPlay && !retriedOnCanPlay && video.readyState < 3) {
              return;
            }
            // Autoplay blocked: show clear Play button on neutral surface (never show old image)
            setAutoplayBlocked(true);
          });
      }
    };

    const handleLoadedData = () => {
      if (!cancelled) {
        setIsLoaded(true);
      }
    };

    const handlePlaying = () => {
      if (!cancelled) {
        setIsLoaded(true);
        setAutoplayBlocked(false);
        setHasError(false);
      }
    };

    const handleCanPlay = () => {
      if (!cancelled && video.paused && !retriedOnCanPlay) {
        retriedOnCanPlay = true;
        requestPlay(true);
      }
    };

    const handleError = () => {
      if (cancelled) return;
      setHasError(true);
      setIsLoaded(false);
      setAutoplayBlocked(false);
    };

    video.addEventListener('loadeddata', handleLoadedData);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('error', handleError);

    applyPlaybackProps();
    if (video.getAttribute('src') !== videoConfig.url) {
      video.setAttribute('src', videoConfig.url);
      video.load();
    }
    requestPlay(false);

    return () => {
      cancelled = true;
      video.removeEventListener('loadeddata', handleLoadedData);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('error', handleError);
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // Ignore teardown errors
      }
    };
  }, [hasVideo, videoConfig.url, retryCount]);

  const handleManualPlay = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute('muted', '');
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');

    if (video.getAttribute('src') !== videoConfig.url) {
      video.setAttribute('src', videoConfig.url);
      video.load();
    }

    const playPromise = video.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setIsLoaded(true);
          setAutoplayBlocked(false);
          setHasError(false);
        })
        .catch(() => {
          setHasError(true);
          setAutoplayBlocked(false);
        });
    }
  };

  const handleRetry = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setRetryCount((prev) => prev + 1);
  };

  // Profile without a valid videoUrl: display existing profile image normally
  if (!hasVideo) {
    return (
      <div className={className}>
        <img
          src={profile.image || DEFAULT_AVATAR_PLACEHOLDER}
          alt={displayAlt}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          className={imgClassName}
        />
      </div>
    );
  }

  // Profile WITH a valid videoUrl: render VIDEO ONLY on a neutral dark loading surface
  return (
    <div className={`${className} bg-[#0B0B0F]`}>
      {/* Neutral loading shimmer shown only before first frame arrives (never the old image) */}
      {!isLoaded && !hasError && !autoplayBlocked && (
        <div
          className="absolute inset-0 bg-[#121218] animate-pulse pointer-events-none"
          aria-hidden="true"
        />
      )}

      {!hasError && (
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={displayAlt}
          disablePictureInPicture
          controlsList="nodownload nofullscreen noremoteplayback"
          className={videoClassName}
        />
      )}

      {/* Clear Play button overlay if browser blocks autoplay (no old profile image) */}
      {autoplayBlocked && !hasError && (
        <button
          type="button"
          onClick={handleManualPlay}
          aria-label={`Play video for ${displayAlt}`}
          title="Play video"
          className={`absolute inset-0 m-auto rounded-full bg-[#09090B]/80 hover:bg-[#09090B]/95 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer z-20 ${
            compact ? 'w-7 h-7' : 'w-12 h-12'
          }`}
        >
          <Play className={compact ? 'w-3 h-3 fill-white text-white ml-0.5' : 'w-5 h-5 fill-white text-white ml-0.5'} />
        </button>
      )}

      {/* Neutral unavailable state with retry if video fails (never silently reverts to old image) */}
      {hasError && (
        <div className="absolute inset-0 bg-[#101016] flex flex-col items-center justify-center gap-1.5 text-[#9A9AA8] z-10 p-2 text-center">
          <VideoOff className={compact ? 'w-4 h-4' : 'w-6 h-6'} />
          {!compact && (
            <>
              <span className="text-[11px] font-medium text-[#C5C5D2]">Video unavailable</span>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-1 px-2.5 py-1 rounded-lg bg-[#1A1A22] hover:bg-[#24242E] border border-white/10 text-[10px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const ProfileMediaThumbnail = React.memo(ProfileMediaThumbnailInner);
