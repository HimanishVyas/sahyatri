import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TripMap } from '../components/TripMap';
import { Avatar, Badge, Button, ErrorText, Field, FloatButton, Segmented, Sheet, colors, floatShadow, s } from '../components/ui';
import type { MyRequest, MyTrip } from '../lib/api';
import { firstName, greeting, leaves, placeName } from '../lib/format';
import { useHere } from '../lib/location';
import { useSession, type Mode } from '../lib/session';
import { usePoll } from '../lib/usePoll';

export default function Index() {
  const { me } = useSession();
  return me ? <Home /> : <SignIn />;
}

/**
 * Until real sign-up (phone OTP + licence/RC/ID + selfie checks) exists,
 * this creates a dev user on the API so the trip flow can be tried end to end.
 */
function SignIn() {
  const { setMe, api } = useSession();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [gender, setGender] = useState<'female' | 'male' | 'other'>('female');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setError(null);
    setBusy(true);
    try {
      const u = await api.devSignUp({ name: name.trim(), phone: phone.replace(/\s/g, ''), gender });
      setMe({ id: u.id, name: u.name, gender: u.gender });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[s.screen, { backgroundColor: colors.primaryDark }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ paddingTop: insets.top + 48, paddingHorizontal: 24, paddingBottom: 32, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.primaryDark, fontWeight: '900', fontSize: 20 }}>S</Text>
            </View>
            <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800' }}>Sahyatri</Text>
          </View>
          <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800', lineHeight: 36, marginTop: 24 }}>Share the ride.{'\n'}Split the fuel.</Text>
          <Text style={{ color: colors.primaryLine, fontSize: 15, lineHeight: 21 }}>Ride with verified people already going your way and share only the fuel cost. Every trip starts with a 4-digit code.</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 16, paddingBottom: insets.bottom + 24 }}>
          <Text style={s.h2}>Get started</Text>
          <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" placeholder="As on your ID" />
          <Field label="Phone number" hint="Never shown to other people." value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <View style={{ gap: 8 }}>
            <Text style={s.label}>Gender</Text>
            <Segmented value={gender} onChange={setGender} options={[{ value: 'female', label: 'Woman' }, { value: 'male', label: 'Man' }, { value: 'other', label: 'Other' }]} />
            <Text style={s.small}>Women can choose women-only rides.</Text>
          </View>
          <ErrorText error={error} />
          <Button title={busy ? 'Signing in…' : 'Continue'} onPress={go} disabled={busy || name.trim().length < 2} />
          <Text style={[s.small, { textAlign: 'center' }]}>Test sign-in. ID and licence checks are coming next.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const LIVE_REQ = ['pending', 'accepted', 'boarded'];

