import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { MapScreen } from '../components/MapScreen';
import { Avatar, Badge, Button, Card, ErrorText, Plate, RouteSummary, Toggle, colors, s } from '../components/ui';
import type { TripResult } from '../lib/api';
import { firstName, km, mins, placeName, rating, rupees, when } from '../lib/format';
import { named, useSession } from '../lib/session';

/** Rider: rides that pass near the pickup and end near the drop. Pick one, then request. */
export default function Rides() {
  const { me, api, plan } = useSession();
  const { from, to } = plan;
  const [womenOnly, setWomenOnly] = useState(false);
  const [trips, setTrips] = useState<TripResult[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!from || !to) return;
    setTrips(null);
    api
      .search(from, to, womenOnly)
      .then((r) => {
        setTrips(r.trips);
        setSelected(r.trips[0]?.id ?? null);
        setError(null);
      })
      .catch((e: Error) => (setTrips([]), setError(e.message)));
  }, [from, to, womenOnly, api]);

  if (!from || !to) {
    router.replace('/');
    return null;
  }
  const chosen = trips?.find((t) => t.id === selected) ?? null;

  const request = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      const r = await api.requestToJoin(chosen.id, await named(api, from), to);
      router.replace(`/request/${r.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <MapScreen
      map={{
        pins: [
          { at: from, kind: 'pickup', label: placeName(from) },
          { at: to, kind: 'drop', label: placeName(to) },
        ],
        route: chosen?.route.geometry,
      }}
      footer={
        chosen ? (
          <Button title={busy ? 'Sending request…' : `Request ride · ${rupees(chosen.fuelShare)}${chosen.fuelShare ? ' fuel share' : ''}`} onPress={request} disabled={busy} />
        ) : (
          <Button kind="secondary" title="Change destination" onPress={() => router.replace('/plan')} />
        )
      }
    >
      <Pressable onPress={() => router.replace('/plan')} accessibilityRole="button" accessibilityLabel="Edit pickup and drop">
        <RouteSummary from={placeName(from)} to={placeName(to)} />
      </Pressable>
      {me?.gender === 'female' ? <Toggle value={womenOnly} onChange={setWomenOnly} label="Women-only rides" hint="Only show rides offered by women for women" /> : null}
      <ErrorText error={error} />

      {trips === null ? <ActivityIndicator color={colors.primary} style={{ margin: 24 }} /> : null}
      {trips?.length === 0 ? (
        <View style={{ alignItems: 'center', padding: 16, gap: 6 }}>
          <Text style={s.h3}>No rides going your way yet</Text>
          <Text style={[s.muted, { textAlign: 'center' }]}>We show rides that pass within 1.5 km of your pickup. Try again in a few minutes, or offer a ride yourself.</Text>
        </View>
      ) : null}
      {trips && trips.length > 0 ? (
        <Text style={s.h3}>
          {trips.length} ride{trips.length > 1 ? 's' : ''} going your way
        </Text>
      ) : null}
      {trips?.map((t) => (
        <Card key={t.id} onPress={() => setSelected(t.id)} selected={t.id === selected} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Avatar name={t.owner.name} size={48} />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={s.between}>
              <Text style={s.h3} numberOfLines={1}>
                {t.owner.name}
                {t.owner.verified ? <Text style={{ color: colors.primary }}> ✓</Text> : null}
              </Text>
              <Text style={{ fontWeight: '800', fontSize: 17, color: colors.ink }}>{rupees(t.fuelShare)}</Text>
            </View>
            <View style={s.between}>
              <Text style={s.small}>{rating(t.owner.ratingAvg, t.owner.ratingCount)}</Text>
              <Text style={s.small}>{t.fuelShare ? 'fuel share' : 'no fuel share'} · {when(t.departAt)}</Text>
            </View>
            <View style={[s.row, { marginTop: 2 }]}>
              <Plate number={t.vehicle.number} />
              <Text style={s.small}>
                {t.vehicle.type === 'bike' ? 'Bike' : 'Car'} · {t.seatsFree} seat{t.seatsFree > 1 ? 's' : ''}
              </Text>
              {t.womenOnly ? <Badge text="Women only" /> : null}
            </View>
            <Text style={s.small}>
              Passes {km(t.pickupDistanceM)} from your pickup · {km(t.route.distanceM)}, {mins(t.route.durationS)}
            </Text>
          </View>
        </Card>
      ))}
      {chosen ? <Text style={[s.small, { textAlign: 'center' }]}>Your exact pickup is shared only after {firstName(chosen.owner.name)} accepts. {chosen.fuelShare ? `Pay your ₹${chosen.fuelShare} fuel share to ${firstName(chosen.owner.name)} directly (cash or UPI) at the end.` : ''}</Text> : null}
    </MapScreen>
  );
}
