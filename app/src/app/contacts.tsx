import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ErrorText, FloatButton, colors, s } from '../components/ui';
import type { Contact } from '../lib/api';
import { useSession } from '../lib/session';

const MIN = 3;
const MAX = 5;
const RELATIONS = ['Parent', 'Partner', 'Sibling', 'Friend'];
const blank = (): Contact => ({ name: '', phone: '+91 ', relation: '' });

/**
 * Emergency contacts: 3 to 5 people who get a message with the trip details whenever
 * you start a trip, and another when it ends. Required before offering or taking rides.
 */
export default function Contacts() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const first = onboarding === '1';
  const { api } = useSession();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Contact[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .contacts()
      .then((r) => setRows([...r.contacts, ...Array.from({ length: Math.max(0, MIN - r.contacts.length) }, blank)]))
      .catch(() => setRows([blank(), blank(), blank()]));
  }, [api]);

  const filled = rows?.filter((r) => r.name.trim() && r.phone.replace(/\D/g, '').length >= 12) ?? [];
  const set = (i: number, patch: Partial<Contact>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.saveContacts(rows!.filter((r) => r.name.trim() || r.phone.replace(/\D/g, '').length > 2).map((r) => ({ ...r, name: r.name.trim() })));
      if (first) router.replace('/');
      else router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[s.screen, { paddingTop: insets.top + 8 }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
        {!first ? <FloatButton label="←" a11y="Back" onPress={() => router.back()} style={{ elevation: 0, backgroundColor: colors.surface }} /> : null}
        <Text style={s.h2}>Emergency contacts</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: colors.primarySoft, borderRadius: 16, padding: 16, gap: 6 }}>
          <Text style={[s.h3, { color: colors.primaryDark }]}>{first ? 'Who should know when you travel?' : 'People who get your trip details'}</Text>
          <Text style={[s.small, { color: colors.primaryDark }]}>
            Add {MIN} to {MAX} people. Every time a trip starts, they get a message with who you're with, the vehicle number, your pickup and drop, and a link to follow the trip. They get another when it ends.
          </Text>
        </View>

        {rows === null ? <ActivityIndicator color={colors.primary} /> : null}
        {rows?.map((r, i) => (
          <View key={i} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14, gap: 10 }}>
            <View style={s.between}>
              <Text style={s.label}>Contact {i + 1}</Text>
              {rows.length > MIN ? (
                <Pressable onPress={() => setRows(rows.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Remove contact ${i + 1}`}>
                  <Text style={{ color: colors.danger, fontWeight: '600' }}>Remove</Text>
                </Pressable>
              ) : null}
            </View>
            <TextInput value={r.name} onChangeText={(t) => set(i, { name: t })} placeholder="Name" placeholderTextColor={colors.faint} style={s.input} accessibilityLabel={`Contact ${i + 1} name`} />
            <TextInput value={r.phone} onChangeText={(t) => set(i, { phone: t })} placeholder="+91 98765 43210" placeholderTextColor={colors.faint} keyboardType="phone-pad" style={s.input} accessibilityLabel={`Contact ${i + 1} phone`} />
            <View style={s.row}>
              {RELATIONS.map((rel) => (
                <Pressable key={rel} onPress={() => set(i, { relation: r.relation === rel ? '' : rel })} style={[s.chip, { paddingVertical: 6 }, r.relation === rel && s.chipOn]}>
                  <Text style={[s.chipText, { fontSize: 13 }, r.relation === rel && { color: '#fff' }]}>{rel}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        {rows && rows.length < MAX ? <Button kind="ghost" small title="+ Add another contact" onPress={() => setRows([...rows, blank()])} /> : null}
        <ErrorText error={error} />
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: insets.bottom + 16, borderTopWidth: 1, borderTopColor: colors.line, gap: 6 }}>
        <Button title={busy ? 'Saving…' : first ? 'Save and continue' : 'Save contacts'} onPress={save} disabled={busy || filled.length < MIN} />
        <Text style={[s.small, { textAlign: 'center' }]}>{filled.length < MIN ? `Add ${MIN - filled.length} more to continue` : 'Your contacts never see your rides unless a trip starts.'}</Text>
      </View>
    </KeyboardAvoidingView>
  );
}
