import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AHMEDABAD, boundsOf, fullPadding, MAP_STYLE, type Pin, type TripMapProps } from '../lib/mapview';
import { colors } from './ui';

export type { Pin } from '../lib/mapview';

/**
 * Full-screen OpenStreetMap map (fills its parent). Shows pickup/drop pins and a
 * route line and zooms to fit them. Needs a development build: MapLibre does not run in Expo Go.
 */
export function TripMap({ pins = [], route, center, padding, onPick, onCenterChange }: TripMapProps) {
  const cam = useRef<CameraRef>(null);
  const start = center ?? pins[0]?.at ?? AHMEDABAD;
  const bounds = boundsOf(pins, route);
  const key = JSON.stringify([bounds, padding, pins[0]?.at]);

  useEffect(() => {
    if (bounds) cam.current?.fitBounds(bounds, { padding: fullPadding(padding), duration: 600 });
    else if (pins[0]) cam.current?.easeTo({ center: [pins[0].at.lng, pins[0].at.lat], zoom: 14, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Map
        style={{ flex: 1 }}
        mapStyle={MAP_STYLE}
        attribution
        attributionPosition={{ top: 8, right: 8 }}
        logo={false}
        onPress={(e) => {
          const [lng, lat] = e.nativeEvent.lngLat;
          onPick?.({ lat, lng });
        }}
        onRegionDidChange={(e) => {
          const [lng, lat] = e.nativeEvent.center;
          onCenterChange?.({ lat, lng });
        }}
      >
        <Camera ref={cam} initialViewState={{ center: [start.lng, start.lat], zoom: 13 }} />
        {route && route.length > 1 ? (
          <GeoJSONSource id="route" data={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route } }}>
            <Layer type="line" id="route-casing" paint={{ 'line-color': colors.primaryDark, 'line-width': 8 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
            <Layer type="line" id="route-line" paint={{ 'line-color': colors.route, 'line-width': 5 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
          </GeoJSONSource>
        ) : null}
        {pins.map((p, i) => (
          <Marker key={`${p.kind}-${i}`} id={`${p.kind}-${i}`} lngLat={[p.at.lng, p.at.lat]} anchor="bottom">
            <PinView pin={p} />
          </Marker>
        ))}
      </Map>
    </View>
  );
}

function PinView({ pin }: { pin: Pin }) {
  return (
    <View style={{ alignItems: 'center' }}>
      {pin.label ? (
        <View style={st.bubble}>
          <Text style={st.bubbleText} numberOfLines={1}>
            {pin.label}
          </Text>
        </View>
      ) : null}
      <View style={st.stem} />
      <View style={pin.kind === 'pickup' ? st.pickup : st.drop} />
    </View>
  );
}

const st = StyleSheet.create({
  bubble: { backgroundColor: colors.primaryDark, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, maxWidth: 180 },
  bubbleText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  stem: { width: 2, height: 8, backgroundColor: colors.primaryDark },
  pickup: { width: 16, height: 16, borderRadius: 8, borderWidth: 4, borderColor: colors.primary, backgroundColor: '#fff' },
  drop: { width: 14, height: 14, backgroundColor: colors.primaryDark, borderWidth: 2, borderColor: '#fff' },
});