function Home() {
  const { me, setMe, api, plan, setPlan } = useSession();
  const insets = useSafeAreaInsets();
  const here = useHere();
  const [menu, setMenu] = useState(false);
  const mode = plan.mode;

  // Emergency contacts come first: no rides without them.
  useEffect(() => {
    api
      .contacts()
      .then((r) => {
        if (r.contacts.length < r.min) router.replace('/contacts?onboarding=1');
      })
      .catch(() => {});
  }, [api]);

  const { data } = usePoll(async () => {
    const [r, t] = await Promise.all([api.myRequests(), api.myTrips()]);
    return {
      request: r.requests.find((x) => LIVE_REQ.includes(x.status) && !['completed', 'cancelled'].includes(x.trip.status)) ?? null,
      trip: t.trips.find((x) => x.status === 'open' || x.status === 'in_progress') ?? null,
    };
  }, 8000);

  const startPlanning = (m: Mode) => {
    setPlan({ mode: m, from: here ? { ...here, label: 'Current location' } : null, to: null });
    router.push('/plan');
  };

  return (
    <View style={s.screen}>
      <TripMap center={here ?? undefined} pins={here ? [{ at: here, kind: 'pickup' }] : []} padding={{ bottom: 360 }} />

      <View style={{ position: 'absolute', top: insets.top + 12, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
        <FloatButton label="☰" a11y="Menu" onPress={() => setMenu((m) => !m)} />
        <Pressable onPress={() => router.push('/activity')} style={[{ backgroundColor: '#fff', borderRadius: 23, height: 46, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }, floatShadow]} accessibilityRole="button">
          <Text style={{ fontWeight: '700', color: colors.ink }}>Your rides</Text>
          {data?.request || data?.trip ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} /> : null}
        </Pressable>
      </View>

      {menu ? (
        <View style={[{ position: 'absolute', top: insets.top + 66, left: 16, backgroundColor: '#fff', borderRadius: 16, padding: 8, minWidth: 220 }, floatShadow]}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 8 }}>
            <Avatar name={me!.name} size={36} />
            <Text style={s.h3}>{me!.name}</Text>
          </View>
          <MenuItem label="Your rides" onPress={() => (setMenu(false), router.push('/activity'))} />
          <MenuItem label="Emergency contacts" onPress={() => (setMenu(false), router.push('/contacts'))} />
          <MenuItem label="Switch user" onPress={() => (setMenu(false), setMe(null))} />
        </View>
      ) : null}

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
        <Sheet style={{ paddingBottom: insets.bottom + 20 }}>
          <Text style={s.h2}>
            {greeting()}, {firstName(me!.name)}
          </Text>
          <Segmented value={mode} onChange={(m) => setPlan({ ...plan, mode: m })} options={[{ value: 'ride', label: 'Get a ride' }, { value: 'drive', label: 'Offer a ride' }]} />

          <Pressable onPress={() => startPlanning(mode)} style={({ pressed }) => [homeSearch, pressed && { opacity: 0.8 }]} accessibilityRole="search">
            <View style={s.dotDrop} />
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '700', color: colors.ink }}>{mode === 'ride' ? 'Where to?' : 'Where are you driving?'}</Text>
            <Text style={{ fontSize: 22, color: colors.faint }}>›</Text>
          </Pressable>

          {data?.request ? <RequestCard r={data.request} /> : null}
          {data?.trip ? <TripCard t={data.trip} /> : null}
          {!data?.request && !data?.trip ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Trust title="Fair fuel split" text="Only fuel cost, never profit" />
              <Trust title="Verified" text="ID-checked members" />
              <Trust title="Code at pickup" text="Trip starts only then" />
            </View>
          ) : null}
        </Sheet>
      </View>
    </View>
  );
}

const homeSearch = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 16 };

function MenuItem({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ padding: 12, borderRadius: 10 }, pressed && { backgroundColor: colors.surface }]}>
      <Text style={s.body}>{label}</Text>
    </Pressable>
  );
}

function Trust({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.primarySoft, borderRadius: 14, padding: 12, gap: 2 }}>
      <Text style={{ fontWeight: '800', color: colors.primaryDark, fontSize: 13 }}>{title}</Text>
      <Text style={{ color: colors.primary, fontSize: 12 }}>{text}</Text>
    </View>
  );
}

const REQ_TEXT: Record<string, [string, 'warn' | 'primary']> = {
  pending: ['Waiting for reply', 'warn'],
  accepted: ['Accepted', 'primary'],
  boarded: ['On the way', 'primary'],
};

function RequestCard({ r }: { r: MyRequest }) {
  const [label, tone] = REQ_TEXT[r.status] ?? [r.status, 'primary'];
  return (
    <Pressable onPress={() => router.push(`/request/${r.id}`)} style={activeCard} accessibilityRole="button">
      <Avatar name={r.trip.owner.name} />
      <View style={{ flex: 1, gap: 4 }}>
        <Badge text={label} tone={tone} />
        <Text style={s.h3} numberOfLines={1}>
          Ride with {firstName(r.trip.owner.name)} to {placeName(r.trip.destination)}
        </Text>
        <Text style={s.small}>{r.status === 'accepted' ? 'Tap to see your pickup code' : leaves(r.trip.departAt)}</Text>
      </View>
      <Text style={{ fontSize: 22, color: colors.faint }}>›</Text>
    </Pressable>
  );
}

function TripCard({ t }: { t: MyTrip }) {
  const waiting = t.requests.filter((r) => r.status === 'pending').length;
  return (
    <Pressable onPress={() => router.push(`/trip/${t.id}`)} style={activeCard} accessibilityRole="button">
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '800' }}>{t.vehicle.type === 'bike' ? 'B' : 'C'}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Badge text={t.status === 'in_progress' ? 'Trip started' : waiting ? `${waiting} request${waiting > 1 ? 's' : ''} waiting` : 'Ride offered'} tone={waiting ? 'warn' : 'primary'} />
        <Text style={s.h3} numberOfLines={1}>
          Your ride to {placeName(t.destination)}
        </Text>
        <Text style={s.small}>
          {leaves(t.departAt)} · {t.seatsFree} of {t.seatsTotal} seats free
        </Text>
      </View>
      <Text style={{ fontSize: 22, color: colors.faint }}>›</Text>
    </Pressable>
  );
}

const activeCard = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14 };
