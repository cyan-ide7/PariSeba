import * as Location from 'expo-location';

export interface Coordinates {
  lat: number;
  lng: number;
}

const DEFAULT_COORDINATES: Coordinates = {
  lat: 22.5726,
  lng: 88.3639,
};

interface BrowserGeolocationPosition {
  coords: {
    latitude: number;
    longitude: number;
  };
}

interface BrowserGeolocationLike {
  getCurrentPosition: (
    success: (pos: BrowserGeolocationPosition) => void,
    error?: () => void,
    options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
  ) => void;
}

function isFiniteCoordinatePair(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function resolveFallbackCoordinates(fallbackLat?: number, fallbackLng?: number): Coordinates {
  if (isFiniteCoordinatePair(fallbackLat, fallbackLng)) {
    return { lat: fallbackLat as number, lng: fallbackLng as number };
  }
  return DEFAULT_COORDINATES;
}

async function getBrowserCoordinates(): Promise<Coordinates | null> {
  const nav = (globalThis as { navigator?: { geolocation?: BrowserGeolocationLike } }).navigator;
  const geolocation = nav?.geolocation;
  if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') {
    return null;
  }

  return new Promise<Coordinates | null>((resolve) => {
    try {
      geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          if (isFiniteCoordinatePair(latitude, longitude)) {
            resolve({ lat: latitude, lng: longitude });
            return;
          }
          resolve(null);
        },
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 5000, maximumAge: 30000 },
      );
    } catch {
      resolve(null);
    }
  });
}

/**
 * Resolves the device's current GPS coordinates using `expo-location`,
 * falling back to browser `navigator.geolocation`, and finally to provided fallback coordinates.
 */
export async function getDeviceCoordinates(
  fallbackLat?: number,
  fallbackLng?: number,
): Promise<Coordinates> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status === 'granted') {
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = position.coords;
      if (isFiniteCoordinatePair(latitude, longitude)) {
        return { lat: latitude, lng: longitude };
      }
    }
  } catch {
    // Fall through to browser geolocation / snapshot fallback
  }

  const browserCoords = await getBrowserCoordinates();
  if (browserCoords) {
    return browserCoords;
  }

  return resolveFallbackCoordinates(fallbackLat, fallbackLng);
}
