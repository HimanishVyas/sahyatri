import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { TripMap } from '../components/TripMap';
import { Button, Card, Chips, s } from '../components/ui';
import type { LatLng, TripResult } from '../lib/api';
import { km, mins, rating, time } from '../lib/format';
import { useSession } from '../lib/session';

export default function Find() {
  const { me, api } = useSession();
  const [picking, setPicking] = useState<'from' | 'to'>('from');
  const [from, setFrom] = useState<LatLng | null>(null);
  const [to, setTo] = useState<LatLng | null>(null);
  const [womenOnly, setWomenOnly] = useState(false);
  const [trips, setTrips] = useState<TripResult[] | null>(null);
  const [selected, setSelected] = useState<TripResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pins = [from && { at: from, label: 'Pickup', color: '#0B7A5B' }, to && { at: to, label: 'Drop', color: '#B42318' }].filter(Boolean) as { at: LatLng; label: string; color: string }[];

  const search = async () => {
    if (!from || !to) return setError('Tap the map to set pickup and drop');
    setError(null);
    try {
      const res = await api.search(from, to, womenOnly);
      setTrips(res.trips);
      setSelected(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const join = async (t: TripResult) => {
    if (!from) return;
    try {
      await api.requestToJoin(t.id, from);
      router.replace('/my-requests');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <ScrollView style={s.screen}>
      <TripMap pins={pins} route={selected?.route.geometry} onPick={(p) => (picking === 'from' ? (setFrom(p), setPicking('to')) : setTo(p))} />
      <View style={s.pad}>
        <Chips value={picking} onChange={setPicking} options={[{ value: 'from', label: from ? 'Pickup ✓' : 'Set pickup' }, { value: 'to', label: to ? 'Drop ✓' : 'Set drop' }]} />
        <Text style={s.muted}>Your exact pickup is only shown to the owner after they accept.</Text>
        {me?.gender === 'female' ? (
          <View style={s.row}>
            <Switch value={womenOnly} onValueChange={setWomenOnly} />
            <Text style={s.body}>Only show women-only rides</Text>
          </View>
        ) : null}
        <Button title="Search" onPress={search} />
        {error ? <Text style={s.error}>{error}</Text> : null}
        {trips?.length === 0 ? <Text style={s.muted}>No trips pass near you right now.</Text> : null}
        {trips?.map((t) => (
          <Card key={t.id}>
            <Text style={s.h2}>
              {t.owner.name} · {rating(t.owner.ratingAvg, t.owner.ratingCount)}
            </Text>
            <Text style={s.body}>
              {t.vehicle.type === 'bike' ? 'Bike' : 'Car'} {t.vehicle.number} · {t.seatsFree} seat{t.seatsFree > 1 ? 's' : ''} free{t.womenOnly ? ' · Women only' : ''}
            </Text>
            <Text style={s.muted}>
              Leaves {time(t.departAt)} · {km(t.route.distanceM)}, {mins(t.route.durationS)} · passes {t.pickupDistanceM} m from you
            </Text>
            <View style={s.row}>
              <Button kind="secondary" title="Show route" onPress={() => setSelected(t)} />
              <Button title="Ask to join" onPress={() => join(t)} />
            </View>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}
