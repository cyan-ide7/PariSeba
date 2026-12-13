import { describe, expect, it } from 'vitest';
import {
  extractLiveMapPins,
  formatPinOnlineStatus,
  getProviderInitials,
  getValidLiveMapPins,
  KOLKATA_CENTER,
} from '../utils/liveMap';

describe('AdminLiveMap helpers', () => {
  it('defaults center to Kolkata coordinates', () => {
    expect(KOLKATA_CENTER).toEqual([22.5726, 88.3639]);
  });

  it('filters out pins with non-finite coordinates', () => {
    const pins = getValidLiveMapPins([
      { providerId: 'p1', fullName: 'Asha Roy', isOnline: true, lat: 22.57, lng: 88.36 },
      { providerId: 'p2', fullName: 'Invalid Pin', lat: Number.NaN, lng: 88.36 },
      { providerId: 'p3', fullName: 'Inf Pin', lat: 22.57, lng: Number.POSITIVE_INFINITY },
    ]);

    expect(pins).toHaveLength(1);
    expect(pins[0]?.providerId).toBe('p1');
  });

  it('formats provider initials and online status cleanly', () => {
    expect(getProviderInitials('Asha Roy')).toBe('AR');
    expect(getProviderInitials('Suman')).toBe('S');
    expect(getProviderInitials('   ')).toBe('P');
    expect(formatPinOnlineStatus(true)).toBe('Online');
    expect(formatPinOnlineStatus(false)).toBe('Offline');
    expect(formatPinOnlineStatus(undefined)).toBe('Offline');
  });

  it('extracts live map pins from array or providers object payloads', () => {
    const fromArray = extractLiveMapPins([
      {
        providerId: 'prov-1',
        fullName: 'Ramesh Das',
        isOnline: true,
        lat: 22.5726,
        lng: 88.3639,
        recordedAt: '2026-12-12T10:00:00.000Z',
        activeBookingId: 'booking-123',
      },
      {
        providerId: 'prov-2',
        fullName: 'No GPS Yet',
        isOnline: true,
        lat: null,
        lng: null,
        recordedAt: null,
        activeBookingId: null,
      },
    ]);

    expect(fromArray).toEqual([
      {
        providerId: 'prov-1',
        fullName: 'Ramesh Das',
        isOnline: true,
        lat: 22.5726,
        lng: 88.3639,
        recordedAt: '2026-12-12T10:00:00.000Z',
        bookingCode: undefined,
        activeBookingId: 'booking-123',
      },
    ]);

    const fromWrapper = extractLiveMapPins({
      providers: [
        {
          id: 'prov-3',
          fullName: 'Sita Sen',
          isOnline: false,
          lat: 22.6,
          lng: 88.4,
          bookingCode: 'PRS-2026-0001',
        },
      ],
    });

    expect(fromWrapper).toEqual([
      {
        providerId: 'prov-3',
        fullName: 'Sita Sen',
        isOnline: false,
        lat: 22.6,
        lng: 88.4,
        recordedAt: undefined,
        bookingCode: 'PRS-2026-0001',
        activeBookingId: undefined,
      },
    ]);
  });
});
