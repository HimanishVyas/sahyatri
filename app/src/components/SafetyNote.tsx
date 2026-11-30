import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { SafetyAlert } from '../lib/api';
import { useSession } from '../lib/session';
import { colors, s } from './ui';

/** "Your 3 emergency contacts got your trip details", with the exact message on tap. */
export function SafetyNote({ count, requestId }: { count: number; requestId: string }) {
  const { api } = useSession();
  const [open, setOpen] = useState(false);
  const [alert, setAlert] = useState<SafetyAlert | null>(null);
  const [mode, setMode] = useState('');

  useEffect(() => {
    if (!open || alert) return;
    api
      .alerts()
      .then((r) => {
        setMode(r.smsBackend);
        setAlert(r.alerts.find((a) => a.requestId === requestId && a.kind === 'started') ?? null);
      })
      .catch(() => {});
  }, [open, alert, api, requestId]);

  if (!count) return null;
  return (
    <Pressable onPress={() => setOpen((o) => !o)} style={{ backgroundColor: colors.primarySoft, borderRadius: 14, padding: 14, gap: 8 }} accessibilityRole="button">
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.h3, { color: colors.primaryDark }]}>
            {count} emergency contact{count > 1 ? 's' : ''} alerted
          </Text>
          <Text style={[s.small, { color: colors.primary }]}>{open ? 'This is what they got' : 'They have your trip details and a live link. Tap to see the message.'}</Text>
        </View>
      </View>
      {open && alert ? (
        <View style={{ backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 6 }}>
          <Text style={[s.small, { color: colors.text }]}>{alert.body}</Text>
          {mode === 'log' ? <Text style={[s.small, { color: colors.warn }]}>Test mode: the server logs these messages instead of sending SMS.</Text> : null}
        </View>
      ) : null}
    </Pressable>
  );
}
