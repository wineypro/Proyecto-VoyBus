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

// Ícono 2D de bus (Material Design "directions_bus", licencia Apache 2.0).
// Reemplaza al emoji para que se vea igual en todos los dispositivos.
const BUS_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="#ffffff" d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z"/></svg>';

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
  .bus-pin { display: flex; align-items: center; gap: 4px; box-sizing: border-box;
    height: 28px; padding: 0 8px; border-radius: 14px; border: 2px solid #fff;
    color: #fff; font: 700 11px sans-serif; white-space: nowrap;
    box-shadow: 0 2px 6px rgba(0,0,0,.55); }
  .bus-pin svg { flex: none; display: block; }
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
  var BUS_SVG = ${safeJson(BUS_SVG)};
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

  var vehicleLayer = L.layerGroup().addTo(map);
  function renderVehicles(list) {
    vehicleLayer.clearLayers();
    (list || []).forEach(function (v) {
      var icon = L.divIcon({
        className: '',
        iconSize: null,
        html: '<div class="bus-pin" style="background:' + v.color + ';">' + BUS_SVG +
          '<span>' + v.lineCode + ' · ' + v.code + '</span></div>'
      });
      var mk = L.marker([v.latitude, v.longitude], { icon: icon, zIndexOffset: 2000 }).addTo(vehicleLayer);
      mk.on('click', function () { send({ type: 'selectVehicle', id: v.id }); });
    });
  }
  renderVehicles(D.vehicles);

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