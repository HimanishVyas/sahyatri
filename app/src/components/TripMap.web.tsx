import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import type { LatLng } from '../lib/api';
import type { Pin } from './TripMap';

// Web version of TripMap, using MapLibre GL JS with the same OpenStreetMap style as the phone app.
// EXPO_PUBLIC_MAP_STYLE_URL=offline draws a plain background (for screenshots/tests without internet).
const STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty';
const OFFLINE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#EEF2EC' } }],
};
const AHMEDABAD: [number, number] = [72.5714, 23.0225];

export function TripMap({ pins = [], route, onPick, height = 320 }: { pins?: Pin[]; route?: [number, number][]; onPick?: (p: LatLng) => void; height?: number }) {
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    if (!el.current) return;
    const first = pins[0]?.at;
    const m = new maplibregl.Map({
      container: el.current,
      style: STYLE_URL === 'offline' ? OFFLINE : STYLE_URL,
      center: first ? [first.lng, first.lat] : AHMEDABAD,
      zoom: 12,
      attributionControl: { compact: true, customAttribution: '© OpenStreetMap contributors' },
    });
    m.on('click', (e: maplibregl.MapMouseEvent) => pick.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    map.current = m;
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = pins.map((p) => {
      const div = document.createElement('div');
      div.textContent = p.label;
      Object.assign(div.style, { background: p.color, color: '#fff', padding: '4px 8px', borderRadius: '6px', font: '700 12px system-ui' });
      return new maplibregl.Marker({ element: div, anchor: 'bottom' }).setLngLat([p.at.lng, p.at.lat]).addTo(m);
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
        m.addLayer({ id: 'route-line', type: 'line', source: 'route', paint: { 'line-color': '#0B7A5B', 'line-width': 5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      }
    };
    if (m.isStyleLoaded()) draw();
    else m.once('load', draw);
  }, [route]);

  return (
    <View style={{ height }}>
      <div ref={el} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}
