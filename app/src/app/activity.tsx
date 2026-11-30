import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Badge, ErrorText, FloatButton, Segmented, colors, s } from '../components/ui';
import { firstName, placeName, time } from '../lib/format';
import { useSession } from '../lib/session';
import { usePoll } from '../lib/usePoll';

const REQ: Record<string, [string, 'primary' | 'warn' | 'neutral' | 'danger']> = {
  pending: ['Waiting', 'warn'],
  accepted: ['Accepted', 'primary'],
  boarded: ['On board', 'primary'],
  declined: ['Declined', 'neutral'],
  cancelled: ['Cancelled', 'neutral'],
};
const TRIP: Record<string, [string, 'primary' | 'warn' | 'neutral']> = {
  open: ['Offered', 'primary'],
  in_progress: ['In progress', 'primary'],
  completed: ['Completed', 'neutral'],
  cancelled: ['Cancelled', 'neutral'],
};

/** History: rides you asked to join, and rides you offered. */
export default function Activity() {
  const { api } = useSession();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'ride' | 'drive'>('ride');
  const { data, error } = usePoll(async () => {
    const [r, t] = await Promise.all([api.myRequests(), api.myTrips()]);
    return { requests: r.requests, trips: t.trips };
  }, 8000);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
        <FloatButton label="←" a11y="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ elevation: 0, backgroundColor: colors.surface }} />
        <Text style={s.h2}>Your rides</Text>
      </View>
      <View style={{ padding: 16 }}>
        <Segmented value={tab} onChange={setTab} options={[{ value: 'ride', label: 'Rides taken' }, { value: 'drive', label: 'Rides offered' }]} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: insets.bottom + 24 }}>
        <ErrorText error={error} />
        {tab === 'ride'
          ? data?.requests.map((r) => {
              const [label, tone] = REQ[r.trip.status === 'completed' && r.status === 'boarded' ? 'done' : r.status] ?? ['Completed', 'neutral'];
              return (
                <Item key={r.id} onPress={() => router.push(`/request/${r.id}`)} left={<Avatar name={r.trip.owner.name} />} title={`To ${placeName(r.trip.destination)}`} sub={`With ${firstName(r.trip.owner.name)} · ${time(r.trip.departAt)}`} badge={<Badge text={label} tone={tone} />} />
              );
            })
          : data?.trips.map((t) => {
              const [label, tone] = TRIP[t.status] ?? [t.status, 'neutral'];
              const waiting = t.requests.filter((r) => r.status === 'pending').length;
              return (
                <Item
                  key={t.id}
                  onPress={() => router.push(`/trip/${t.id}`)}
                  left={
                    <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: '#fff', fontWeight: '800' }}>{t.vehicle.type === 'bike' ? 'B' : 'C'}</Text>
                    </View>
                  }
                  title={`To ${placeName(t.destination)}`}
                  sub={`${time(t.departAt)} · ${t.seatsTotal - t.seatsFree} of ${t.seatsTotal} seats taken`}
                  badge={<Badge text={waiting && t.status === 'open' ? `${waiting} waiting` : label} tone={waiting && t.status === 'open' ? 'warn' : tone} />}
                />
              );
            })}
        {data && (tab === 'ride' ? data.requests : data.trips).length === 0 ? (
          <View style={{ alignItems: 'center', padding: 32, gap: 6 }}>
            <Text style={s.h3}>{tab === 'ride' ? 'No rides yet' : 'No rides offered yet'}</Text>
            <Text style={[s.muted, { textAlign: 'center' }]}>{tab === 'ride' ? 'Search "Where to?" on the home screen to find one.' : 'Switch to "Offer a ride" on the home screen.'}</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Item({ left, title, sub, badge, onPress }: { left: ReactNode; title: string; sub: string; badge: ReactNode; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14 }, pressed && { backgroundColor: colors.surface }]}>
      {left}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.h3} numberOfLines={1}>
          {title}
        </Text>
        <Text style={s.small} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {badge}
    </Pressable>
  );
}
