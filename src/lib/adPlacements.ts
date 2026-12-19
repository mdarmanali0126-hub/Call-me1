import { AdPlacementKey, AdvertisingSettings } from '../types';

export function isAdPlacementEnabled(
  settings: AdvertisingSettings | null | undefined,
  placementKey?: AdPlacementKey,
  requireMasterBanner = true
): boolean {
  if (!settings?.ads) return true;
  if (requireMasterBanner && !settings.ads.banner) return false;
  if (placementKey && settings.ads.placements && settings.ads.placements[placementKey] === false) {
    return false;
  }
  return true;
}
