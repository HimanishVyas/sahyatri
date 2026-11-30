import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import { MapScreen } from '../../components/MapScreen';
import { SafetyNote } from '../../components/SafetyNote';
import { Avatar, Button, CodeBoxes, ErrorText, Plate, Stars, Steps, colors, s, type Step } from '../../components/ui';
import type { MyRequest } from '../../lib/api';
import { firstName, leaves, placeName, rating, rupees } from '../../lib/format';
import { useSession } from '../../lib/session';
import { usePoll } from '../../lib/usePoll';

function stepsFor(r: MyRequest): Step[] {
  const p = r.trip.status === 'completed' && r.status === 'boarded' ? 4 : ({ pending: 1, accepted: 2, boarded: 3 } as Record<string, number>)[r.status] ?? 0;
  return ['Requested', 'Accepted', 'Code at pickup', 'On trip'].map((label, i) => ({ label, done: i < p, active: i === p }));
}

/** Rider: follow your request from "waiting" to "accepted, here's your code" to "on the way". */
export default function RequestStatus() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useSession();
  const [stars, setStars] = useState(0);
  const [rateError, setRateError] = useState<string | null>(null);
  const { data: r, error, refresh } = usePoll(async () => (await api.myRequests()).requests.find((x) => x.id === id) ?? null);

  if (!r) return <View style={[s.screen, { alignItems: 'center', justifyContent: 'center' }]}>{error ? <ErrorText error={error} /> : <ActivityIndicator color={colors.primary} />}</View>;

  const owner = firstName(r.trip.owner.name);
  const done = r.trip.status === 'completed' && r.status === 'boarded';
  const ended = r.status === 'declined' || r.status === 'cancelled';
  const head = done
    ? ['You have arrived', `Hope the ride went well. Thank ${owner}!`]
    : {
        pending: [`Waiting for ${owner} to accept`, 'Usually takes a few minutes. You can cancel any time.'],
        accepted: [`${owner} accepted your request`, 'Go to your pickup point. Your code is below.'],
        boarded: ["You're on your way", `Riding with ${owner} to ${placeName(r.trip.destination)}.`],
        declined: [`${owner} can't take you this time`, 'Try another ride going your way.'],
        cancelled: ['Request cancelled', 'This ride is no longer booked.'],
      }[r.status] ?? [r.status, ''];

  const cancel = async () => {
    await api.cancel(r.id).catch(() => {});
    refresh();
  };

  return (
    <MapScreen
      map={{
        pins: [
          { at: r.pickup, kind: 'pickup', label: 'Your pickup' },
          { at: r.trip.destination, kind: 'drop', label: placeName(r.trip.destination) },
        ],
        route: r.trip.route?.geometry,
      }}
      footer={
        ended || done ? (
          <Button title={ended ? 'Find another ride' : 'Done'} onPress={() => router.replace(ended ? '/rides' : '/')} />
        ) : r.status === 'boarded' ? (
          <Button kind="danger" title="SOS · Call 112" onPress={() => Linking.openURL('tel:112')} />
        ) : (
          <Button kind="secondary" title="Cancel request" onPress={cancel} />
        )
      }
    >
      {!ended ? <Steps steps={stepsFor(r)} /> : null}
      <View style={{ gap: 4 }}>
        <Text style={s.h2}>{head[0]}</Text>
        <Text style={s.muted}>{head[1]}</Text>
      </View>

      {r.status === 'accepted' && r.otp ? (
        <View style={{ backgroundColor: colors.primarySoft, borderRadius: 18, padding: 16, gap: 12 }}>
          <Text style={[s.label, { textAlign: 'center', color: colors.primary }]}>YOUR PICKUP CODE</Text>
          <CodeBoxes code={r.otp} />
          <Text style={[s.small, { textAlign: 'center', color: colors.primaryDark }]}>
            1. Check the number plate matches. 2. Then tell {owner} this code. The trip starts only after {owner} enters it.
          </Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14 }}>
        <Avatar name={r.trip.owner.name} size={52} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.h3}>
            {r.trip.owner.name}
            {r.trip.owner.verified ? <Text style={{ color: colors.primary }}> ✓</Text> : null}
          </Text>
          <Text style={s.small}>{rating(r.trip.owner.ratingAvg, r.trip.owner.ratingCount)}</Text>
          <View style={[s.row, { marginTop: 4 }]}>
            <Plate number={r.trip.vehicle.number} big={r.status === 'accepted'} />
            <Text style={s.small}>
              {r.trip.vehicle.type === 'bike' ? 'Bike' : 'Car'}
              {r.trip.vehicle.model ? ` · ${r.trip.vehicle.model}` : ''}
              {r.status === 'pending' ? ` · ${leaves(r.trip.departAt)}` : ''}
            </Text>
          </View>
        </View>
      </View>

      {r.status === 'boarded' ? <SafetyNote count={r.contactsAlerted} requestId={r.id} /> : null}

      {r.trip.fuelShare > 0 && !ended ? (
        <View style={[s.between, { backgroundColor: done ? colors.warnSoft : colors.surface, borderRadius: 14, padding: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.h3}>{done ? `Pay ${owner} your fuel share` : 'Your fuel share'}</Text>
            <Text style={s.small}>{done ? 'Cash or UPI, directly to them. Sahyatri takes nothing.' : `Paid to ${owner} directly at the end. Only fuel cost, no profit.`}</Text>
          </View>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink }}>{rupees(r.trip.fuelShare)}</Text>
        </View>
      ) : null}

      {done && !r.rated ? (
        <View style={{ backgroundColor: colors.primarySoft, borderRadius: 18, padding: 16, gap: 12 }}>
          <Text style={[s.h3, { textAlign: 'center' }]}>How was your ride with {owner}?</Text>
          <Stars value={stars} onChange={setStars} />
          <Button
            small
            title="Submit rating"
            disabled={!stars}
            onPress={() =>
              api
                .rate(r.id, stars)
                .then(refresh)
                .catch((e: Error) => setRateError(e.message))
            }
          />
          <ErrorText error={rateError} />
        </View>
      ) : null}
      {done && r.rated ? <Text style={[s.muted, { textAlign: 'center' }]}>Thanks for rating {owner}.</Text> : null}

      {r.status === 'accepted' ? <Button kind="ghost" small title="Emergency? Call 112" onPress={() => Linking.openURL('tel:112')} /> : null}
      <ErrorText error={error} />
    </MapScreen>
  );
}
