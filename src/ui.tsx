import React, { ReactNode } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput,
  TextInputProps, useWindowDimensions, View, ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { touch } from './activity';
import { initials } from './format';
import { colors, radius } from './theme';
import { Role, ROLE_LABEL } from './types';

// ── Text ──
export function Label({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Text style={[s.label, style as any]}>{children}</Text>;
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={s.h1}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: any }) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}

/** Turnip Crew wordmark: spaced light caps + a thin divider. */
export function Wordmark({ light, size = 22 }: { light?: boolean; size?: number }) {
  const c = light ? colors.white : colors.navy;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ color: c, fontSize: size, fontWeight: '300', letterSpacing: size * 0.14 }}>TURNIP</Text>
      <View style={{ width: 1, height: size * 0.9, backgroundColor: light ? 'rgba(255,255,255,0.5)' : colors.border, marginHorizontal: 12 }} />
      <Text style={{ color: light ? 'rgba(255,255,255,0.8)' : colors.teal, fontSize: size * 0.5, letterSpacing: size * 0.1, fontWeight: '400' }}>CREW</Text>
    </View>
  );
}

// ── Layout ──
/** True in a computer browser (wide window): screens switch to their desktop layout. */
export function useDesktop(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 900;
}

export function Screen({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, backgroundColor: colors.bg }}>{children}</View>;
}

export function Header({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack?: () => void; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const desk = useDesktop();
  return (
    <View style={[s.header, { paddingTop: insets.top + 10 }, desk && { paddingHorizontal: 32, paddingTop: 22, paddingBottom: 18, gap: 14 }]}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={desk ? { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 14, marginRight: 4, borderRightWidth: 1, borderRightColor: colors.border } : s.back}>
          <Text style={{ color: colors.teal, fontSize: 26, marginTop: -3 }}>‹</Text>
          {desk ? <Text style={{ color: colors.teal, fontSize: 14, fontWeight: '600' }}>Back</Text> : null}
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[s.headerTitle, desk && { fontSize: 26 }]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[s.headerSub, desk && { fontSize: 13, marginTop: 3 }]} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[s.card, style]}>{children}</View>;
}

/**
 * Scrolling page body. On a computer, pages are centered at a readable width (forms, settings);
 * dashboards and tables pass `full` to use the whole window.
 */
export function Body({ children, pad = true, full, scrollRef }: { children: ReactNode; pad?: boolean; full?: boolean; scrollRef?: React.RefObject<any> }) {
  const desk = useDesktop();
  if (desk) {
    return (
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: pad ? 32 : 0, paddingBottom: 56, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: full ? 1320 : 760, gap: 16 }}>{children}</View>
      </ScrollView>
    );
  }
  return (
    // iOS: the keyboard pushes the content up so inputs near the bottom (thread composer, comments) stay visible.
    <ScrollView ref={scrollRef} contentContainerStyle={{ padding: pad ? 16 : 0, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}>
      {children}
    </ScrollView>
  );
}

// ── Controls ──
type Tone = 'neutral' | 'teal' | 'open' | 'progress' | 'done' | 'navy';
const toneStyle: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: '#EDF1F4', fg: colors.muted },
  teal: { bg: colors.tealSoft, fg: colors.teal },
  open: { bg: colors.openSoft, fg: colors.open },
  progress: { bg: colors.progressSoft, fg: colors.progress },
  done: { bg: colors.doneSoft, fg: colors.done },
  navy: { bg: colors.navy, fg: colors.white },
};

export function Pill({ label, tone = 'neutral', style }: { label: string; tone?: Tone; style?: StyleProp<ViewStyle> }) {
  const t = toneStyle[tone];
  return (
    <View style={[{ backgroundColor: t.bg, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }, style]}>
      <Text style={{ color: t.fg, fontSize: 11, fontWeight: '600', letterSpacing: 0.3 }}>{label}</Text>
    </View>
  );
}

export function RolePill({ role }: { role: Role }) {
  return <Pill label={ROLE_LABEL[role]} tone="teal" />;
}

