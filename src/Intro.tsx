import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { colors } from './theme';
import { Wordmark } from './ui';

/**
 * Opening animation (~6.5s, skippable):
 *  1. Chaos: keys, paint, texts, punch lists swirling around a move-out / move-in.
 *  2. Everything collapses into one place.
 *  3. Order: one unit, one checklist, proof at every step.
 *  4. Wordmark, then hand off to the app.
 */

const native = Platform.OS !== 'web';

const CHAOS: { label: string; x: number; y: number; r: number; tone: 'red' | 'amber' | 'navy' }[] = [
  { label: '🔑 Who has the keys?', x: 0.06, y: 0.16, r: -8, tone: 'red' },
  { label: '🎨 Paint: which color?', x: 0.5, y: 0.1, r: 6, tone: 'amber' },
  { label: '💬 Is 4B ready yet??', x: 0.1, y: 0.33, r: 4, tone: 'navy' },
  { label: '🔧 Leak under sink', x: 0.52, y: 0.28, r: -5, tone: 'red' },
  { label: '📋 Punch list (v3 final)', x: 0.04, y: 0.5, r: -3, tone: 'amber' },
  { label: '📸 Photos? Anyone?', x: 0.5, y: 0.46, r: 7, tone: 'navy' },
  { label: '🧹 Cleaners Tue or Wed?', x: 0.12, y: 0.66, r: 5, tone: 'amber' },
  { label: '📅 Move-in Friday!', x: 0.54, y: 0.62, r: -7, tone: 'red' },
  { label: '🅿️ Parking tag?', x: 0.3, y: 0.8, r: 3, tone: 'navy' },
];

const STEPS = ['Notice & scheduling', 'Move-out inspection', 'Make-ready', 'Final QA'];

const toneStyle = (t: 'red' | 'amber' | 'navy') =>
  t === 'red'
    ? { bg: colors.openSoft, fg: colors.open }
    : t === 'amber'
      ? { bg: colors.progressSoft, fg: colors.progress }
      : { bg: '#E8EEF3', fg: colors.navy };

