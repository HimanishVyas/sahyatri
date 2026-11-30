import { useRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle } from 'react-native';

/**
 * Sahyatri design system. Deep indigo for trust and calm, warm amber for "waiting",
 * red only for danger. No green anywhere (on purpose: it reads as "taxi app / money").
 */
export const colors = {
  primary: '#3730A3', // indigo 800: buttons, selected states
  primaryDark: '#1E1B4B', // indigo 950: headers, pins, plate text
  primarySoft: '#EEF2FF', // indigo 50: tinted backgrounds
  primaryLine: '#C7D2FE', // indigo 200
  ink: '#0F172A',
  text: '#1E293B',
  muted: '#64748B',
  faint: '#94A3B8',
  line: '#E2E8F0',
  surface: '#F1F5F9',
  bg: '#FFFFFF',
  warn: '#B45309',
  warnSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  route: '#4F46E5',
};

const shadow: ViewStyle =
  Platform.OS === 'web'
    ? ({ boxShadow: '0 -4px 24px rgba(15, 23, 42, 0.12)' } as ViewStyle)
    : { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: -4 }, elevation: 16 };
const floatShadow: ViewStyle =
  Platform.OS === 'web'
    ? ({ boxShadow: '0 2px 12px rgba(15, 23, 42, 0.18)' } as ViewStyle)
    : { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 6 };

type Kind = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({ title, onPress, kind = 'primary', disabled, small, style }: { title: string; onPress: () => void; kind?: Kind; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, small && s.btnSmall, kind !== 'primary' && st[kind], disabled && s.btnDisabled, pressed && { opacity: 0.85 }, style]}
    >
      <Text style={[s.btnText, small && { fontSize: 15 }, kind === 'secondary' && { color: colors.ink }, kind === 'ghost' && { color: colors.primary }, disabled && { color: colors.faint }]}>{title}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  secondary: { backgroundColor: colors.surface },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: colors.danger },
});

export function Field(props: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{props.label}</Text>
      <TextInput placeholderTextColor={colors.faint} {...props} style={[s.input, props.style]} />
      {props.hint ? <Text style={s.small}>{props.hint}</Text> : null}
    </View>
  );
}

/** Pill-shaped segmented control, like the ride type picker in ride-hailing apps. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.segItem, on && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[s.segText, on && { color: colors.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chips<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={s.row}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.chip, on && s.chipOn]} accessibilityState={{ selected: on }}>
            <Text style={[s.chipText, on && { color: '#fff' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ value, onChange, label, hint }: { value: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={s.toggleRow} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <View style={{ flex: 1 }}>
        <Text style={s.body}>{label}</Text>
        {hint ? <Text style={s.small}>{hint}</Text> : null}
      </View>
      <View style={[s.track, value && { backgroundColor: colors.primary }]}>
        <View style={[s.knob, value && { transform: [{ translateX: 18 }] }]} />
      </View>
    </Pressable>
  );
}

export function Card({ children, style, onPress, selected }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; selected?: boolean }) {
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [s.card, selected && s.cardOn, pressed && { opacity: 0.9 }, style]} accessibilityState={{ selected }}>
        {children}
      </Pressable>
    );
  return <View style={[s.card, style]}>{children}</View>;
}

/** Rounded sheet that sits over the map at the bottom of the screen. */
export function Sheet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.sheet, shadow, style]}>
      <View style={s.handle} />
      {children}
    </View>
  );
}

/** Round floating button over the map (back, menu). */
export function FloatButton({ label, onPress, style, a11y }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle>; a11y: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={[s.fab, floatShadow, style]}>
      <Text style={s.fabText}>{label}</Text>
    </Pressable>
  );
}

export function Avatar({ name, size = 44, tint = colors.primarySoft }: { name: string; size?: number; tint?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.primary, fontWeight: '700', fontSize: size * 0.38 }}>{initials || '?'}</Text>
    </View>
  );
}

/** Indian private number plate: white, black text, so riders recognise what to look for. */
export function Plate({ number, big }: { number: string; big?: boolean }) {
  const pretty = number.replace(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/, '$1 $2 $3 $4').replace(/\s+/g, ' ');
  return (
    <View style={[s.plate, big && { paddingHorizontal: 14, paddingVertical: 6 }]}>
      <Text style={[s.plateText, big && { fontSize: 20 }]}>{pretty}</Text>
    </View>
  );
}

export function Badge({ text, tone = 'primary' }: { text: string; tone?: 'primary' | 'warn' | 'danger' | 'neutral' }) {
  const bg = { primary: colors.primarySoft, warn: colors.warnSoft, danger: colors.dangerSoft, neutral: colors.surface }[tone];
  const fg = { primary: colors.primary, warn: colors.warn, danger: colors.danger, neutral: colors.muted }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

/** Pickup dot / drop square column, as in ride-hailing route cards. */
export function RouteDots() {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 6, width: 16 }}>
      <View style={s.dotPickup} />
      <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: colors.line, marginVertical: 3 }} />
      <View style={s.dotDrop} />
    </View>
  );
}

