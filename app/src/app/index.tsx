import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Chips, Field, s } from '../components/ui';
import { useSession } from '../lib/session';

/**
 * Home. Until real sign-up (phone OTP + licence/RC/ID + selfie checks) exists,
 * this creates a dev user on the API so the trip flow can be tried end to end.
 */
export default function Home() {
  const { me, setMe, api } = useSession();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [gender, setGender] = useState<'female' | 'male' | 'other'>('female');
  const [error, setError] = useState<string | null>(null);

  if (!me) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.pad}>
        <Text style={s.h1}>Free rides with people going your way</Text>
        <Text style={s.muted}>No fares, no fuel money. Dev sign-in only: ID checks are not built yet.</Text>
        <Field label="Name" value={name} onChangeText={setName} autoComplete="name" />
        <Field label="Phone (never shown to others)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Text style={s.label}>Gender (used for women-only rides)</Text>
        <Chips value={gender} onChange={setGender} options={[{ value: 'female', label: 'Woman' }, { value: 'male', label: 'Man' }, { value: 'other', label: 'Other' }]} />
        {error ? <Text style={s.error}>{error}</Text> : null}
        <Button
          title="Continue"
          onPress={async () => {
            setError(null);
            try {
              const u = await api.devSignUp({ name: name.trim(), phone: phone.replace(/\s/g, ''), gender });
              setMe({ id: u.id, name: u.name, gender: u.gender });
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        />
      </ScrollView>
    );
  }

  return (
    <View style={[s.screen, s.pad]}>
      <Text style={s.h1}>Hi {me.name}</Text>
      <Button title="Offer a ride" onPress={() => router.push('/post-trip')} />
      <Button title="Find a ride" onPress={() => router.push('/find')} />
      <Button kind="secondary" title="My trips (as owner)" onPress={() => router.push('/my-trips')} />
      <Button kind="secondary" title="My requests (as rider)" onPress={() => router.push('/my-requests')} />
      <Button kind="secondary" title="Switch user" onPress={() => setMe(null)} />
    </View>
  );
}
