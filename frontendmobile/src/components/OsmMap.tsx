import { createElement, useEffect, useMemo, useRef } from 'react';
import type { ComponentType, Ref } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';
import type { WebViewMessageEvent, WebViewProps } from 'react-native-webview';

type WebViewHandle = { injectJavaScript: (script: string) => void };
const WebView = RNWebView as unknown as ComponentType<
  WebViewProps & { ref?: Ref<WebViewHandle> }
>;

export type MapMarker = {
  id: number;
  label: string;
  latitude: number;
  longitude: number;
};

export type MapVehicle = {
  id: number;
  code: string;
  lineCode: string;
  color: string;
  latitude: number;
  longitude: number;
};

type Props = {
  markers: MapMarker[];
  vehicles?: MapVehicle[];
  path?: { latitude: number; longitude: number }[];
  pathColor?: string;
  markerColor: string;
  selectedColor: string;
  textColor: string;
  selectedId?: number | null;
  height?: number;
  onSelect?: (id: number) => void;
  onSelectVehicle?: (id: number) => void;
};

const safeJson = (value: unknown) =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

function buildHtml(data: {
  markers: MapMarker[];
  vehicles: MapVehicle[];
  path: { latitude: number; longitude: number }[];
  pathColor: string;
  markerColor: string;
  selectedColor: string;
  textColor: string;
  selectedId: number | null;
}) {
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html, body, #map { margin: 0; padding: 0; height: 100%; width: 100%; }
  .pin { display: flex; align-items: center; justify-content: center; box-sizing: border-box;
    min-width: 26px; height: 26px; padding: 0 6px; border-radius: 13px; border: 3px solid #fff;
    font: 700 11px sans-serif; box-shadow: 0 1px 4px rgba(0,0,0,.5); }
  .bus-marker svg { display: block; filter: drop-shadow(0 2px 3px rgba(0,0,0,.55)); }
  #err { display:none; position:absolute; inset:0; z-index:1000; align-items:center; justify-content:center;
    text-align:center; font: 14px sans-serif; background:#fff; color:#333; padding:16px; }
</style>
</head><body>
<div id="map"></div>
<div id="err">No se pudo cargar el mapa. Revisa tu conexión a internet.</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function () {
  var D = ${safeJson(data)};
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage(s, '*');
  }
  if (typeof L === 'undefined') { document.getElementById('err').style.display = 'flex'; return; }

  var map = L.map('map', { zoomControl: true, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  if (D.path.length > 1) {
    var straight = D.path.map(function (p) { return [p.latitude, p.longitude]; });
    var line = L.polyline(straight, { color: D.pathColor, weight: 5, opacity: 0.9 }).addTo(map);
    try {
      var coords = D.path.map(function (p) { return p.longitude + ',' + p.latitude; }).join(';');
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
      fetch('https://router.project-osrm.org/route/v1/driving/' + coords +
        '?overview=full&geometries=geojson', ctrl ? { signal: ctrl.signal } : {})
        .then(function (r) { return r.json(); })
        .then(function (j) {
          clearTimeout(timer);
          if (j && j.routes && j.routes[0] && j.routes[0].geometry) {
            var pts = j.routes[0].geometry.coordinates.map(function (c) { return [c[1], c[0]]; });
            if (pts.length > 1) line.setLatLngs(pts);
          }
        })
        .catch(function () {});
    } catch (e) {}
  }

  var markers = {};
  function iconFor(m, selected) {
    var bg = selected ? D.selectedColor : D.markerColor;
    return L.divIcon({
      className: '',
      iconSize: null,
      html: '<div class="pin" style="background:' + bg + ';color:#ffffff;' +
        (selected ? 'transform:scale(1.25);' : '') + '">' + m.label + '</div>'
    });
  }

  var latlngs = [];
  D.markers.forEach(function (m) {
    var mk = L.marker([m.latitude, m.longitude], { icon: iconFor(m, m.id === D.selectedId) }).addTo(map);
    mk.on('click', function () { send({ type: 'select', id: m.id }); });
    markers[m.id] = { marker: mk, data: m };
    latlngs.push([m.latitude, m.longitude]);
  });

  // Bus 2D visto de lado, pintado con el color de la línea (dibujo propio).
  function safeColor(c) { return /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : '#37474F'; }
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  // El bus se achica cuando el mapa está alejado, para no tapar las calles.
  function busScale() {
    var z = map.getZoom();
    if (z <= 11) return 0.32;
    if (z === 12) return 0.4;
    if (z === 13) return 0.5;
    if (z === 14) return 0.65;
    if (z === 15) return 0.8;
    return 1;
  }
  function busSvg(color, code, k) {
    var c = safeColor(color);
    var win = '';
    for (var i = 0; i < 4; i++) {
      win += '<rect x="' + (8 + i * 10) + '" y="7" width="8" height="8" rx="1.5" fill="#E3F2FD"/>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(58 * k) + '" height="' + Math.round(36 * k) + '" viewBox="0 0 58 36">' +
      '<rect x="2" y="3" width="54" height="24" rx="7" fill="' + c + '" stroke="#ffffff" stroke-width="2"/>' +
      win +
      '<rect x="48" y="7" width="6" height="10" rx="1.5" fill="#BBDEFB"/>' +
      '<rect x="6" y="18" width="38" height="8" rx="2" fill="rgba(0,0,0,0.28)"/>' +
      '<text x="25" y="25" text-anchor="middle" font-family="sans-serif" font-size="9" font-weight="700" fill="#ffffff">' + esc(code) + '</text>' +
      '<circle cx="15" cy="28" r="5" fill="#263238" stroke="#ffffff" stroke-width="1.8"/>' +
      '<circle cx="43" cy="28" r="5" fill="#263238" stroke="#ffffff" stroke-width="1.8"/>' +
      '<circle cx="15" cy="28" r="1.6" fill="#B0BEC5"/><circle cx="43" cy="28" r="1.6" fill="#B0BEC5"/>' +
      '<rect x="54" y="19" width="3" height="4" rx="1" fill="#FFF59D"/>' +
      '</svg>';
  }

  var vehicleLayer = L.layerGroup().addTo(map);
  var lastVehicles = [];
  function renderVehicles(list) {
    lastVehicles = list || [];
    var k = busScale();
    vehicleLayer.clearLayers();
    lastVehicles.forEach(function (v) {
      var icon = L.divIcon({
        className: 'bus-marker',
        iconSize: [Math.round(58 * k), Math.round(36 * k)],
        iconAnchor: [Math.round(29 * k), Math.round(18 * k)],
        html: busSvg(v.color, v.lineCode, k)
      });
      var mk = L.marker([v.latitude, v.longitude], { icon: icon, zIndexOffset: 2000 }).addTo(vehicleLayer);
      mk.on('click', function () { send({ type: 'selectVehicle', id: v.id }); });
    });
  }
  renderVehicles(D.vehicles);
  map.on('zoomend', function () { renderVehicles(lastVehicles); });

  (D.vehicles || []).forEach(function (v) {
    latlngs.push([v.latitude, v.longitude]);
  });

  if (latlngs.length === 1) map.setView(latlngs[0], 16);
  else if (latlngs.length > 1) map.fitBounds(latlngs, { padding: [35, 35] });
  else map.setView([-23.65, -70.4], 13);

  window.setSelected = function (id) {
    Object.keys(markers).forEach(function (k) {
      var e = markers[k];
      e.marker.setIcon(iconFor(e.data, e.data.id === id));
      if (e.data.id === id) e.marker.setZIndexOffset(1000); else e.marker.setZIndexOffset(0);
    });
    var sel = markers[id];
    if (sel) map.panTo(sel.marker.getLatLng());
  };

  window.setVehicles = function (list) {
    renderVehicles(list);
  };

  window.addEventListener('message', function (ev) {
    try {
      var msg = JSON.parse(ev.data);
      if (msg && msg.type === 'selected') window.setSelected(msg.id);
      if (msg && msg.type === 'vehicles') window.setVehicles(msg.vehicles);
    } catch (e) {}
  });
})();
</script>
</body></html>`;
}

export function OsmMap({
  markers,
  vehicles = [],
  path = [],
  pathColor = '#28A778',
  markerColor,
  selectedColor,
  textColor,
  selectedId = null,
  height,
  onSelect,
  onSelectVehicle,
}: Props) {
  const webRef = useRef<WebViewHandle>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialSelected = useRef<number | null>(selectedId);
  const initialVehicles = useRef<MapVehicle[]>(vehicles);

  const dataKey = JSON.stringify([markers, path, pathColor, markerColor, selectedColor, textColor]);
  const html = useMemo(
    () =>
      buildHtml({
        markers,
        vehicles: initialVehicles.current,
        path,
        pathColor,
        markerColor,
        selectedColor,
        textColor,
        selectedId: initialSelected.current,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dataKey],
  );

  useEffect(() => {
    if (selectedId == null) return;
    if (Platform.OS === 'web') {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ type: 'selected', id: selectedId }),
        '*',
      );
    } else {
      webRef.current?.injectJavaScript(
        `window.setSelected && window.setSelected(${Number(selectedId)}); true;`,
      );
    }
  }, [selectedId]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ type: 'vehicles', vehicles }),
        '*',
      );
    } else {
      webRef.current?.injectJavaScript(
        `window.setVehicles && window.setVehicles(${safeJson(vehicles)}); true;`,
      );
    }
  }, [vehicles]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handler = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'select') onSelect?.(msg.id);
        if (msg.type === 'selectVehicle') onSelectVehicle?.(msg.id);
      } catch {
        // mensaje ajeno al mapa
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onSelect, onSelectVehicle]);

  const handleNativeMessage = (e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg.type === 'select') onSelect?.(msg.id);
      if (msg.type === 'selectVehicle') onSelectVehicle?.(msg.id);
    } catch {
      // mensaje ajeno al mapa
    }
  };

  const containerStyle = height ? { height, width: '100%' as const } : styles.fill;

  if (Platform.OS === 'web') {
    return (
      <View style={containerStyle}>
        {createElement('iframe', {
          ref: iframeRef,
          srcDoc: html,
          style: { border: 0, width: '100%', height: '100%' },
          title: 'Mapa',
        })}
      </View>
    );
  }

  return (
    <View style={[styles.box, containerStyle]}>
      <WebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={handleNativeMessage}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        setSupportMultipleWindows={false}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', overflow: 'hidden' },
  fill: { flex: 1, width: '100%' },
  web: { flex: 1, backgroundColor: 'transparent' },
});