export function RouteSummary({ from, to }: { from: string; to: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <RouteDots />
      <View style={{ flex: 1, justifyContent: 'space-between', gap: 12 }}>
        <Text style={s.body} numberOfLines={1}>{from}</Text>
        <Text style={s.body} numberOfLines={1}>{to}</Text>
      </View>
    </View>
  );
}

export type Step = { label: string; done: boolean; active?: boolean };

/** Horizontal progress: Requested → Accepted → Code at pickup → On trip. */
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {steps.map((st, i) => (
        <View key={st.label} style={{ flex: 1, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
            <View style={{ flex: 1, height: 3, backgroundColor: i === 0 ? 'transparent' : steps[i - 1]!.done ? colors.primary : colors.line }} />
            <View style={[s.stepDot, st.done && { backgroundColor: colors.primary, borderColor: colors.primary }, st.active && { borderColor: colors.primary, borderWidth: 3 }]}>
              {st.done ? <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>✓</Text> : null}
            </View>
            <View style={{ flex: 1, height: 3, backgroundColor: i === steps.length - 1 ? 'transparent' : st.done ? colors.primary : colors.line }} />
          </View>
          <Text style={[s.stepLabel, (st.done || st.active) && { color: colors.ink, fontWeight: '600' }]} numberOfLines={2}>
            {st.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Four big digit boxes showing the pickup code. */
export function CodeBoxes({ code }: { code: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center' }} accessibilityLabel={`Pickup code ${code.split('').join(' ')}`}>
      {code.split('').map((d, i) => (
        <View key={i} style={s.codeBox}>
          <Text style={s.codeDigit}>{d}</Text>
        </View>
      ))}
    </View>
  );
}

/** Four boxes the owner types the rider's code into. */
export function CodeInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const ref = useRef<TextInputInstance>(null);
  return (
    <Pressable onPress={() => ref.current?.focus()} style={{ flexDirection: 'row', gap: 10, justifyContent: 'center' }}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[s.codeBox, { backgroundColor: '#fff', borderWidth: 2, borderColor: i === value.length ? colors.primary : colors.line }]}>
          <Text style={s.codeDigit}>{value[i] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
        autoFocus={autoFocus}
        accessibilityLabel="Rider's 4-digit code"
        style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%' }}
      />
    </Pressable>
  );
}

/** Tap 1-5 stars. */
export function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} hitSlop={6}>
          <Text style={{ fontSize: 34, color: n <= value ? colors.primary : colors.line }}>★</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.line, marginVertical: 4 }} />;
}

export function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <View style={{ backgroundColor: colors.dangerSoft, borderRadius: 10, padding: 10 }}>
      <Text style={{ color: colors.danger, fontSize: 14 }}>{error}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 20, gap: 14 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  h2: { fontSize: 20, fontWeight: '700', color: colors.ink },
  h3: { fontSize: 16, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  small: { fontSize: 12, color: colors.muted },
  label: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  input: { backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: colors.ink },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  chip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.primaryDark },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  seg: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 999, padding: 4 },
  segItem: { flex: 1, paddingVertical: 10, borderRadius: 999, alignItems: 'center' },
  segOn: { backgroundColor: '#fff', ...floatShadow },
  segText: { fontSize: 15, fontWeight: '700', color: colors.muted },
  btn: { backgroundColor: colors.primary, minHeight: 54, paddingHorizontal: 20, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { minHeight: 42, borderRadius: 12, paddingHorizontal: 16 },
  btnDisabled: { backgroundColor: colors.line },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 17 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14, gap: 8 },
  cardOn: { borderColor: colors.primary, borderWidth: 2, backgroundColor: '#FAFAFF' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20, gap: 14 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, alignSelf: 'center', marginBottom: 4 },
  fab: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  fabText: { fontSize: 22, color: colors.ink, fontWeight: '600', marginTop: -2 },
  plate: { borderWidth: 2, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: '#fff', alignSelf: 'flex-start' },
  plateText: { fontWeight: '800', color: colors.ink, fontSize: 14, letterSpacing: 1 },
  dotPickup: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: colors.primary, backgroundColor: '#fff' },
  dotDrop: { width: 12, height: 12, backgroundColor: colors.primaryDark },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  stepLabel: { fontSize: 11, color: colors.muted, textAlign: 'center', marginTop: 6, paddingHorizontal: 2 },
  codeBox: { width: 60, height: 70, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  codeDigit: { fontSize: 34, fontWeight: '800', color: colors.primaryDark },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  track: { width: 46, height: 28, borderRadius: 14, backgroundColor: colors.line, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
});

export { floatShadow };
