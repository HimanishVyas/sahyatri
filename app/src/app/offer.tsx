import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MapScreen } from '../components/MapScreen';
import { Button, Chips, ErrorText, Field, RouteSummary, Segmented, Toggle, colors, s } from '../components/ui';
import { placeName } from '../lib/format';
import { named, useSession } from '../lib/session';

const LEAVE = [
  { value: '0', label: 'Now' },
  { value: '15', label: 'In 15 min' },
  { value: '30', label: 'In 30 min' },
  { value: '60', label: 'In 1 hour' },
] as const;

/** Owner: route is set, now the vehicle, seats and time. */
export default function Offer() {
  const { me, api, plan } = useSession();
  const { from, to } = plan;
  const [vehicleType, setVehicleType] = useState<'car' | 'bike'>('car');
  const [number, setNumber] = useState('');
  const [seats, setSeats] = useState(3);
  const [leaveIn, setLeaveIn] = useState<(typeof LEAVE)[number]['value']>('15');
  const [womenOnly, setWomenOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!from || !to) {
    router.replace('/');
    return null;
  }

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const trip = await api.postTrip({
        vehicle: { type: vehicleType, number },
        origin: await named(api, from),
        destination: await named(api, to),
        departAt: new Date(Date.now() + Number(leaveIn) * 60_000).toISOString(),
        seats: vehicleType === 'bike' ? 1 : seats,
        womenOnly,
      });
      router.replace(`/trip/${trip.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <MapScreen
      sheetMax={0.55}
      map={{
        pins: [
          { at: from, kind: 'pickup', label: placeName(from) },
          { at: to, kind: 'drop', label: placeName(to) },
        ],
      }}
      footer={<Button title={busy ? 'Posting…' : 'Offer ride for free'} onPress={submit} disabled={busy || number.trim().length < 6} />}
    >
      <Text style={s.h2}>Offer your empty seats</Text>
      <Pressable onPress={() => router.replace('/plan')} accessibilityRole="button" accessibilityLabel="Edit route">
        <RouteSummary from={placeName(from)} to={placeName(to)} />
      </Pressable>

      <Segmented value={vehicleType} onChange={setVehicleType} options={[{ value: 'car', label: 'Car' }, { value: 'bike', label: 'Bike' }]} />
      <Field label="Vehicle number" value={number} onChangeText={(t) => setNumber(t.toUpperCase())} autoCapitalize="characters" placeholder="GJ 01 AB 1234" hint="Riders check this plate before getting in." />

      {vehicleType === 'car' ? (
        <View style={s.between}>
          <View>
            <Text style={s.h3}>Free seats</Text>
            <Text style={s.small}>Not counting yours</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Step label="−" onPress={() => setSeats((n) => Math.max(1, n - 1))} disabled={seats <= 1} />
            <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink, minWidth: 20, textAlign: 'center' }}>{seats}</Text>
            <Step label="+" onPress={() => setSeats((n) => Math.min(6, n + 1))} disabled={seats >= 6} />
          </View>
        </View>
      ) : (
        <Text style={s.muted}>Bike: 1 seat. You and your rider must both wear helmets.</Text>
      )}

      <View style={{ gap: 8 }}>
        <Text style={s.h3}>Leaving</Text>
        <Chips value={leaveIn} onChange={setLeaveIn} options={[...LEAVE]} />
      </View>
      {me?.gender === 'female' ? <Toggle value={womenOnly} onChange={setWomenOnly} label="Women-only ride" hint="Only women can see and request this ride" /> : null}
      <ErrorText error={error} />
    </MapScreen>
  );
}

function Step({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label === '+' ? 'More seats' : 'Fewer seats'} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink }}>{label}</Text>
    </Pressable>
  );
}
