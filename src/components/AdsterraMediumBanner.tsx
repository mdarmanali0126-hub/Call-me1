import React, { useEffect, useState } from 'react';
import { fetchPublicAdvertising } from '../lib/api';
import { isAdPlacementEnabled } from '../lib/adPlacements';
import { AdPlacementKey } from '../types';

interface AdsterraMediumBannerProps {
  className?: string;
  slotName?: string;
  placementKey?: AdPlacementKey;
}

/**
 * AdsterraMediumBanner renders the 300x250 Adsterra display unit (/adsterra-300x250.html)
 * inside a centered, mobile-safe, zero-CLS container:
 * 1. Preserves exact 300x250 ad dimensions inside an isolated iframe so atOptions
 *    never collides with other Adsterra units and invoke.js executes only once per mount.
 * 2. Wrapped in React.memo so parent state updates (carousel rotation, search, filters)
 *    never re-render or reload the ad unit.
 * 3. Reserves 250px ad height on first paint to minimize layout shift.
 * 4. Respects existing Admin banner and placement visibility settings.
 * 5. Collapses cleanly on script/iframe failure with zero broken placeholder.
 */
const AdsterraMediumBannerInner = ({
  className = '',
  slotName = 'hero_below_300x250',
  placementKey = 'heroBanner',
}: AdsterraMediumBannerProps) => {
  const [isEnabled, setIsEnabled] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);

  useEffect(() => {
    let isMounted = true;
    fetchPublicAdvertising()
      .then((settings) => {
        if (isMounted) {
          setIsEnabled(isAdPlacementEnabled(settings, placementKey, true));
        }
      })
      .catch(() => {
        // Keep safe default enabled state if settings fetch fails
      });
    return () => {
      isMounted = false;
    };
  }, [placementKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data && event.data.type === 'adsterra-300x250-error') {
        setHasLoadError(true);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  if (!isEnabled || hasLoadError) {
    return null;
  }

  return (
    <div className={`bg-[#060608] border-b border-[#232329]/70 overflow-hidden ${className}`}>
      <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">
        <aside
          role="region"
          aria-label="Advertisement"
          id={`banner-container-${slotName}`}
          className="w-full max-w-full flex flex-col items-center justify-center py-5 sm:py-6 select-none relative z-10 isolate overflow-hidden"
        >
          <div className="w-full max-w-[332px] flex flex-col items-center bg-[#090B12]/95 border border-[#232329] rounded-2xl p-2 sm:p-4 shadow-lg shadow-black/50">
            <span className="text-[10px] uppercase tracking-widest text-[#9A9AA8] font-semibold mb-2 text-center select-none">
              Advertisement
            </span>

            {/* Reserved 300x250 frame prevents CLS and blocks mobile horizontal overflow */}
            <div className="w-[300px] max-w-full h-[250px] min-h-[250px] flex items-center justify-center bg-[#050508] rounded-lg border border-white/5 overflow-hidden">
              <iframe
                title={`Advertisement (300x250) - ${slotName}`}
                width={300}
                height={250}
                loading="eager"
                onError={() => setHasLoadError(true)}
                style={{
                  width: '300px',
                  height: '250px',
                  maxWidth: '100%',
                  border: 'none',
                  display: 'block',
                  overflow: 'hidden',
                  backgroundColor: '#09090b',
                }}
                scrolling="no"
                src="/adsterra-300x250.html"
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export const AdsterraMediumBanner = React.memo(AdsterraMediumBannerInner);