export function Btn({
  label, onPress, kind = 'primary', disabled, small, style,
}: { label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost'; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const bg = kind === 'primary' ? colors.navy : kind === 'danger' ? colors.open : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? colors.white : colors.navy;
  const border = kind === 'secondary' ? colors.navy : 'transparent';
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        {
          backgroundColor: bg, borderColor: border, borderWidth: 1, borderRadius: radius.sm,
          paddingVertical: small ? 9 : 14, paddingHorizontal: small ? 14 : 20, alignItems: 'center', justifyContent: 'center',
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 11 : 13, letterSpacing: 1.2, textTransform: 'uppercase' }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <TextInput
        placeholderTextColor={colors.faint}
        {...props}
        style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }, error ? { borderColor: colors.open } : null, props.style]}
      />
      {error ? <Text style={{ color: colors.open, fontSize: 12 }}>{error}</Text> : null}
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.segItem, on && { backgroundColor: colors.navy }]}>
            <Text style={{ color: on ? colors.white : colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 }} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && { backgroundColor: colors.navy, borderColor: colors.navy }]}>
      <Text style={{ color: on ? colors.white : colors.navy, fontSize: 12, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

export function Progress({ pct, tone = 'teal' }: { pct: number; tone?: 'teal' | 'done' }) {
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: '#E6ECEF', overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(100, pct)}%`, height: 6, backgroundColor: tone === 'done' || pct === 100 ? colors.done : colors.teal }} />
    </View>
  );
}

export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.teal, fontWeight: '700', fontSize: size * 0.38 }}>{initials(name)}</Text>
    </View>
  );
}

export function Check({ done, locked }: { done: boolean; locked?: boolean }) {
  return (
    <View
      style={{
        width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
        borderColor: done ? colors.done : locked ? colors.border : colors.teal,
        backgroundColor: done ? colors.done : 'transparent',
      }}
    >
      {done ? <Text style={{ color: colors.white, fontSize: 13, fontWeight: '700' }}>✓</Text> : locked ? <Text style={{ color: colors.faint, fontSize: 11 }}>🔒</Text> : null}
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, gap: 6 }}>
      <Text style={{ color: colors.navy, fontSize: 16, fontWeight: '300' }}>{title}</Text>
      {body ? <Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center', maxWidth: 260 }}>{body}</Text> : null}
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const desk = useDesktop();
  if (desk) {
    // Computer: a centered dialog instead of a sheet sliding up from the bottom.
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
            <View style={{ flex: 1, backgroundColor: 'rgba(15,36,56,0.45)' }} />
          </Pressable>
          <View onTouchStart={touch} style={{ width: '100%', maxWidth: 620, maxHeight: '88%', backgroundColor: colors.white, borderRadius: 16, padding: 26, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 30 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ flex: 1, color: colors.navy, fontSize: 22, fontWeight: '300' }} numberOfLines={2}>{title}</Text>
              <Pressable onPress={onClose} hitSlop={12}><Text style={{ color: colors.muted, fontSize: 22 }}>✕</Text></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 4 }}>{children}</ScrollView>
          </View>
        </View>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
          <View style={{ flex: 1, backgroundColor: 'rgba(15,36,56,0.45)' }} />
        </Pressable>
        <View onTouchStart={touch} style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Text style={{ flex: 1, color: colors.navy, fontSize: 18, fontWeight: '300' }} numberOfLines={2}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close"><Text style={{ color: colors.muted, fontSize: 22 }}>✕</Text></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 8 }} automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  label: { color: colors.teal, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  h1: { color: colors.navy, fontSize: 28, fontWeight: '300' },
  muted: { color: colors.muted, fontSize: 13 },
  header: {
    backgroundColor: colors.white, paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: colors.border, gap: 10,
  },
  back: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', marginLeft: -6 },
  headerTitle: { color: colors.navy, fontSize: 20, fontWeight: '300' },
  headerSub: { color: colors.muted, fontSize: 12, marginTop: 1 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 14 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: colors.white,
    paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 12 : 10, fontSize: 15, color: colors.navy,
  },
  seg: { flexDirection: 'row', backgroundColor: '#EAF0F3', borderRadius: radius.sm, padding: 3 },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: 6, alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  sheet: {
    backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 18, maxHeight: '88%',
  },
});

// ── Dropdown (opens a scrollable list) ──
export function Dropdown<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const [open, setOpen] = React.useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Label>{label}</Label>
      <Pressable onPress={() => setOpen(true)} style={[s.input, { flexDirection: 'row', alignItems: 'center' }]}>
        <Text style={{ flex: 1, color: colors.navy, fontSize: 15 }}>{current?.label ?? 'Select'}</Text>
        <Text style={{ color: colors.teal, fontSize: 14 }}>▾</Text>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' }}>
          {options.map((o, i) => (
            <Pressable
              key={o.value}
              onPress={() => { onChange(o.value); setOpen(false); }}
              style={({ pressed }) => ({ padding: 15, flexDirection: 'row', alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, backgroundColor: pressed ? colors.tealSoft : colors.white })}
            >
              <Text style={{ flex: 1, color: colors.navy, fontSize: 16, fontWeight: o.value === value ? '700' : '400' }}>{o.label}</Text>
              {o.value === value ? <Text style={{ color: colors.teal, fontWeight: '700' }}>✓</Text> : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

// ── Calendar date picker (works on phone and web, no native module) ──
export function DatePickerSheet({ visible, onClose, value, onChange }: { visible: boolean; onClose: () => void; value: string; onChange: (iso: string) => void }) {
  const [y0, m0] = value.split('-').map(Number);
  const [view, setView] = React.useState({ y: y0, m: m0 - 1 });
  React.useEffect(() => { if (visible) setView({ y: y0, m: m0 - 1 }); }, [visible]);
  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const iso = (d: number) => `${view.y}-${String(view.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const shift = (n: number) => setView((v) => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const todayIso = (() => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; })();
  return (
    <Sheet visible={visible} onClose={onClose} title="Pick a date">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => shift(-1)} hitSlop={10} style={{ padding: 8 }}><Text style={{ color: colors.teal, fontSize: 24 }}>‹</Text></Pressable>
        <Text style={{ color: colors.navy, fontSize: 17 }}>{new Date(view.y, view.m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text>
        <Pressable onPress={() => shift(1)} hitSlop={10} style={{ padding: 8 }}><Text style={{ color: colors.teal, fontSize: 24 }}>›</Text></Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <View key={i} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 }}><Text style={{ color: colors.faint, fontSize: 11, fontWeight: '700' }}>{d}</Text></View>
        ))}
        {cells.map((d, i) => {
          const sel = d !== null && iso(d) === value;
          const today = d !== null && iso(d) === todayIso;
          return (
            <View key={i} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 }}>
              {d !== null ? (
                <Pressable onPress={() => { onChange(iso(d)); onClose(); }} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? colors.navy : 'transparent', borderWidth: today && !sel ? 1 : 0, borderColor: colors.teal }}>
                  <Text style={{ color: sel ? colors.white : colors.navy, fontSize: 15 }}>{d}</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}
