import React, { useEffect, useState } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { fetchPublicAdvertising, trackTelemetry } from '../lib/api';
import { AdSlot } from '../types';
import { isAdPlacementEnabled } from './AdsterraBanner';

/**
 * DesktopAdRail renders a clean, sticky right-side Sponsor Rail ONLY on wide
 * desktop viewports (>= 1440px). Because it gates rendering behind matchMedia,
 * hidden units are never mounted or loaded on mobile, tablet, or compact laptops.
 * Uses existing curated AdvertisingSettings.slots so no Adsterra keys are duplicated or modified.
 */
const DesktopAdRailInner: React.FC = () => {
  const [isWideDesktop, setIsWideDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(min-width: 1440px)').matches;
  });
  const [isEnabled, setIsEnabled] = useState(true);
  const [slots, setSlots] = useState<AdSlot[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 1440px)');
    const handleChange = (e: MediaQueryListEvent) => setIsWideDesktop(e.matches);
    setIsWideDesktop(mql.matches);
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (!isWideDesktop) return;
    let isMounted = true;
    fetchPublicAdvertising()
      .then((settings) => {
        if (!isMounted) return;
        const enabled = isAdPlacementEnabled(settings, 'desktopRail', false);
        setIsEnabled(enabled);
        if (enabled && Array.isArray(settings?.slots)) {
          setSlots(settings.slots.filter((s) => s.enabled).slice(0, 2));
        }
      })
      .catch(() => {
        // Ignore network errors
      });
    return () => {
      isMounted = false;
    };
  }, [isWideDesktop]);

  if (!isWideDesktop || !isEnabled || slots.length === 0) {
    return null;
  }

  return (
    <aside
      role="complementary"
      aria-label="Sponsored Partner Rail"
      className="hidden min-[1440px]:block w-[200px] shrink-0 pr-4 py-8"
    >
      <div className="sticky top-20 space-y-4 min-h-[600px] flex flex-col justify-between rounded-2xl bg-[#090B11] border border-[#232329] p-3.5">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#232329] pb-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#9A9AA8]">
              Advertisement
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
          </div>

          {slots.map((slot) => (
            <div
              key={slot.id}
              className="rounded-xl bg-[#0F1118] border border-white/5 p-3 space-y-2"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                {slot.sponsorName}
              </p>
              <h4 className="text-xs font-bold text-white leading-snug">
                {slot.title}
              </h4>
              <p className="text-[11px] text-[#9A9AA8] leading-relaxed line-clamp-4">
                {slot.description}
              </p>
              <a
                href={slot.linkUrl}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={() =>
                  trackTelemetry({
                    type: 'ad_click',
                    metadata: { slot: `desktop_rail_${slot.slotName}`, sponsor: slot.sponsorName },
                    timestamp: new Date().toISOString(),
                  })
                }
                className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-[#181A24] hover:bg-[#222534] border border-amber-300/25 text-amber-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <span className="truncate">{slot.ctaText || 'Learn More'}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>
          ))}
        </div>

        <p className="text-[10px] text-[#6E6E7C] text-center pt-2 border-t border-[#232329]">
          Sponsored Partner Showcase
        </p>
      </div>
    </aside>
  );
};

export const DesktopAdRail = React.memo(DesktopAdRailInner);
