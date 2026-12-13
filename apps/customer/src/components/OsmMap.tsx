import type { ComponentType, Ref } from 'react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import WebView, { type WebViewProps } from 'react-native-webview';
import { COLORS } from '../theme';
import { DEFAULT_MAP_LAT, DEFAULT_MAP_LNG, hasValidMapCoords, OsmMapProps } from './osmMapTypes';

interface WebViewHandle {
  injectJavaScript?: (script: string) => void;
}

const WebViewWithRef = WebView as unknown as ComponentType<
  WebViewProps & { ref?: Ref<WebViewHandle> }
>;

interface MapStatePayload {
  mode: 'picker' | 'tracking';
  lat: number;
  lng: number;
  partnerLat: number | null;
  partnerLng: number | null;
  destinationLabel: string;
  partnerLabel: string;
}

function buildLeafletHtml(initial: MapStatePayload): string {
  const initialJson = JSON.stringify(initial);
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #f1f5f9; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var EPS = 0.00005;
      var state = ${initialJson};
      var hasValid = function (la, ln) {
        return typeof la === 'number' && typeof ln === 'number' && isFinite(la) && isFinite(ln) && (la !== 0 || ln !== 0);
      };
      var esc = function (s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      };
      var createPickerIcon = function () {
        return L.divIcon({
          className: '',
          html: '<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:none;">' +
            '<div style="width:26px;height:26px;border-radius:999px;background:#0369a1;border:3px solid #fff;box-shadow:0 3px 8px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;">' +
            '<div style="width:8px;height:8px;border-radius:999px;background:#fff;"></div></div>' +
            '<div style="width:3px;height:10px;background:#0f172a;border-radius:2px;margin-top:-1px;"></div></div>',
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
      };
      var createPinIcon = function (color, label, pulse) {
        var ring = pulse ? '<span style="position:absolute;inset:-6px;border-radius:999px;background:' + color + ';opacity:0.25;"></span>' : '';
        return L.divIcon({
          className: '',
          html: '<div style="position:relative;display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">' +
            '<div style="background:' + color + ';color:#fff;font-size:11px;font-weight:700;padding:3px 7px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,0.3);border:2px solid #fff;">' + esc(label) + '</div>' +
            '<div style="position:relative;width:12px;height:12px;border-radius:999px;background:' + color + ';border:2px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,0.35);margin-top:2px;">' + ring + '</div></div>',
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
      };

      var startLat = hasValid(state.lat, state.lng) ? state.lat : ${DEFAULT_MAP_LAT};
      var startLng = hasValid(state.lat, state.lng) ? state.lng : ${DEFAULT_MAP_LNG};
      var lastSynced = { lat: startLat, lng: startLng };

      var map = L.map('map', { center: [startLat, startLng], zoom: 16, zoomControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(map);

      var pickerMarker = null;
      var destMarker = null;
      var partnerMarker = null;

      if (state.mode === 'picker') {
        pickerMarker = L.marker([startLat, startLng], { icon: createPickerIcon(), interactive: false }).addTo(map);
        map.on('move', function () {
          pickerMarker.setLatLng(map.getCenter());
        });
        map.on('click', function (e) {
          map.panTo(e.latlng);
        });
        map.on('moveend', function () {
          var c = map.getCenter();
          pickerMarker.setLatLng(c);
          if (Math.abs(c.lat - lastSynced.lat) > EPS || Math.abs(c.lng - lastSynced.lng) > EPS) {
            lastSynced = { lat: c.lat, lng: c.lng };
            if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'locationPicked', lat: c.lat, lng: c.lng }));
            }
          }
        });
      }

      var applyState = function (next) {
        if (next.mode === 'picker') {
          if (hasValid(next.lat, next.lng)) {
            if (Math.abs(next.lat - lastSynced.lat) > EPS || Math.abs(next.lng - lastSynced.lng) > EPS) {
              lastSynced = { lat: next.lat, lng: next.lng };
              map.setView([next.lat, next.lng], Math.max(map.getZoom(), 16));
              if (pickerMarker) pickerMarker.setLatLng([next.lat, next.lng]);
            }
          }
          return;
        }

        var hasDest = hasValid(next.lat, next.lng);
        var hasPartner = hasValid(next.partnerLat, next.partnerLng);

        if (hasDest) {
          var dIcon = createPinIcon('#0f172a', next.destinationLabel, false);
          if (!destMarker) {
            destMarker = L.marker([next.lat, next.lng], { icon: dIcon, interactive: false }).addTo(map);
          } else {
            destMarker.setLatLng([next.lat, next.lng]);
            destMarker.setIcon(dIcon);
          }
        } else if (destMarker) {
          destMarker.remove();
          destMarker = null;
        }

        if (hasPartner) {
          var pIcon = createPinIcon('#0369a1', next.partnerLabel, true);
          if (!partnerMarker) {
            partnerMarker = L.marker([next.partnerLat, next.partnerLng], { icon: pIcon, interactive: false }).addTo(map);
          } else {
            partnerMarker.setLatLng([next.partnerLat, next.partnerLng]);
            partnerMarker.setIcon(pIcon);
          }
        } else if (partnerMarker) {
          partnerMarker.remove();
          partnerMarker = null;
        }

        if (hasDest && hasPartner) {
          map.fitBounds(L.latLngBounds([[next.lat, next.lng], [next.partnerLat, next.partnerLng]]), { padding: [48, 48], maxZoom: 16 });
        } else if (hasPartner) {
          map.setView([next.partnerLat, next.partnerLng], 15);
        } else if (hasDest) {
          map.setView([next.lat, next.lng], 15);
        }
      };

      window.__updateParisevaMap = applyState;
      applyState(state);
    })();
  </script>
</body>
</html>`;
}

/**
 * Native (iOS / Android) OpenStreetMap component rendered via WebView + Leaflet.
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
  const webViewRef = useRef<WebViewHandle | null>(null);
  const initialCoordsRef = useRef({
    lat: hasValidMapCoords(lat, lng) ? lat : DEFAULT_MAP_LAT,
    lng: hasValidMapCoords(lat, lng) ? lng : DEFAULT_MAP_LNG,
    partnerLat,
    partnerLng,
    destinationLabel,
    partnerLabel,
  });

  const initialHtml = useMemo(
    () =>
      buildLeafletHtml({
        mode,
        lat: initialCoordsRef.current.lat,
        lng: initialCoordsRef.current.lng,
        partnerLat: initialCoordsRef.current.partnerLat,
        partnerLng: initialCoordsRef.current.partnerLng,
        destinationLabel: initialCoordsRef.current.destinationLabel,
        partnerLabel: initialCoordsRef.current.partnerLabel,
      }),
    [mode],
  );

  const pushStateToWebView = useCallback(() => {
    const payload: MapStatePayload = {
      mode,
      lat,
      lng,
      partnerLat,
      partnerLng,
      destinationLabel,
      partnerLabel,
    };
    const script = `window.__updateParisevaMap && window.__updateParisevaMap(${JSON.stringify(payload)}); true;`;
    webViewRef.current?.injectJavaScript?.(script);
  }, [destinationLabel, lat, lng, mode, partnerLabel, partnerLat, partnerLng]);

  useEffect(() => {
    pushStateToWebView();
  }, [pushStateToWebView]);

  return (
    <View style={[styles.container, { height }]} testID={testID}>
      <WebViewWithRef
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: initialHtml }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        onLoadEnd={pushStateToWebView}
        onMessage={(event) => {
          if (!onLocationPicked) {
            return;
          }
          const rawEvent = event as unknown as {
            nativeEvent?: { data?: unknown };
            data?: unknown;
          };
          const rawData = rawEvent.nativeEvent?.data ?? rawEvent.data;
          if (typeof rawData !== 'string') {
            return;
          }
          try {
            const parsed = JSON.parse(rawData) as {
              type?: unknown;
              lat?: unknown;
              lng?: unknown;
            };
            if (
              parsed.type === 'locationPicked' &&
              typeof parsed.lat === 'number' &&
              typeof parsed.lng === 'number' &&
              Number.isFinite(parsed.lat) &&
              Number.isFinite(parsed.lng)
            ) {
              onLocationPicked(parsed.lat, parsed.lng);
            }
          } catch {
            // Ignore malformed postMessage payloads.
          }
        }}
      />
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
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
