import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef } from 'react';
import { formatDateTime } from '../utils/format';
import {
  formatPinOnlineStatus,
  getProviderInitials,
  getValidLiveMapPins,
  KOLKATA_CENTER,
  LiveMapPin,
} from '../utils/liveMap';

export type { LiveMapPin };
export { KOLKATA_CENTER };

export interface AdminLiveMapProps {
  pins: readonly LiveMapPin[];
}

const DEFAULT_ZOOM = 12;
const SINGLE_PIN_ZOOM = 15;
const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function createProviderDivIcon(pin: LiveMapPin): L.DivIcon {
  const displayName = pin.fullName ?? pin.providerId;
  const statusClass = pin.isOnline ? 'online' : 'offline';

  const pinEl = document.createElement('div');
  pinEl.className = `live-map-pin live-map-pin--${statusClass}`;
  pinEl.title = `${displayName} (${formatPinOnlineStatus(pin.isOnline)})`;

  const labelEl = document.createElement('span');
  labelEl.className = 'live-map-pin-label';
  labelEl.textContent = getProviderInitials(displayName);
  pinEl.appendChild(labelEl);

  return L.divIcon({
    className: 'live-map-pin-wrapper',
    html: pinEl,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

function buildPopupContent(pin: LiveMapPin): HTMLElement {
  const container = document.createElement('div');
  container.className = 'live-map-popup';

  const header = document.createElement('div');
  header.className = 'live-map-popup-header';

  const nameEl = document.createElement('strong');
  nameEl.textContent = pin.fullName ?? pin.providerId;
  header.appendChild(nameEl);

  const statusEl = document.createElement('span');
  const online = Boolean(pin.isOnline);
  statusEl.className = `live-map-popup-status ${online ? 'online' : 'offline'}`;
  statusEl.textContent = formatPinOnlineStatus(online);
  header.appendChild(statusEl);

  container.appendChild(header);

  if (pin.bookingCode) {
    const bookingEl = document.createElement('div');
    bookingEl.className = 'live-map-popup-meta';
    bookingEl.textContent = `Booking: ${pin.bookingCode}`;
    container.appendChild(bookingEl);
  }

  const lastSeenEl = document.createElement('div');
  lastSeenEl.className = 'live-map-popup-meta';
  lastSeenEl.textContent = `Last seen: ${formatDateTime(pin.recordedAt)}`;
  container.appendChild(lastSeenEl);

  return container;
}

export function AdminLiveMap({ pins }: AdminLiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const validPins = useMemo(() => getValidLiveMapPins(pins), [pins]);
  const onlineCount = useMemo(() => validPins.filter((p) => p.isOnline).length, [validPins]);
  const offlineCount = validPins.length - onlineCount;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      center: KOLKATA_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = markersLayer;

    return () => {
      markersLayer.clearLayers();
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    if (validPins.length === 0) {
      map.setView(KOLKATA_CENTER, DEFAULT_ZOOM);
      return;
    }

    const latLngs: L.LatLngTuple[] = [];
    for (const pin of validPins) {
      const position: L.LatLngTuple = [pin.lat, pin.lng];
      latLngs.push(position);

      const marker = L.marker(position, {
        icon: createProviderDivIcon(pin),
        title: pin.fullName ?? pin.providerId,
      });
      marker.bindPopup(buildPopupContent(pin));
      marker.addTo(markersLayer);
    }

    if (latLngs.length === 1) {
      map.setView(latLngs[0]!, SINGLE_PIN_ZOOM);
    } else {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [40, 40], maxZoom: 15 });
    }
  }, [validPins]);

  return (
    <div className="live-map-shell">
      <div className="live-map-legend" aria-label="Map legend">
        <span className="live-map-legend-item">
          <span className="live-map-dot online" aria-hidden="true" />
          Online ({onlineCount})
        </span>
        <span className="live-map-legend-item">
          <span className="live-map-dot offline" aria-hidden="true" />
          Offline ({offlineCount})
        </span>
        {validPins.length === 0 && (
          <span className="muted">No active GPS pings yet — centered on Kolkata.</span>
        )}
      </div>
      <div
        ref={containerRef}
        className="live-map-container"
        role="region"
        aria-label="Live provider map"
      />
    </div>
  );
}
