import React, { useEffect, useRef, useState } from 'react';
import { fetchPublicAdvertising } from '../lib/api';
import { isAdPlacementEnabled } from '../lib/adPlacements';
import { AdPlacementKey } from '../types';

interface AdsterraBannerProps {
  className?: string;
  slotName?: string;
  placementKey?: AdPlacementKey;
  lazy?: boolean;
  compact?: boolean;
}

export { isAdPlacementEnabled };

/**
 * AdsterraBanner renders the existing 320x50 Adsterra unit (/adsterra.html) inside a
 * responsive, zero-CLS container with viewability and performance optimizations:
 * 1. Respects master `ads.banner` and granular `ads.placements[placementKey]` Admin toggles.
 * 2. Reserves exact 320x50 frame dimensions so layout never shifts on load.
 * 3. Lazy-loads below-the-fold placements via IntersectionObserver (rootMargin 220px)
 *    while loading above/near-fold placements (`lazy={false}`) immediately.
 * 4. Skips loading if the container is hidden in CSS/DOM (width/height = 0).
 * 5. Never refreshes artificially or duplicates scripts across React re-renders.
 * 6. Collapses gracefully on iframe load failure.
 */
const AdsterraBannerInner: React.FC<AdsterraBannerProps> = ({
  className = '',
  slotName,
  placementKey,
  lazy = true,
  compact = false,
}) => {
  const [isEnabled, setIsEnabled] = useState(true);
  const [shouldRenderIframe, setShouldRenderIframe] = useState(!lazy);
  const [hasLoadError, setHasLoadError] = useState(false);
  const containerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let isMounted = true;
    fetchPublicAdvertising()
      .then((settings) => {
        if (isMounted) {
          setIsEnabled(isAdPlacementEnabled(settings, placementKey, true));
        }
      })
      .catch(() => {
        // Fallback: preserve default enabled state if settings fetch fails
      });
    return () => {
      isMounted = false;
    };
  }, [placementKey]);

  useEffect(() => {
    if (!isEnabled || hasLoadError || shouldRenderIframe) return;
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;

    const isContainerVisible = () => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && (el.offsetParent !== null || rect.height > 0);
    };

    if (!('IntersectionObserver' in window)) {
      if (isContainerVisible()) {
        setShouldRenderIframe(true);
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && entry.isIntersecting && isContainerVisible()) {
          setShouldRenderIframe(true);
          observer.disconnect();
        }
      },
      { rootMargin: '220px 0px', threshold: 0.01 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [isEnabled, hasLoadError, shouldRenderIframe]);

  if (!isEnabled || hasLoadError) {
    return null;
  }

  const verticalSpacing = compact ? 'my-3 sm:my-4' : 'my-5 sm:my-7';

  return (
    <aside
      ref={containerRef}
      role="region"
      aria-label="Advertisement"
      className={`w-full max-w-full flex flex-col items-center justify-center ${verticalSpacing} px-1.5 sm:px-3 select-none relative z-10 isolate overflow-hidden ${className}`}
      id={`banner-container-${slotName || 'default'}`}
    >
      <div className="w-full max-w-[344px] flex flex-col items-center bg-[#090B12]/95 border border-[#232329] rounded-2xl p-2 sm:p-3 shadow-lg shadow-black/50">
        <span className="text-[10px] uppercase tracking-widest text-[#9A9AA8] font-semibold mb-1.5 sm:mb-2 text-center select-none">
          Advertisement
        </span>

        {/* Dedicated responsive container with reserved 320x50 dimensions to prevent CLS and overflow */}
        <div className="w-[320px] max-w-full h-[50px] min-h-[50px] flex items-center justify-center bg-[#050508] rounded-lg border border-white/5 overflow-hidden">
          {shouldRenderIframe ? (
            <iframe
              title={`Advertisement (320x50) - ${slotName || 'default'}`}
              width={320}
              height={50}
              loading={lazy ? 'lazy' : 'eager'}
              onError={() => setHasLoadError(true)}
              style={{
                width: '320px',
                height: '50px',
                maxWidth: '100%',
                border: 'none',
                display: 'block',
                overflow: 'hidden',
                backgroundColor: '#09090b',
              }}
              scrolling="no"
              src="/adsterra.html"
            />
          ) : (
            <div
              className="w-full h-full bg-[#09090b]"
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </aside>
  );
};

export const AdsterraBanner = React.memo(AdsterraBannerInner);
