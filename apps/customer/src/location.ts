import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface DeviceCoords {
  lat: number;
  lng: number;
}

interface BrowserGeolocationPosition {
  coords: {
    latitude: number;
    longitude: number;
  };
}

interface BrowserGeolocationLike {
  getCurrentPosition: (
    success: (position: BrowserGeolocationPosition) => void,
    error?: (err: { message?: string }) => void,
    options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
  ) => void;
}

function getBrowserGeolocation(): BrowserGeolocationLike | null {
  const nav = (globalThis as { navigator?: { geolocation?: BrowserGeolocationLike } }).navigator;
  return nav?.geolocation ?? null;
}

function getCoordsFromBrowser(): Promise<DeviceCoords> {
  return new Promise((resolve, reject) => {
    const geo = getBrowserGeolocation();
    if (!geo) {
      reject(new Error('Location services are unavailable in this browser.'));
      return;
    }

    geo.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (err) => {
        reject(new Error(err?.message || 'Unable to fetch current location.'));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

/**
 * Requests foreground location permission and resolves the device's current coordinates.
 * Uses expo-location on native platforms and falls back to navigator.geolocation on web.
 */
export async function getCurrentDeviceCoords(): Promise<DeviceCoords> {
  if (Platform.OS === 'web') {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        return {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
      }
    } catch {
      // Fall back to standard browser geolocation when expo-location web fails.
    }
    return getCoordsFromBrowser();
  }

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Location permission was denied.');
  }

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });

  return {
    lat: position.coords.latitude,
    lng: position.coords.longitude,
  };
}
