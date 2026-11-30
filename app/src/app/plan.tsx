import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapScreen } from '../components/MapScreen';
import { Button, FloatButton, RouteDots, colors, s } from '../components/ui';
import type { LatLng, Place, PlaceHit } from '../lib/api';
import { getHere } from '../lib/location';
import { AHMEDABAD } from '../lib/mapview';
import { useSession } from '../lib/session';

type Which = 'from' | 'to';

/** "Plan your trip": pickup + drop fields with place search, current location and pick-on-map. */
export default function Plan() {
  const { plan, setPlan } = useSession();
  const [focus, setFocus] = useState<Which>(plan.from ? 'to' : 'from');
  const [picking, setPicking] = useState<Which | null>(null);
  const drive = plan.mode === 'drive';

  const set = (which: Which, p: Place) => {
    const next = { ...plan, [which]: p };
    setPlan(next);
    if (next.from && next.to) router.replace(drive ? '/offer' : '/rides');
    else setFocus(which === 'from' ? 'to' : 'from');
  };

  if (picking) return <PickOnMap which={picking} drive={drive} start={(picking === 'from' ? plan.from : plan.to) ?? plan.from ?? null} onDone={(p) => (setPicking(null), set(picking, p))} onCancel={() => setPicking(null)} />;
  return <SearchPlaces focus={focus} setFocus={setFocus} onPick={set} onMap={setPicking} />;
}

function SearchPlaces({ focus, setFocus, onPick, onMap }: { focus: Which; setFocus: (w: Which) => void; onPick: (w: Which, p: Place) => void; onMap: (w: Which) => void }) {
  const { plan, api } = useSession();
  const insets = useSafeAreaInsets();
  const drive = plan.mode === 'drive';
  const [text, setText] = useState({ from: plan.from?.label ?? '', to: plan.to?.label ?? '' });
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const q = text[focus];
  const near = plan.from ?? AHMEDABAD;
  const seq = useRef(0);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2 || query === 'Current location') return setHits([]);
    const n = ++seq.current;
    setLoading(true);
    const t = setTimeout(() => {
      api
        .places(query, near)
        .then((r) => n === seq.current && setHits(r.places))
        .catch(() => n === seq.current && setHits([]))
        .finally(() => n === seq.current && setLoading(false));
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, focus]);

  const useCurrent = async () => {
    setLocating(true);
    const here = await getHere();
    setLocating(false);
    if (here) onPick(focus, { ...here, label: 'Current location' });
    else onMap(focus);
  };

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
        <FloatButton label="←" a11y="Back" onPress={() => router.back()} style={{ elevation: 0, backgroundColor: colors.surface }} />
        <Text style={s.h2}>{drive ? 'Offer a ride' : 'Plan your ride'}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 12, margin: 16, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
        <RouteDots />
        <View style={{ flex: 1, gap: 8 }}>
          {(['from', 'to'] as const).map((w) => (
            <TextInput
              key={w}
              value={text[w]}
              autoFocus={w === focus}
              onFocus={() => setFocus(w)}
              onChangeText={(v) => setText({ ...text, [w]: v })}
              placeholder={w === 'from' ? (drive ? 'Starting from' : 'Pickup location') : drive ? 'Driving to' : 'Where to?'}
              placeholderTextColor={colors.faint}
              selectTextOnFocus
              style={[s.input, { paddingVertical: 11 }, focus === w && { backgroundColor: '#fff', borderWidth: 2, borderColor: colors.primary, paddingVertical: 9 }]}
              accessibilityLabel={w === 'from' ? 'Pickup' : 'Drop'}
            />
          ))}
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Row icon="◎" title={locating ? 'Finding you…' : 'Use current location'} onPress={useCurrent} />
        <Row icon="⌖" title="Set location on map" onPress={() => onMap(focus)} />
        <View style={{ height: 8, backgroundColor: colors.surface, marginVertical: 6 }} />
        {loading ? <ActivityIndicator color={colors.primary} style={{ margin: 16 }} /> : null}
        {hits.map((h) => (
          <Row key={`${h.lat},${h.lng}`} icon="●" title={h.name} sub={h.address} onPress={() => onPick(focus, { lat: h.lat, lng: h.lng, label: h.name })} />
        ))}
        {!loading && q.trim().length >= 2 && hits.length === 0 && q !== 'Current location' ? <Text style={[s.muted, { padding: 20 }]}>No places found. Try another name, or set it on the map.</Text> : null}
      </ScrollView>
    </View>
  );
}

function Row({ icon, title, sub, onPress }: { icon: string; title: string; sub?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 }, pressed && { backgroundColor: colors.surface }]} accessibilityRole="button">
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.primary, fontSize: 15 }}>{icon}</Text>
      </View>
      <View style={{ flex: 1, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 12, marginBottom: -12 }}>
        <Text style={[s.body, { fontWeight: '600' }]} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={s.small} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Move the map under a fixed centre pin, then confirm. */
function PickOnMap({ which, drive, start, onDone, onCancel }: { which: Which; drive: boolean; start: LatLng | null; onDone: (p: Place) => void; onCancel: () => void }) {
  const { api } = useSession();
  const [center, setCenter] = useState<LatLng>(start ?? AHMEDABAD);
  const [name, setName] = useState<{ name: string; address: string } | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const n = ++seq.current;
    setName(null);
    api
      .reverse(center)
      .then((r) => n === seq.current && setName(r))
      .catch(() => n === seq.current && setName({ name: 'Pinned location', address: '' }));
  }, [center, api]);

  const what = which === 'from' ? (drive ? 'start' : 'pickup') : drive ? 'destination' : 'drop';
  return (
    <View style={{ flex: 1 }}>
      <MapScreen
        onBack={onCancel}
        map={{ center: start ?? AHMEDABAD, onCenterChange: setCenter, onPick: setCenter }}
        top={
          <View style={{ backgroundColor: '#fff', borderRadius: 23, paddingHorizontal: 16, height: 46, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>Move the map to set your {what}</Text>
          </View>
        }
        footer={<Button title={`Confirm ${what}`} onPress={() => onDone({ ...center, label: name?.name ?? 'Pinned location' })} disabled={!name} />}
      >
        <Text style={s.label}>{which === 'from' ? 'Pickup point' : 'Drop point'}</Text>
        <Text style={s.h3} numberOfLines={1}>
          {name?.name ?? 'Finding address…'}
        </Text>
        {name?.address ? <Text style={s.muted}>{name.address}</Text> : null}
        <Button kind="ghost" small title="Search instead" onPress={onCancel} />
      </MapScreen>
      <CenterPin kind={which === 'from' ? 'pickup' : 'drop'} />
    </View>
  );
}

function CenterPin({ kind }: { kind: 'pickup' | 'drop' }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ alignItems: 'center', transform: [{ translateY: -22 }] }}>
        <View style={{ width: 30, height: 30, borderRadius: kind === 'pickup' ? 15 : 4, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 10, height: 10, borderRadius: kind === 'pickup' ? 5 : 1, backgroundColor: '#fff' }} />
        </View>
        <View style={{ width: 3, height: 16, backgroundColor: colors.primaryDark }} />
      </View>
    </View>
  );
}
