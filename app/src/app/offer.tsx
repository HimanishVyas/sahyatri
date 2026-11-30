import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MapScreen } from '../components/MapScreen';
import { Button, Chips, ErrorText, Field, RouteSummary, Segmented, Toggle, colors, s } from '../components/ui';
import type { FuelEstimate } from '../lib/api';
import { km, placeName, rupees } from '../lib/format';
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
  const [estimate, setEstimate] = useState<FuelEstimate | null>(null);
  const [share, setShare] = useState(0);
  const seatCount = vehicleType === 'bike' ? 1 : seats;

  useEffect(() => {
    if (!from || !to) return;
    let live = true;
    api
      .fuelEstimate(from, to, vehicleType, seatCount)
      .then((e) => {
        if (!live) return;
        setEstimate(e);
        setShare(e.suggestedPerSeat);
      })
      .catch(() => live && setEstimate(null));
    return () => {
      live = false;
    };
  }, [from, to, vehicleType, seatCount, api]);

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
        seats: seatCount,
        womenOnly,
        fuelShare: estimate ? share : undefined,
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
      footer={<Button title={busy ? 'Posting…' : 'Offer ride'} onPress={submit} disabled={busy || number.trim().length < 6} />}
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

      {estimate ? (
        <View style={{ backgroundColor: colors.primarySoft, borderRadius: 16, padding: 14, gap: 8 }}>
          <View style={s.between}>
            <View style={{ flex: 1 }}>
              <Text style={s.h3}>Fuel share per rider</Text>
              <Text style={s.small}>Riders pay you directly at the end</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Step label="−" onPress={() => setShare((n) => Math.max(0, n - 5))} disabled={share <= 0} a11y="Lower fuel share" />
              <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink, minWidth: 56, textAlign: 'center' }}>{rupees(share)}</Text>
              <Step label="+" onPress={() => setShare((n) => Math.min(estimate.suggestedPerSeat, n + 5))} disabled={share >= estimate.suggestedPerSeat} a11y="Raise fuel share" />
            </View>
          </View>
          <Text style={[s.small, { color: colors.primaryDark }]}>
            Fuel for {km(estimate.distanceM)} is about ₹{estimate.fuelCost}, split between you and {seatCount} rider{seatCount > 1 ? 's' : ''}: ₹{estimate.suggestedPerSeat} each. You can ask less or nothing, but not more. Sahyatri is for sharing costs, not earning.
          </Text>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text style={s.h3}>Leaving</Text>
        <Chips value={leaveIn} onChange={setLeaveIn} options={[...LEAVE]} />
      </View>
      {me?.gender === 'female' ? <Toggle value={womenOnly} onChange={setWomenOnly} label="Women-only ride" hint="Only women can see and request this ride" /> : null}
      <ErrorText error={error} />
    </MapScreen>
  );
}

function Step({ label, onPress, disabled, a11y }: { label: string; onPress: () => void; disabled?: boolean; a11y?: string }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={a11y ?? (label === '+' ? 'More seats' : 'Fewer seats')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink }}>{label}</Text>
    </Pressable>
  );
}
