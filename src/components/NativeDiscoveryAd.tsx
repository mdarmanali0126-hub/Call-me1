import React, { useEffect, useState } from 'react';
import { ExternalLink, Megaphone } from 'lucide-react';
import { fetchPublicAdvertising, trackTelemetry } from '../lib/api';
import { AdSlot } from '../types';
import { AdsterraBanner, isAdPlacementEnabled } from './AdsterraBanner';

interface NativeDiscoveryAdProps {
  className?: string;
}

/**
 * NativeDiscoveryAd renders an unmistakable, clearly labeled inline advertisement
 * between organic profile groups in the Discovery grid.
 * Visually distinct from ProfileCard so visitors never confuse ads with candidates.
 */
const NativeDiscoveryAdInner: React.FC<NativeDiscoveryAdProps> = ({ className = '' }) => {
  const [isEnabled, setIsEnabled] = useState(true);
  const [partnerSlot, setPartnerSlot] = useState<AdSlot | null>(null);

  useEffect(() => {
    let isMounted = true;
    fetchPublicAdvertising()
      .then((settings) => {
        if (!isMounted) return;
        const enabled = isAdPlacementEnabled(settings, 'discoveryNative', true);
        setIsEnabled(enabled);
        if (enabled && Array.isArray(settings?.slots)) {
          const inlineSlot =
            settings.slots.find((s) => s.slotName === 'profile_inline' && s.enabled) ||
            settings.slots.find((s) => s.enabled) ||
            null;
          setPartnerSlot(inlineSlot);
        }
      })
      .catch(() => {
        // Keep safe default state
      });
    return () => {
      isMounted = false;
    };
  }, []);

  if (!isEnabled) {
    return null;
  }

  return (
    <aside
      role="region"
      aria-label="Sponsored Advertisement"
      className={`col-span-full my-2 sm:my-3 rounded-2xl bg-[#0B0C12] border border-amber-300/20 p-4 sm:p-5 overflow-hidden ${className}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-widest">
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Megaphone className="w-3 h-3 shrink-0" />
              <span>Advertisement</span>
            </span>
            <span aria-hidden="true" className="text-[#454554]">·</span>
            <span className="text-[#9A9AA8]">
              {partnerSlot?.sponsorName || 'Featured Platform Sponsor'}
            </span>
          </div>

          <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
            {partnerSlot?.title || 'Curated Lifestyle & Introduction Partners'}
          </h3>

          <p className="text-xs text-[#9A9AA8] leading-relaxed max-w-2xl">
            {partnerSlot?.description ||
              'Explore vetted partner services supporting verified candidate discovery on Call Me.'}
          </p>

          {partnerSlot?.linkUrl && (
            <div className="pt-1">
              <a
                href={partnerSlot.linkUrl}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={() =>
                  trackTelemetry({
                    type: 'ad_click',
                    metadata: { slot: 'discovery_native', sponsor: partnerSlot.sponsorName },
                    timestamp: new Date().toISOString(),
                  })
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 transition-colors"
              >
                <span>{partnerSlot.ctaText || 'Learn More'}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>
          )}
        </div>

        <div className="shrink-0 flex justify-center lg:justify-end">
          <AdsterraBanner
            slotName="profile_inline"
            placementKey="discoveryNative"
            lazy
            compact
            className="!my-0 !px-0"
          />
        </div>
      </div>
    </aside>
  );
};

export const NativeDiscoveryAd = React.memo(NativeDiscoveryAdInner);
