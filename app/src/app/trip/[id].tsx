import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import { MapScreen } from '../../components/MapScreen';
import { SafetyNote } from '../../components/SafetyNote';
import { Avatar, Badge, Button, CodeInput, ErrorText, Plate, RouteSummary, Stars, Steps, colors, s } from '../../components/ui';
import type { MyTrip, OwnerRequest } from '../../lib/api';
import type { Pin } from '../../lib/mapview';
import { firstName, km, leaves, metres, mins, placeName, rating, rupees } from '../../lib/format';
import { useSession } from '../../lib/session';
import { usePoll } from '../../lib/usePoll';

const LIVE = ['pending', 'accepted', 'boarded'];

function headline(t: MyTrip, live: OwnerRequest[]): [string, string] {
  if (t.status === 'completed') return ['Trip complete', 'Thanks for sharing your ride.'];
  if (t.status === 'cancelled') return ['Ride cancelled', 'Riders who had asked to join were told.'];
  const pending = live.filter((r) => r.status === 'pending');
  const accepted = live.filter((r) => r.status === 'accepted');
  if (t.status === 'in_progress' && accepted.length === 0) return ['Trip in progress', `Driving to ${placeName(t.destination)}. Drive safe.`];
  if (accepted.length) return [`Pick up ${firstName(accepted[0]!.rider.name)}`, 'At the pickup, ask for their 4-digit code and type it in.'];
  if (pending.length) return [`${pending.length} ${pending.length > 1 ? 'people want' : 'person wants'} to join`, 'Check their profile, then accept or decline.'];
  return ['Looking for riders', 'Requests show up here. Keep the app open.'];
}

/** Owner: see requests, accept/decline, check each rider's code at pickup, then end the trip. */
export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useSession();
  const { data: t, error: loadError, refresh } = usePoll(async () => (await api.myTrips()).trips.find((x) => x.id === id) ?? null);
  const [error, setError] = useState<string | null>(null);

  if (!t) return <View style={[s.screen, { alignItems: 'center', justifyContent: 'center' }]}>{loadError ? <ErrorText error={loadError} /> : <ActivityIndicator color={colors.primary} />}</View>;

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    refresh();
  };

  const live = t.requests.filter((r) => LIVE.includes(r.status));
  const [title, sub] = headline(t, live);
  const anyAccepted = live.some((r) => r.status !== 'pending');
  const anyBoarded = live.some((r) => r.status === 'boarded');
  const finished = t.status === 'completed' || t.status === 'cancelled';
  const p = finished ? 4 : anyBoarded ? 3 : anyAccepted ? 2 : 1;
  const steps = ['Offered', 'Accepted', 'Code checked', 'On trip'].map((label, i) => ({ label, done: i < p, active: i === p }));

  const pins: Pin[] = [
    { at: t.origin, kind: 'pickup', label: 'Start' },
    { at: t.destination, kind: 'drop', label: placeName(t.destination) },
    ...live.filter((r) => r.status !== 'pending').map((r) => ({ at: r.pickup, kind: 'pickup' as const, label: firstName(r.rider.name) })),
  ];

  return (
    <MapScreen
      map={{ pins, route: t.route.geometry }}
      footer={
        finished ? (
          <Button title="Done" onPress={() => router.replace('/')} />
        ) : t.status === 'in_progress' ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button kind="danger" title="SOS 112" onPress={() => Linking.openURL('tel:112')} style={{ paddingHorizontal: 16 }} />
            <Button title="End trip" onPress={() => act(() => api.completeTrip(t.id))} style={{ flex: 1 }} />
          </View>
        ) : (
          <Button kind="secondary" title="Cancel this ride" onPress={() => act(() => api.cancelTrip(t.id))} />
        )
      }
    >
      {t.status !== 'cancelled' ? <Steps steps={steps} /> : null}
      <View style={{ gap: 4 }}>
        <Text style={s.h2}>{title}</Text>
        <Text style={s.muted}>{sub}</Text>
      </View>
      <ErrorText error={error} />
      {live
        .filter((r) => r.status === 'boarded' && r.contactsAlerted > 0)
        .slice(0, 1)
        .map((r) => (
          <SafetyNote key={r.id} count={r.contactsAlerted} requestId={r.id} />
        ))}

      {live.map((r) => (
        <RequestCard
          key={r.id}
          r={r}
          fromStart={metres(t.origin, r.pickup)}
          onAccept={() => act(() => api.accept(r.id))}
          onDecline={() => act(() => api.decline(r.id))}
          onCode={(code) => act(() => api.verifyOtp(r.id, code))}
          onRate={t.status === 'completed' && r.status === 'boarded' && !r.rated ? (n) => act(() => api.rate(r.id, n)) : undefined}
        />
      ))}

      {t.fuelShare > 0 && t.status !== 'cancelled' ? <FuelBox t={t} riders={live.filter((r) => r.status === 'boarded').length} /> : null}

      <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 14, gap: 10 }}>
        <RouteSummary from={placeName(t.origin) || 'Start'} to={placeName(t.destination)} />
        <View style={s.row}>
          <Plate number={t.vehicle.number} />
          <Text style={s.small}>
            {leaves(t.departAt)} · {km(t.route.distanceM)}, {mins(t.route.durationS)} · {t.seatsFree} of {t.seatsTotal} seats free
          </Text>
        </View>
        {t.route.source === 'straight-line' ? <Text style={s.small}>Routing server is offline, so the line on the map is a straight-line estimate.</Text> : null}
      </View>
    </MapScreen>
  );
}

