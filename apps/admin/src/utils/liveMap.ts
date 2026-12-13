export interface LiveMapPin {
  providerId: string;
  fullName?: string;
  isOnline?: boolean;
  lat: number;
  lng: number;
  recordedAt?: string;
  bookingCode?: string;
  activeBookingId?: string;
}

export const KOLKATA_CENTER: [number, number] = [22.5726, 88.3639];

export function getValidLiveMapPins(pins: readonly LiveMapPin[]): LiveMapPin[] {
  return pins.filter((pin) => Number.isFinite(pin.lat) && Number.isFinite(pin.lng));
}

export function getProviderInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function formatPinOnlineStatus(isOnline: boolean | undefined): 'Online' | 'Offline' {
  return isOnline ? 'Online' : 'Offline';
}

export function extractLiveMapPins(raw: unknown): LiveMapPin[] {
  if (!raw || typeof raw !== 'object') return [];
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as { providers?: unknown[] }).providers)
      ? (raw as { providers: unknown[] }).providers
      : [];
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .filter(
      (item) =>
        typeof item.lat === 'number' &&
        Number.isFinite(item.lat) &&
        typeof item.lng === 'number' &&
        Number.isFinite(item.lng),
    )
    .map((item) => ({
      providerId: String(item.providerId ?? item.id ?? 'unknown'),
      fullName: typeof item.fullName === 'string' ? item.fullName : undefined,
      isOnline: typeof item.isOnline === 'boolean' ? item.isOnline : undefined,
      lat: item.lat as number,
      lng: item.lng as number,
      recordedAt: typeof item.recordedAt === 'string' ? item.recordedAt : undefined,
      bookingCode: typeof item.bookingCode === 'string' ? item.bookingCode : undefined,
      activeBookingId: typeof item.activeBookingId === 'string' ? item.activeBookingId : undefined,
    }));
}
