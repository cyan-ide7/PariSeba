export type OsmMapMode = 'picker' | 'tracking';

export interface OsmMapProps {
  mode: OsmMapMode;
  lat: number;
  lng: number;
  partnerLat?: number | null;
  partnerLng?: number | null;
  height?: number;
  onLocationPicked?: (lat: number, lng: number) => void;
  destinationLabel?: string;
  partnerLabel?: string;
  testID?: string;
}

export const DEFAULT_MAP_LAT = 22.5726;
export const DEFAULT_MAP_LNG = 88.3639;

/**
 * Checks whether a coordinate pair represents a finite, non-zero map coordinate.
 */
export function hasValidMapCoords(
  lat: number | null | undefined,
  lng: number | null | undefined,
): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0)
  );
}