function FuelBox({ t, riders }: { t: MyTrip; riders: number }) {
  const done = t.status === 'completed';
  return (
    <View style={[s.between, { backgroundColor: done && riders ? colors.warnSoft : colors.surface, borderRadius: 14, padding: 14 }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.h3}>{done && riders ? `Collect fuel share from ${riders} rider${riders > 1 ? 's' : ''}` : 'Fuel share per rider'}</Text>
        <Text style={s.small}>{done && riders ? `₹${t.fuelShare * riders} in total, by cash or UPI.` : 'Riders pay you directly at the end. Only fuel cost, no profit.'}</Text>
      </View>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink }}>{rupees(t.fuelShare)}</Text>
    </View>
  );
}

function RequestCard({ r, fromStart, onAccept, onDecline, onCode, onRate }: { r: OwnerRequest; fromStart: number; onAccept: () => void; onDecline: () => void; onCode: (c: string) => void; onRate?: (n: number) => void }) {
  const [code, setCode] = useState('');
  const [stars, setStars] = useState(0);
  const name = firstName(r.rider.name);
  return (
    <View style={{ borderWidth: r.status === 'accepted' ? 2 : 1, borderColor: r.status === 'accepted' ? colors.primary : colors.line, borderRadius: 16, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Avatar name={r.rider.name} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.h3}>
            {r.rider.name}
            {r.rider.verified ? <Text style={{ color: colors.primary }}> ✓</Text> : null}
          </Text>
          <Text style={s.small}>{rating(r.rider.ratingAvg, r.rider.ratingCount)}</Text>
          <Text style={s.small}>
            Pickup {r.pickupIsApproximate ? 'about ' : ''}
            {km(fromStart)} from your start{r.pickupIsApproximate ? ' · exact spot after you accept' : ''}
          </Text>
        </View>
        {r.status === 'boarded' ? <Badge text="On board" /> : r.status === 'pending' ? <Badge text="New" tone="warn" /> : null}
      </View>

      {r.status === 'pending' ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="secondary" small title="Decline" onPress={onDecline} style={{ flex: 1 }} />
          <Button small title="Accept" onPress={onAccept} style={{ flex: 2 }} />
        </View>
      ) : null}

      {r.status === 'accepted' ? (
        <View style={{ gap: 12 }}>
          <Text style={[s.small, { textAlign: 'center' }]}>Ask {name} for their 4-digit code</Text>
          <CodeInput value={code} onChange={setCode} />
          <Button title={`Start trip with ${name}`} onPress={() => onCode(code)} disabled={code.length !== 4} />
        </View>
      ) : null}

      {onRate ? (
        <View style={{ gap: 10 }}>
          <Text style={[s.small, { textAlign: 'center' }]}>Rate {name} as a co-traveller</Text>
          <Stars value={stars} onChange={setStars} />
          <Button small title="Submit rating" disabled={!stars} onPress={() => onRate(stars)} />
        </View>
      ) : null}
    </View>
  );
}
