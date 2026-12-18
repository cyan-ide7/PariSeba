import type {
  AvailableProviderServiceOffering,
  PlatformSettings,
  ProviderTier,
} from '@pariseva/shared';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  cancellationFreeWindowMinutes: 120,
  defaultCommissionBps: 1500,
  silverMinJobs: 10,
  silverMinRating: 4.2,
  goldMinJobs: 50,
  goldMinRating: 4.6,
};

export const SETTINGS_KEYS = {
  cancellationFreeWindowMinutes: 'cancellation_free_window_minutes',
  defaultCommissionBps: 'default_commission_bps',
  silverMinJobs: 'silver_min_jobs',
  silverMinRating: 'silver_min_rating',
  goldMinJobs: 'gold_min_jobs',
  goldMinRating: 'gold_min_rating',
} as const;

export const ALLOWED_JOB_TRANSITIONS: Record<string, string> = {
  assigned: 'on_the_way',
  on_the_way: 'arrived',
  arrived: 'in_progress',
  in_progress: 'completed',
};

/**
 * Computes provider tier based on completed jobs, average rating, and platform thresholds.
 */
export function computeProviderTier(
  avgRating: number,
  completedJobs: number,
  settings: PlatformSettings,
): ProviderTier {
  if (completedJobs >= settings.goldMinJobs && avgRating >= settings.goldMinRating) {
    return 'gold';
  }
  if (completedJobs >= settings.silverMinJobs && avgRating >= settings.silverMinRating) {
    return 'silver';
  }
  return 'bronze';
}

/**
 * Parses `system_settings` key-value rows into a typed PlatformSettings object with defaults.
 */
export function parsePlatformSettings(
  rows: Array<{ key: string; value: string }>,
): PlatformSettings {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (key: string, fallback: number): number => {
    const raw = map.get(key);
    if (raw === undefined) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  return {
    cancellationFreeWindowMinutes: Math.max(
      0,
      Math.round(
        num(
          SETTINGS_KEYS.cancellationFreeWindowMinutes,
          DEFAULT_PLATFORM_SETTINGS.cancellationFreeWindowMinutes,
        ),
      ),
    ),
    defaultCommissionBps: Math.max(
      0,
      Math.min(
        5000,
        Math.round(
          num(SETTINGS_KEYS.defaultCommissionBps, DEFAULT_PLATFORM_SETTINGS.defaultCommissionBps),
        ),
      ),
    ),
    silverMinJobs: Math.max(
      0,
      Math.round(num(SETTINGS_KEYS.silverMinJobs, DEFAULT_PLATFORM_SETTINGS.silverMinJobs)),
    ),
    silverMinRating: Math.max(
      1,
      Math.min(5, num(SETTINGS_KEYS.silverMinRating, DEFAULT_PLATFORM_SETTINGS.silverMinRating)),
    ),
    goldMinJobs: Math.max(
      0,
      Math.round(num(SETTINGS_KEYS.goldMinJobs, DEFAULT_PLATFORM_SETTINGS.goldMinJobs)),
    ),
    goldMinRating: Math.max(
      1,
      Math.min(5, num(SETTINGS_KEYS.goldMinRating, DEFAULT_PLATFORM_SETTINGS.goldMinRating)),
    ),
  };
}

/**
 * Formats an address snapshot JSON object into a single readable string.
 */
export function formatAddressSnapshot(snapshot: Record<string, unknown>): string {
  const parts = [snapshot.houseNo, snapshot.street, snapshot.landmark, snapshot.pincode].filter(
    (part): part is string => typeof part === 'string' && part.trim().length > 0,
  );
  return parts.join(', ');
}

/**
 * Builds CGST/SGST breakup from booking total and GST paise.
 */
export function buildGstBreakup(totalPaise: number, gstPaise: number) {
  const taxableValuePaise = Math.max(0, totalPaise - gstPaise);
  const cgstPaise = Math.floor(gstPaise / 2);
  const sgstPaise = gstPaise - cgstPaise;
  return {
    taxableValuePaise,
    cgstPaise,
    sgstPaise,
    totalGstPaise: gstPaise,
  };
}

/**
 * Escapes a single CSV cell according to RFC 4180.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes headers and rows into a UTF-8 CSV string.
 */
export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `${lines.join('\n')}\n`;
}

/**
 * Checks whether two HH:MM time windows overlap.
 */
export function doTimeSlotsOverlap(
  aStartMinutes: number,
  aEndMinutes: number,
  bStartMinutes: number,
  bEndMinutes: number,
): boolean {
  return aStartMinutes < bEndMinutes && bStartMinutes < aEndMinutes;
}

/**
 * Computes great-circle distance in kilometers between two coordinates, rounded to 1 decimal place.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 10) / 10;
}

/**
 * Extracts numeric lat/lng coordinates from an address snapshot JSON object if present.
 */
