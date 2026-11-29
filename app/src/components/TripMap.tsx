import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import { View, Text, StyleSheet } from 'react-native';
import type { LatLng } from '../lib/api';

// OpenStreetMap vector tiles from OpenFreeMap: free, no API key. Self-host tiles later if needed.
const MAP_STYLE = process.env.EXPO_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty';
const AHMEDABAD: [number, number] = [72.5714, 23.0225];

export type Pin = { at: LatLng; label: string; color: string };

/**
 * OpenStreetMap map. Tap to pick a point (onPick), shows pins and an optional route line.
 * Needs a development build (`npx expo run:android`); MapLibre does not run in Expo Go.
 */
export function TripMap({ pins = [], route, onPick, height = 320 }: { pins?: Pin[]; route?: [number, number][]; onPick?: (p: LatLng) => void; height?: number }) {
  const first = pins[0]?.at;
  return (
    <View style={{ height }}>
      <Map
        style={{ flex: 1 }}
        mapStyle={MAP_STYLE}
        attribution
        onPress={(e) => {
          const [lng, lat] = e.nativeEvent.lngLat;
          onPick?.({ lat, lng });
        }}
      >
        <Camera initialViewState={{ center: first ? [first.lng, first.lat] : AHMEDABAD, zoom: 12 }} />
        {route && route.length > 1 ? (
          <GeoJSONSource id="route" data={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route } }}>
            <Layer type="line" id="route-line" paint={{ 'line-color': '#0B7A5B', 'line-width': 5 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
          </GeoJSONSource>
        ) : null}
        {pins.map((p) => (
          <Marker key={p.label} id={p.label} lngLat={[p.at.lng, p.at.lat]} anchor="bottom">
            <View style={[st.pin, { backgroundColor: p.color }]}>
              <Text style={st.pinText}>{p.label}</Text>
            </View>
          </Marker>
        ))}
      </Map>
    </View>
  );
}

const st = StyleSheet.create({
  pin: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  pinText: { color: '#fff', fontWeight: '700', fontSize: 12 },
});
