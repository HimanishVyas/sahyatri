import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text } from 'react-native';
import { Button, Card, s } from '../components/ui';
import type { MyRequest } from '../lib/api';
import { rating, time } from '../lib/format';
import { useSession } from '../lib/session';

const STATUS: Record<string, string> = {
  pending: 'Waiting for the owner',
  accepted: 'Accepted',
  declined: 'Declined',
  cancelled: 'Cancelled',
  boarded: 'On the way',
};

export default function MyRequests() {
  const { api } = useSession();
  const [requests, setRequests] = useState<MyRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRequests((await api.myRequests()).requests);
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

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {error ? <Text style={s.error}>{error}</Text> : null}
      {requests.length === 0 && !loading ? <Text style={s.muted}>No requests yet. Find a ride first.</Text> : null}
      {requests.map((r) => (
        <Card key={r.id}>
          <Text style={s.h2}>{STATUS[r.status] ?? r.status}</Text>
          <Text style={s.body}>
            {r.trip.owner.name} · {rating(r.trip.owner.ratingAvg, r.trip.owner.ratingCount)}
          </Text>
          <Text style={s.body}>
            {r.trip.vehicle.type === 'bike' ? 'Bike' : 'Car'} {r.trip.vehicle.number} · leaves {time(r.trip.departAt)}
          </Text>
          {r.status === 'accepted' && r.otp ? (
            <>
              <Text style={s.muted}>Check the number plate matches, then tell the owner this code:</Text>
              <Text style={s.otp}>{r.otp}</Text>
            </>
          ) : null}
          {r.status === 'pending' || r.status === 'accepted' ? (
            <Button
              kind="secondary"
              title="Cancel request"
              onPress={async () => {
                await api.cancel(r.id).catch((e: Error) => setError(e.message));
                load();
              }}
            />
          ) : null}
        </Card>
      ))}
    </ScrollView>
  );
}