export function Intro({ onDone }: { onDone: () => void }) {
  const [size, setSize] = useState({ w: 375, h: 700 });
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };

  // Per-chip values: appear, jitter, collapse.
  const chips = useMemo(() => CHAOS.map(() => ({ in: new Animated.Value(0), jig: new Animated.Value(0) })), []);
  const collapse = useRef(new Animated.Value(0)).current; // 0 = scattered, 1 = gathered & gone
  const chaosCaption = useRef(new Animated.Value(0)).current;
  const card = useRef(new Animated.Value(0)).current;
  const checks = useMemo(() => STEPS.map(() => new Animated.Value(0)), []);
  const orderCaption = useRef(new Animated.Value(0)).current;
  const brand = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const t = (v: Animated.Value, toValue: number, duration: number, delay = 0, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(v, { toValue, duration, delay, easing, useNativeDriver: native });

    // Constant nervous jitter while the chaos is on screen.
    const jitters = chips.map((c, i) =>
      Animated.loop(
        Animated.sequence([
          t(c.jig, 1, 180 + (i % 3) * 60, 0, Easing.inOut(Easing.quad)),
          t(c.jig, -1, 220 + (i % 4) * 50, 0, Easing.inOut(Easing.quad)),
        ]),
      ),
    );
    jitters.forEach((j) => j.start());

    const seq = Animated.sequence([
      Animated.parallel([
        t(chaosCaption, 1, 400),
        Animated.stagger(140, chips.map((c) => t(c.in, 1, 320, 0, Easing.out(Easing.back(1.8))))),
      ]),
      Animated.delay(900),
      Animated.parallel([t(collapse, 1, 650, 0, Easing.in(Easing.cubic)), t(chaosCaption, 0, 300)]),
      Animated.parallel([t(card, 1, 450), t(orderCaption, 1, 450, 150)]),
      Animated.stagger(260, checks.map((c) => t(c, 1, 260, 0, Easing.out(Easing.back(2))))),
      Animated.delay(700),
      Animated.parallel([t(card, 0, 350), t(orderCaption, 0, 300), t(brand, 1, 500, 200)]),
      Animated.delay(1000),
    ]);
    seq.start(({ finished }) => { if (finished) finish(); });
    return () => { seq.stop(); jitters.forEach((j) => j.stop()); };
  }, []);

  const { w, h } = size;
  const cx = w / 2;
  const cy = h * 0.42;

  return (
    <View
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={{ flex: 1, backgroundColor: colors.navyDeep, overflow: 'hidden' }}
    >
      {/* 1. Chaos */}
      <Animated.Text
        style={{ position: 'absolute', top: h * 0.05, left: 24, right: 24, color: 'rgba(255,255,255,0.85)', fontSize: 15, letterSpacing: 0.3, opacity: chaosCaption }}
      >
        Every move-out. Every move-in.{'\n'}
        <Text style={{ color: '#F2A39B', fontWeight: '600' }}>Keys, paint, texts, punch lists…</Text>
      </Animated.Text>

      {CHAOS.map((c, i) => {
        const tone = toneStyle(c.tone);
        const x0 = c.x * w;
        const y0 = c.y * h + h * 0.06;
        const a = chips[i];
        return (
          <Animated.View
            key={c.label}
            style={{
              position: 'absolute',
              left: x0,
              top: y0,
              backgroundColor: tone.bg,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 7,
              opacity: Animated.multiply(a.in, collapse.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 0.6, 0] })),
              transform: [
                { translateX: collapse.interpolate({ inputRange: [0, 1], outputRange: [0, cx - x0 - 60] }) },
                { translateY: collapse.interpolate({ inputRange: [0, 1], outputRange: [0, cy - y0] }) },
                { translateX: a.jig.interpolate({ inputRange: [-1, 1], outputRange: [-3, 3] }) },
                { rotate: a.jig.interpolate({ inputRange: [-1, 1], outputRange: [`${c.r - 3}deg`, `${c.r + 3}deg`] }) },
                { scale: Animated.multiply(a.in, collapse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] })) },
              ],
            }}
          >
            <Text style={{ color: tone.fg, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>{c.label}</Text>
          </Animated.View>
        );
      })}

      {/* 2–3. Order */}
      <Animated.View
        style={{
          position: 'absolute',
          left: 28,
          right: 28,
          top: cy - 130,
          backgroundColor: colors.white,
          borderRadius: 16,
          padding: 18,
          gap: 12,
          opacity: card,
          transform: [{ scale: card.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: colors.navy, fontSize: 18, fontWeight: '600' }}>Unit C-437</Text>
          <Text style={{ color: colors.teal, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 }}>MOVE-OUT</Text>
        </View>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View
                style={{
                  position: 'absolute', width: 24, height: 24, borderRadius: 12, backgroundColor: colors.done,
                  alignItems: 'center', justifyContent: 'center',
                  opacity: checks[i], transform: [{ scale: checks[i] }],
                }}
              >
                <Text style={{ color: colors.white, fontSize: 14, fontWeight: '800' }}>✓</Text>
              </Animated.View>
            </View>
            <Text style={{ color: colors.navy, fontSize: 15, flex: 1 }}>{s}</Text>
            <Animated.Text style={{ color: colors.faint, fontSize: 12, opacity: checks[i] }}>📸 proof</Animated.Text>
          </View>
        ))}
      </Animated.View>

      <Animated.Text
        style={{
          position: 'absolute', top: cy + 150, left: 24, right: 24, textAlign: 'center',
          color: colors.white, fontSize: 17, lineHeight: 24, opacity: orderCaption,
          transform: [{ translateY: orderCaption.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        }}
      >
        One unit. One checklist.{'\n'}
        <Text style={{ color: '#8FD0DC' }}>Proof at every step.</Text>
      </Animated.Text>

      {/* 4. Brand */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', left: 0, right: 0, top: cy - 40, alignItems: 'center', gap: 14, opacity: brand,
          transform: [{ scale: brand.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
        }}
      >
        <Wordmark light size={24} />
        <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14 }}>Unit turns, simplified.</Text>
      </Animated.View>

      <Pressable
        onPress={finish}
        hitSlop={12}
        style={{ position: 'absolute', bottom: 34, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }}
      >
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, letterSpacing: 1.5, fontWeight: '600' }}>SKIP</Text>
      </Pressable>
    </View>
  );
}
