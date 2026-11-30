import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { AHMEDABAD, boundsOf, fullPadding, MAP_STYLE, type TripMapProps } from '../lib/mapview';
import { colors } from './ui';

export type { Pin } from '../lib/mapview';

// Web version of TripMap, using MapLibre GL JS with the same OpenStreetMap style as the phone app.
// EXPO_PUBLIC_MAP_STYLE_URL=offline draws a plain background (for screenshots/tests without internet).
const OFFLINE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#EEF0F4' } }],
};

export function TripMap({ pins = [], route, center, padding, onPick, onCenterChange }: TripMapProps) {
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const cb = useRef({ onPick, onCenterChange });
  cb.current = { onPick, onCenterChange };

  useEffect(() => {
    if (!el.current) return;
    const start = center ?? pins[0]?.at ?? AHMEDABAD;
    const m = new maplibregl.Map({
      container: el.current,
      style: MAP_STYLE === 'offline' ? OFFLINE : MAP_STYLE,
      center: [start.lng, start.lat],
      zoom: 13,
      attributionControl: { compact: true, customAttribution: '© OpenStreetMap contributors' },
    });
    m.on('click', (e: maplibregl.MapMouseEvent) => cb.current.onPick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    m.on('moveend', () => {
      const c = m.getCenter();
      cb.current.onCenterChange?.({ lat: c.lat, lng: c.lng });
    });
    map.current = m;
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = pins.map((p) => {
      const wrap = document.createElement('div');
      Object.assign(wrap.style, { display: 'flex', flexDirection: 'column', alignItems: 'center' });
      if (p.label) {
        const b = document.createElement('div');
        b.textContent = p.label;
        Object.assign(b.style, { background: colors.primaryDark, color: '#fff', padding: '5px 10px', borderRadius: '8px', font: '700 12px system-ui', maxWidth: '180px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' });
        wrap.appendChild(b);
      }
      const stem = document.createElement('div');
      Object.assign(stem.style, { width: '2px', height: '8px', background: colors.primaryDark });
      const dot = document.createElement('div');
      Object.assign(
        dot.style,
        p.kind === 'pickup'
          ? { width: '16px', height: '16px', borderRadius: '8px', border: `4px solid ${colors.primary}`, background: '#fff', boxSizing: 'border-box' }
          : { width: '14px', height: '14px', background: colors.primaryDark, border: '2px solid #fff', boxSizing: 'border-box' },
      );
      wrap.append(stem, dot);
      return new maplibregl.Marker({ element: wrap, anchor: 'bottom' }).setLngLat([p.at.lng, p.at.lat]).addTo(m);
    });
  }, [pins]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const draw = () => {
      const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: route ?? [] } };
      const src = m.getSource('route') as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(data);
      else {
        m.addSource('route', { type: 'geojson', data });
        const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
        m.addLayer({ id: 'route-casing', type: 'line', source: 'route', paint: { 'line-color': colors.primaryDark, 'line-width': 8 }, layout });
        m.addLayer({ id: 'route-line', type: 'line', source: 'route', paint: { 'line-color': colors.route, 'line-width': 5 }, layout });
      }
    };
    if (m.isStyleLoaded()) draw();
    else m.once('load', draw);
  }, [route]);

  const bounds = boundsOf(pins, route);
  const key = JSON.stringify([bounds, padding, pins[0]?.at]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (bounds) m.fitBounds(bounds, { padding: fullPadding(padding), duration: 600 });
    else if (pins[0]) m.easeTo({ center: [pins[0].at.lng, pins[0].at.lat], zoom: 14, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <div ref={el} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}
