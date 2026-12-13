import L from 'leaflet';
import { createElement, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../theme';
import { DEFAULT_MAP_LAT, DEFAULT_MAP_LNG, hasValidMapCoords, OsmMapProps } from './osmMapTypes';

const LEAFLET_CSS_ID = 'pariseva-leaflet-css';
const LEAFLET_CSS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const COORD_EPSILON = 0.00005;

interface MinimalLinkElement {
  id: string;
  rel: string;
  href: string;
}

interface MinimalHead {
  appendChild: (node: MinimalLinkElement) => void;
}

interface MinimalDocument {
  getElementById: (id: string) => unknown;
  querySelector: (selector: string) => unknown;
  createElement: (tag: string) => MinimalLinkElement;
  head?: MinimalHead;
}

function ensureLeafletCss(): void {
  const doc = (globalThis as { document?: MinimalDocument }).document;
  if (!doc?.head) {
    return;
  }
  if (doc.getElementById(LEAFLET_CSS_ID) || doc.querySelector('link[href*="leaflet"]')) {
    return;
  }
  const link = doc.createElement('link');
  link.id = LEAFLET_CSS_ID;
  link.rel = 'stylesheet';
  link.href = LEAFLET_CSS_URL;
  doc.head.appendChild(link);
}

function createPinIcon(color: string, label: string, pulse = false): L.DivIcon {
  const pulseRing = pulse
    ? `<span style="position:absolute;inset:-6px;border-radius:999px;background:${color};opacity:0.25;"></span>`
    : '';
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="background:${color};color:#fff;font-size:11px;font-weight:700;padding:3px 7px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,0.3);border:2px solid #fff;">${label}</div>
      <div style="position:relative;width:12px;height:12px;border-radius:999px;background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,0.35);margin-top:2px;">${pulseRing}</div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createPickerPinIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:none;">
      <div style="width:26px;height:26px;border-radius:999px;background:${COLORS.accent};border:3px solid #fff;box-shadow:0 3px 8px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;">
        <div style="width:8px;height:8px;border-radius:999px;background:#fff;"></div>
      </div>
      <div style="width:3px;height:10px;background:${COLORS.primary};border-radius:2px;margin-top:-1px;"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Web OpenStreetMap component backed by Leaflet with custom divIcon markers.
 */
export function OsmMap({
  mode,
  lat,
  lng,
  partnerLat = null,
  partnerLng = null,
  height = 230,
  onLocationPicked,
  destinationLabel = 'Service Address',
  partnerLabel = 'Partner',
  testID,
}: OsmMapProps) {
  const containerRef = useRef<unknown>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pickerMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const partnerMarkerRef = useRef<L.Marker | null>(null);
  const onLocationPickedRef = useRef(onLocationPicked);
  onLocationPickedRef.current = onLocationPicked;

  const initialLat = hasValidMapCoords(lat, lng) ? lat : DEFAULT_MAP_LAT;
  const initialLng = hasValidMapCoords(lat, lng) ? lng : DEFAULT_MAP_LNG;
  const lastSyncedRef = useRef<{ lat: number; lng: number }>({
    lat: initialLat,
    lng: initialLng,
  });

  useEffect(() => {
    ensureLeafletCss();
    const container = containerRef.current as HTMLElement | null;
    if (!container) {
      return;
    }

    const map = L.map(container, {
      center: [lastSyncedRef.current.lat, lastSyncedRef.current.lng],
      zoom: 16,
      zoomControl: true,
    });
    mapRef.current = map;

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    if (mode === 'picker') {
      const marker = L.marker([lastSyncedRef.current.lat, lastSyncedRef.current.lng], {
        icon: createPickerPinIcon(),
        interactive: false,
      }).addTo(map);
      pickerMarkerRef.current = marker;

      map.on('move', () => {
        marker.setLatLng(map.getCenter());
      });

      map.on('click', (event: L.LeafletMouseEvent) => {
        map.panTo(event.latlng);
      });

      map.on('moveend', () => {
        const center = map.getCenter();
        marker.setLatLng(center);
        const prev = lastSyncedRef.current;
        if (
          Math.abs(center.lat - prev.lat) > COORD_EPSILON ||
          Math.abs(center.lng - prev.lng) > COORD_EPSILON
        ) {
          lastSyncedRef.current = { lat: center.lat, lng: center.lng };
          onLocationPickedRef.current?.(center.lat, center.lng);
        }
      });
    }

    return () => {
      pickerMarkerRef.current = null;
      destMarkerRef.current = null;
      partnerMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    if (mode === 'picker') {
      if (!hasValidMapCoords(lat, lng)) {
        return;
      }
      const prev = lastSyncedRef.current;
      if (Math.abs(lat - prev.lat) > COORD_EPSILON || Math.abs(lng - prev.lng) > COORD_EPSILON) {
        lastSyncedRef.current = { lat, lng };
        map.setView([lat, lng], Math.max(map.getZoom(), 16));
        pickerMarkerRef.current?.setLatLng([lat, lng]);
      }
      return;
    }

    const hasDest = hasValidMapCoords(lat, lng);
    const hasPartner = hasValidMapCoords(partnerLat, partnerLng);

    if (hasDest) {
      const icon = createPinIcon(COLORS.primary, escapeHtml(destinationLabel));
      if (!destMarkerRef.current) {
        destMarkerRef.current = L.marker([lat, lng], { icon, interactive: false }).addTo(map);
      } else {
        destMarkerRef.current.setLatLng([lat, lng]);
        destMarkerRef.current.setIcon(icon);
      }
    } else if (destMarkerRef.current) {
      destMarkerRef.current.remove();
      destMarkerRef.current = null;
    }

    if (hasPartner && partnerLat !== null && partnerLng !== null) {
      const icon = createPinIcon(COLORS.accent, escapeHtml(partnerLabel), true);
      if (!partnerMarkerRef.current) {
        partnerMarkerRef.current = L.marker([partnerLat, partnerLng], {
          icon,
          interactive: false,
        }).addTo(map);
      } else {
        partnerMarkerRef.current.setLatLng([partnerLat, partnerLng]);
        partnerMarkerRef.current.setIcon(icon);
      }
    } else if (partnerMarkerRef.current) {
      partnerMarkerRef.current.remove();
      partnerMarkerRef.current = null;
    }

    if (hasDest && hasPartner && partnerLat !== null && partnerLng !== null) {
      const bounds = L.latLngBounds([
        [lat, lng],
        [partnerLat, partnerLng],
      ]);
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
    } else if (hasPartner && partnerLat !== null && partnerLng !== null) {
      map.setView([partnerLat, partnerLng], 15);
    } else if (hasDest) {
      map.setView([lat, lng], 15);
    }
  }, [destinationLabel, lat, lng, mode, partnerLabel, partnerLat, partnerLng]);

  return (
    <View style={[styles.container, { height }]} testID={testID}>
      {createElement('div', {
        ref: containerRef,
        style: { width: '100%', height: '100%' },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceAlt,
  },
});
