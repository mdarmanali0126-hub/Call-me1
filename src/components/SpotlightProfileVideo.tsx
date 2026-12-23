import React, { useEffect, useRef, useState } from 'react';
import { Play, RefreshCw, VideoOff } from 'lucide-react';

interface SpotlightProfileVideoProps {
  src: string;
  alt: string;
}

/**
 * Video-only MP4 player for the active homepage Featured Hero Spotlight card.
 * Always autoplays muted, inline, and looping with no concurrency cap and no
 * scroll gating. Never renders the old profile picture or poster attribute.
 */
const SpotlightProfileVideoInner: React.FC<SpotlightProfileVideoProps> = ({
  src,
  alt,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setIsLoaded(false);
    setHasError(false);
    setAutoplayBlocked(false);
  }, [src, retryCount]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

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
    if (video.getAttribute('src') !== src) {
      video.setAttribute('src', src);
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
  }, [src, retryCount]);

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

    if (video.getAttribute('src') !== src) {
      video.setAttribute('src', src);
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

  return (
    <div className="absolute inset-0 w-full h-full bg-[#0B0B0F]">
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
          aria-label={alt}
          disablePictureInPicture
          controlsList="nodownload nofullscreen noremoteplayback"
          className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500 ease-out pointer-events-none"
        />
      )}

      {autoplayBlocked && !hasError && (
        <button
          type="button"
          onClick={handleManualPlay}
          aria-label={`Play video preview for ${alt}`}
          title="Play video"
          className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-[#09090B]/80 hover:bg-[#09090B]/95 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer z-20"
        >
          <Play className="w-6 h-6 fill-white text-white ml-0.5" />
        </button>
      )}

      {hasError && (
        <div className="absolute inset-0 bg-[#101016] flex flex-col items-center justify-center gap-2 text-[#9A9AA8] z-10 p-4 text-center">
          <VideoOff className="w-7 h-7" />
          <span className="text-xs font-medium text-[#C5C5D2]">Video unavailable</span>
          <button
            type="button"
            onClick={handleRetry}
            className="mt-1 px-3 py-1.5 rounded-lg bg-[#1A1A22] hover:bg-[#24242E] border border-white/10 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}
    </div>
  );
};

export const SpotlightProfileVideo = React.memo(SpotlightProfileVideoInner);
