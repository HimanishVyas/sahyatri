import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { TripMap } from '../components/TripMap';
import { Button, Chips, Field, s } from '../components/ui';
import type { LatLng } from '../lib/api';
import { km, mins } from '../lib/format';
import { useSession } from '../lib/session';

const LEAVE = [
  { value: '0', label: 'Leaving now' },
  { value: '15', label: 'In 15 min' },
  { value: '30', label: 'In 30 min' },
  { value: '60', label: 'In 1 hour' },
] as const;

export default function PostTrip() {
  const { me, api } = useSession();
  const [picking, setPicking] = useState<'from' | 'to'>('from');
  const [from, setFrom] = useState<LatLng | null>(null);
  const [to, setTo] = useState<LatLng | null>(null);
  const [vehicleType, setVehicleType] = useState<'car' | 'bike'>('car');
  const [number, setNumber] = useState('');
  const [seats, setSeats] = useState('3');
  const [leaveIn, setLeaveIn] = useState<(typeof LEAVE)[number]['value']>('0');
  const [womenOnly, setWomenOnly] = useState(false);
  const [route, setRoute] = useState<[number, number][] | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [posted, setPosted] = useState<string | null>(null);

  const pins = [from && { at: from, label: 'Start', color: '#0B7A5B' }, to && { at: to, label: 'End', color: '#B42318' }].filter(Boolean) as { at: LatLng; label: string; color: string }[];

  const submit = async () => {
    if (!from || !to) return setError('Tap the map to set start and end');
    setBusy(true);
    setError(null);
    try {
      const trip = await api.postTrip({
        vehicle: { type: vehicleType, number },
        origin: from,
        destination: to,
        departAt: new Date(Date.now() + Number(leaveIn) * 60_000).toISOString(),
        seats: vehicleType === 'bike' ? 1 : Number(seats),
        womenOnly,
      });
      setRoute(trip.route.geometry);
      setPosted(`Trip posted: ${km(trip.route.distanceM)}, about ${mins(trip.route.durationS)}. Requests will show under My trips.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen}>
      <TripMap pins={pins} route={route} onPick={(p) => (picking === 'from' ? (setFrom(p), setPicking('to')) : setTo(p))} />
      <View style={s.pad}>
        <Chips value={picking} onChange={setPicking} options={[{ value: 'from', label: from ? 'Start ✓' : 'Set start' }, { value: 'to', label: to ? 'End ✓' : 'Set end' }]} />
        <Text style={s.muted}>Tap the map to place the {picking === 'from' ? 'start' : 'end'} point.</Text>
        <Chips value={vehicleType} onChange={setVehicleType} options={[{ value: 'car', label: 'Car' }, { value: 'bike', label: 'Bike' }]} />
        <Field label="Vehicle number" value={number} onChangeText={setNumber} autoCapitalize="characters" placeholder="GJ01AB1234" />
        {vehicleType === 'car' ? <Field label="Free seats" value={seats} onChangeText={setSeats} keyboardType="number-pad" /> : <Text style={s.muted}>Bike: 1 seat. Both riders must wear helmets.</Text>}
        <Chips value={leaveIn} onChange={setLeaveIn} options={[...LEAVE]} />
        {me?.gender === 'female' ? (
          <View style={s.row}>
            <Switch value={womenOnly} onValueChange={setWomenOnly} />
            <Text style={s.body}>Women-only ride</Text>
          </View>
        ) : null}
        {error ? <Text style={s.error}>{error}</Text> : null}
        {posted ? (
          <>
            <Text style={[s.body, { color: '#0B7A5B', fontWeight: '600' }]}>{posted}</Text>
            <Button title="Go to My trips" onPress={() => router.replace('/my-trips')} />
          </>
        ) : (
          <Button title={busy ? 'Posting…' : 'Post trip'} onPress={submit} disabled={busy} />
        )}
      </View>
    </ScrollView>
  );
}
