import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Card, s } from '../components/ui';
import type { MyTrip, OwnerRequest } from '../lib/api';
import { km, rating, time } from '../lib/format';
import { useSession } from '../lib/session';

export default function MyTrips() {
  const { api } = useSession();
  const [trips, setTrips] = useState<MyTrip[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTrips((await api.myTrips()).trips);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    load();
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {error ? <Text style={s.error}>{error}</Text> : null}
      {trips.length === 0 && !loading ? <Text style={s.muted}>You haven't posted a trip yet.</Text> : null}
      {trips.map((t) => (
        <Card key={t.id}>
          <Text style={s.h2}>
            {time(t.departAt)} · {km(t.route.distanceM)}
          </Text>
          <Text style={s.muted}>
            {t.vehicle.number} · {t.seatsFree}/{t.seatsTotal} seats free · {t.status.replace('_', ' ')}
            {t.route.source === 'straight-line' ? ' · routing server offline, straight-line estimate' : ''}
          </Text>
          {t.requests.length === 0 ? <Text style={s.muted}>No requests yet.</Text> : null}
          {t.requests.map((r) => (
            <RequestRow key={r.id} r={r} onAccept={() => act(() => api.accept(r.id))} onDecline={() => act(() => api.decline(r.id))} onOtp={(otp) => act(() => api.verifyOtp(r.id, otp))} />
          ))}
        </Card>
      ))}
    </ScrollView>
  );
}

function RequestRow({ r, onAccept, onDecline, onOtp }: { r: OwnerRequest; onAccept: () => void; onDecline: () => void; onOtp: (otp: string) => void }) {
  const [otp, setOtp] = useState('');
  return (
    <View style={{ gap: 6, paddingTop: 8 }}>
      <Text style={s.body}>
        {r.rider.name} · {rating(r.rider.ratingAvg, r.rider.ratingCount)} · {r.status}
      </Text>
      <Text style={s.muted}>
        Pickup {r.pickupIsApproximate ? 'around' : 'at'} {r.pickup.lat.toFixed(4)}, {r.pickup.lng.toFixed(4)}
      </Text>
      {r.status === 'pending' ? (
        <View style={s.row}>
          <Button title="Accept" onPress={onAccept} />
          <Button kind="secondary" title="Decline" onPress={onDecline} />
        </View>
      ) : null}
      {r.status === 'accepted' ? (
        <View style={{ gap: 6 }}>
          <Text style={s.muted}>At pickup, ask the rider for their 4-digit code. The trip starts only after you enter it.</Text>
          <TextInput style={s.input} value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={4} placeholder="Code" />
          <Button title="Start trip" onPress={() => onOtp(otp)} disabled={otp.length !== 4} />
        </View>
      ) : null}
    </View>
  );
}