export function extractSnapshotCoords(snapshot: unknown): { lat: number; lng: number } | null {
  if (typeof snapshot !== 'object' || snapshot === null) {
    return null;
  }
  const rec = snapshot as Record<string, unknown>;
  if (
    typeof rec.lat === 'number' &&
    Number.isFinite(rec.lat) &&
    typeof rec.lng === 'number' &&
    Number.isFinite(rec.lng)
  ) {
    return { lat: rec.lat, lng: rec.lng };
  }
  return null;
}

/**
 * Formats a concise human-readable locality label from an address snapshot (street, landmark, pincode).
 */
export function buildLocalityLabel(
  snapshot: Record<string, unknown>,
  fallbackAreaName?: string,
): string {
  const parts = [snapshot.street, snapshot.landmark, snapshot.pincode].filter(
    (part): part is string => typeof part === 'string' && part.trim().length > 0,
  );
  if (parts.length > 0) {
    return parts.join(', ');
  }
  return fallbackAreaName ?? '';
}

/**
 * Computes provider reliability percentage (50..100) from completed jobs, penalties, and declines.
 */
export function computeReliabilityPercent(input: {
  completedJobs: number;
  penaltyCount?: number;
  declinedCount?: number;
  releasedCount?: number;
}): number {
  const completed = Math.max(0, input.completedJobs);
  const penalties = Math.max(0, input.penaltyCount ?? 0);
  const declines = Math.max(0, input.declinedCount ?? 0);
  const released = Math.max(0, input.releasedCount ?? 0);
  const negativeWeight = penalties * 2 + declines + released;
  if (negativeWeight === 0) {
    return 100;
  }
  const total = completed + negativeWeight;
  const raw = Math.round((completed / total) * 100);
  return Math.max(50, Math.min(100, raw));
}

export interface ProviderOfferingCandidate {
  serviceId: string;
  customPricePaise: number;
  customDurationMinutes: number | null;
  customNotes: string | null;
  isActive: boolean;
}

export interface ComputedProviderOfferingsSummary {
  excluded: boolean;
  estimatedSubtotalPaise?: number | null;
  customDurationMinutes?: number | null;
  customHighlights?: string[];
  serviceOfferings?: AvailableProviderServiceOffering[];
}

/**
 * Evaluates a provider's offerings against requested serviceIds for catalog listing.
 * Excludes the provider if any requested service has an explicitly disabled (isActive=false) offering,
 * and falls back to area ServicePrice / default service duration when no offering exists yet.
 */
export function computeProviderOfferingsSummary(params: {
  requestedServiceIds: string[];
  providerOfferings: ProviderOfferingCandidate[];
  fallbackAreaPrices: Map<string, number>;
  defaultDurations: Map<string, number>;
}): ComputedProviderOfferingsSummary {
  const { requestedServiceIds, providerOfferings, fallbackAreaPrices, defaultDurations } = params;
  if (requestedServiceIds.length === 0) {
    return { excluded: false };
  }

  const byService = new Map(providerOfferings.map((o) => [o.serviceId, o]));
  const serviceOfferings: AvailableProviderServiceOffering[] = [];
  let subtotal = 0;
  let allPriced = true;
  let hasCustomDuration = false;
  let totalDuration = 0;
  const customHighlights: string[] = [];

  for (const serviceId of requestedServiceIds) {
    const offering = byService.get(serviceId);
    if (offering && !offering.isActive) {
      return { excluded: true };
    }

    if (offering && offering.isActive) {
      serviceOfferings.push({
        serviceId: offering.serviceId,
        customPricePaise: offering.customPricePaise,
        customDurationMinutes: offering.customDurationMinutes,
        customNotes: offering.customNotes,
      });
      subtotal += offering.customPricePaise;
      if (offering.customDurationMinutes !== null) {
        hasCustomDuration = true;
        totalDuration += offering.customDurationMinutes;
      } else {
        totalDuration += defaultDurations.get(serviceId) ?? 0;
      }
      const trimmedNote = offering.customNotes?.trim();
      if (trimmedNote) {
        customHighlights.push(trimmedNote);
      }
    } else {
      const areaPrice = fallbackAreaPrices.get(serviceId);
      if (areaPrice === undefined) {
        allPriced = false;
      } else {
        subtotal += areaPrice;
      }
      totalDuration += defaultDurations.get(serviceId) ?? 0;
    }
  }

  return {
    excluded: false,
    estimatedSubtotalPaise: allPriced ? subtotal : null,
    customDurationMinutes: hasCustomDuration && totalDuration > 0 ? totalDuration : null,
    customHighlights,
    serviceOfferings,
  };
}
