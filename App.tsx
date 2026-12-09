import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { lastActivity, touch } from './src/activity';
import { loadSession } from './src/secure';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { TourCard } from './src/Tour';
import { Intro } from './src/Intro';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ViewerProvider } from './src/media';
import { HomeScreen } from './src/screens/HomeScreen';
import { InboxScreen } from './src/screens/InboxScreen';
import { IssueScreen, NewIssueScreen } from './src/screens/IssueScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { NewTurnScreen } from './src/screens/NewTurnScreen';
import { ProofRulesScreen, ReportSettingsScreen, SecurityScreen, IntegrationsScreen } from './src/screens/SettingsScreens';
import { ReportScreen } from './src/screens/ReportScreen';
import { AddMemberScreen, InviteSentScreen, NewPasswordScreen, PasswordScreen, TeamScreen } from './src/screens/TeamScreens';
import { TurnScreen } from './src/screens/TurnScreen';
import { TurnsScreen } from './src/screens/TurnsScreen';
import { WorkflowScreen } from './src/screens/WorkflowScreen';
import { StoreProvider, useStore } from './src/store';
import { colors } from './src/theme';
import { Nav, ROLE_LABEL, Route, Tab } from './src/types';
import { Wordmark } from './src/ui';

// react-native-web's Alert.alert does nothing; map it to the browser's dialogs so confirmations work on web.
if (Platform.OS === 'web') {
  (Alert as any).alert = (title: string, msg?: string, buttons?: { text?: string; style?: string; onPress?: () => void }[]) => {
    const text = [title, msg].filter(Boolean).join('\n\n');
    const go = (buttons ?? []).find((b) => b.style !== 'cancel');
    try {
      if ((buttons?.length ?? 0) > 1) { if (window.confirm(text)) go?.onPress?.(); }
      else { window.alert(text); buttons?.[0]?.onPress?.(); }
    } catch {}
  };
}

const TABS: { key: Tab; label: string; glyph: string }[] = [
  { key: 'home', label: 'Today', glyph: '◉' },
  { key: 'turns', label: 'Units', glyph: '▦' },
  { key: 'inbox', label: 'Inbox', glyph: '✉' },
  { key: 'more', label: 'More', glyph: '≡' },
];

const isWeb = Platform.OS === 'web';

/** Phones (and narrow browser windows) get the app in a phone-width column. */
function Column({ children }: { children: React.ReactNode }) {
  if (!isWeb) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: '#0F2438', alignItems: 'center' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 480, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

function Shell() {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = isWeb && width >= 900; // desktop browser: sidebar + wide content
  const [tab, setTab] = useState<Tab>('home');
  const [stack, setStack] = useState<Route[]>([]);
  const [tour, setTour] = useState<number | null>(null);
  const [intro, setIntro] = useState(true);
  const tourOffered = React.useRef(false);
  const lockMin = store.data.settings.security.autoLockMinutes;

  // Auto-lock after N minutes without a touch; the 12-hour session limit is checked here too.
  useEffect(() => {
    if (!store.me) return;
    let n = 0;
    const iv = setInterval(async () => {
      if (lockMin && Date.now() - lastActivity() > lockMin * 60_000) { store.lockNow(`Locked after ${lockMin} minutes of inactivity.`); return; }
      if (++n % 4 === 0 && !(await loadSession())) store.lockNow('Your session expired.');
    }, 15_000);
    return () => clearInterval(iv);
  }, [store.me, lockMin]);

  // Web: mouse and keyboard count as activity for auto-lock (touch events don't fire on a desktop).
  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return;
    const bump = () => touch();
    const evs = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, bump));
  }, []);

  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);

  // Web: keep the browser's Back button in step with in-app navigation. Each pushed screen is a
  // history entry carrying its depth, so Back (and Forward, as far as it can) land on the right screen.
  const histDepth = React.useRef(0);
  const suppress = React.useRef(0);
  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return;
    window.history.replaceState({ d: 0 }, '');
    const onPop = (e: PopStateEvent) => {
      if (suppress.current > 0) { suppress.current--; return; }
      const d = typeof e.state?.d === 'number' ? e.state.d : 0;
      histDepth.current = d;
      setStack((s) => (s.length > d ? s.slice(0, d) : s));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return;
    while (histDepth.current < stack.length) { window.history.pushState({ d: histDepth.current + 1 }, ''); histDepth.current++; }
    if (stack.length < histDepth.current) {
      suppress.current++;
      window.history.go(stack.length - histDepth.current);
      histDepth.current = stack.length;
    }
  }, [stack.length]);
  const nav: Nav = {
    push: (r) => setStack((s) => [...s, r]),
    pop,
    goTab: (t) => { setStack([]); setTab(t); },
    // The tour walks through the demo units, so it is only offered when they exist.
    startTour: store.data.turns.some((t) => t.id === 't_c437') ? () => { setStack([]); setTab('home'); setTour(0); } : undefined,
  };

  // Android hardware back button.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) { pop(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, pop]);

  // Reset navigation on sign-out; offer the guided tour once per device to the demo account (replay from More).
  useEffect(() => {
    if (!store.me) { setStack([]); setTab('home'); setTour(null); tourOffered.current = false; return; }
    const demo = store.me.id === 'u_demo' || store.me.email === 'ariff.mclaren@unitturn.test';
    if (!demo || !store.data.turns.some((t) => t.id === 't_c437') || tourOffered.current) return;
    tourOffered.current = true;
    const key = 'unitturn.tour.seen.' + store.me.id;
    AsyncStorage.getItem(key).then((seen) => { if (!seen) { setTour(0); AsyncStorage.setItem(key, '1').catch(() => {}); } }).catch(() => setTour(0));
  }, [store.me, store.data.turns.length]);

  // Web: a page refresh with a live session goes straight to the app (the intro is for first visits).
  useEffect(() => { if (isWeb && store.ready && store.me) setIntro(false); }, [store.ready]);

  if (!store.ready) {
    return (
      <Column>
        <StatusBar style="light" />
        <View style={{ flex: 1, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
          <Wordmark light size={26} />
          <ActivityIndicator color="#fff" />
        </View>
      </Column>
    );
  }
  if (intro && !(isWeb && store.me)) return <><StatusBar style="light" />{wide ? <Intro onDone={() => setIntro(false)} /> : <Column><Intro onDone={() => setIntro(false)} /></Column>}</>;
  if (store.recovery) return <Column><NewPasswordScreen /></Column>;
  if (!store.me) {
    touch();
    if (wide) {
      // Computer: brand panel on the left, sign-in form on the right.
      return (
        <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
          <StatusBar style="light" />
          <View style={{ flex: 1, backgroundColor: colors.navy, padding: 64, justifyContent: 'space-between' }}>
            <Wordmark light size={26} />
            <View style={{ gap: 22, maxWidth: 560 }}>
              <Text style={{ color: '#fff', fontSize: 40, fontWeight: '300', lineHeight: 50 }}>Every move-in and move-out, documented from start to finish.</Text>
              {['One checklist per unit, with an owner for every task', 'Photo and video proof, issues fixed and verified', 'A shared thread and a permanent audit trail'].map((t) => (
                <View key={t} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.teal }} />
                  <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 16 }}>{t}</Text>
                </View>
              ))}
            </View>
            <Text style={{ color: colors.teal, fontSize: 12, letterSpacing: 2.2, fontWeight: '700' }}>TEAM PORTAL</Text>
          </View>
          <View style={{ width: 560 }}><LoginScreen /></View>
        </View>
      );
    }
    return <Column><StatusBar style="light" /><LoginScreen /></Column>;
  }

  const top = stack[stack.length - 1];
  const unreadTotal = store.data.turns.reduce((n, t) => n + store.unread(t.id), 0);

  const renderRoute = (r: Route) => {
    switch (r.name) {
      case 'turn': return <TurnScreen key={r.id + (r.tab ?? '')} id={r.id} initialTab={r.tab} nav={nav} />;
      case 'issue': return <IssueScreen turnId={r.turnId} issueId={r.issueId} nav={nav} />;
      case 'newIssue': return <NewIssueScreen turnId={r.turnId} nav={nav} />;
      case 'newTurn': return <NewTurnScreen nav={nav} />;
      case 'team': return <TeamScreen nav={nav} />;
      case 'addMember': return <AddMemberScreen nav={nav} />;
      case 'invite': return <InviteSentScreen key={r.userId} userId={r.userId} nav={nav} />;
      case 'password': return <PasswordScreen nav={nav} />;
      case 'workflow': return <WorkflowScreen nav={nav} />;
      case 'report': return <ReportScreen turnId={r.turnId} nav={nav} />;
      case 'proofRules': return <ProofRulesScreen nav={nav} />;
      case 'reportSettings': return <ReportSettingsScreen nav={nav} />;
      case 'security': return <SecurityScreen nav={nav} />;
      case 'integrations': return <IntegrationsScreen nav={nav} />;
    }
  };

  const body = (
    <>
      <View style={{ flex: 1 }}>
        {top ? (
          renderRoute(top)
        ) : tab === 'home' ? (
          <HomeScreen nav={nav} />
        ) : tab === 'turns' ? (
          <TurnsScreen nav={nav} />
        ) : tab === 'inbox' ? (
          <InboxScreen nav={nav} />
        ) : (
          <MoreScreen nav={nav} />
        )}
      </View>

      {store.syncError || store.unsaved ? (
        <View style={{ position: 'absolute', bottom: wide ? 24 : insets.bottom + (top ? 16 : 70), left: wide ? undefined : 12, right: wide ? 24 : 12, maxWidth: 520, backgroundColor: store.unsaved ? colors.open : colors.navyDeep, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, elevation: 6 }}>
          <Text style={{ flex: 1, color: colors.white, fontSize: 13, lineHeight: 18 }}>{store.unsaved ? `${store.unsaved} change${store.unsaved === 1 ? '' : 's'} not saved yet. ` : ''}{store.syncError ?? ''}</Text>
          {store.unsaved ? <Pressable onPress={store.retryFailed} hitSlop={8} style={{ backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 }}><Text style={{ color: colors.white, fontSize: 12, fontWeight: '700' }}>RETRY</Text></Pressable> : null}
          <Pressable onPress={store.clearSyncError} hitSlop={10} accessibilityLabel="Dismiss"><Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 16 }}>✕</Text></Pressable>
        </View>
      ) : null}

      {tour !== null ? <TourCard step={tour} nav={nav} onStep={setTour} onClose={() => setTour(null)} raised={!top && !wide} /> : null}
    </>
  );

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <StatusBar style="dark" />
        <View style={{ width: 236, backgroundColor: colors.navy, paddingVertical: 24, paddingHorizontal: 14, gap: 4 }}>
          <View style={{ paddingHorizontal: 10, marginBottom: 6 }}><Wordmark light size={20} /></View>
          <Text style={{ color: '#9FB3C6', fontSize: 12, paddingHorizontal: 10, marginBottom: 18 }} numberOfLines={1}>{store.data.settings.team.name}</Text>
          {TABS.map((t) => {
            const on = t.key === tab && !top;
            const sel = t.key === tab;
            return (
              <Pressable key={t.key} onPress={() => nav.goTab(t.key)} style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 8, backgroundColor: sel ? 'rgba(62,135,149,0.35)' : hovered ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
                <Text style={{ fontSize: 18, width: 22, textAlign: 'center', color: sel ? '#fff' : '#9FB3C6' }}>{t.glyph}</Text>
                <Text style={{ flex: 1, fontSize: 15, color: sel ? '#fff' : '#C9D6E2', fontWeight: on || sel ? '700' : '500' }}>{t.label}</Text>
                {t.key === 'inbox' && unreadTotal > 0 ? <View style={{ minWidth: 20, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: colors.open, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{unreadTotal}</Text></View> : null}
              </Pressable>
            );
          })}
          <View style={{ flex: 1 }} />
          {store.me ? (
            <View style={{ paddingHorizontal: 10, gap: 2 }}>
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }} numberOfLines={1}>{store.me.name}</Text>
              <Text style={{ color: '#9FB3C6', fontSize: 12 }} numberOfLines={1}>{store.me.title || ROLE_LABEL[store.me.role]}</Text>
              <Pressable onPress={store.logout} style={{ marginTop: 10 }}><Text style={{ color: '#7FC4D0', fontSize: 13 }}>Sign out</Text></Pressable>
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>{body}</View>
      </View>
    );
  }

  return (
    <Column>
    <StatusBar style="dark" />
    <View style={{ flex: 1, backgroundColor: colors.bg }} onTouchStart={touch}>
      {body}
      {!top ? (
        <View style={{ flexDirection: 'row', backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border, paddingBottom: insets.bottom, paddingTop: 8 }}>
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <Pressable key={t.key} onPress={() => setTab(t.key)} style={{ flex: 1, alignItems: 'center', paddingVertical: 4, gap: 2 }}>
                <View>
                  <Text style={{ fontSize: 20, color: on ? colors.navy : colors.faint }}>{t.glyph}</Text>
                  {t.key === 'inbox' && unreadTotal > 0 ? <View style={{ position: 'absolute', right: -8, top: -2, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.open }} /> : null}
                </View>
                <Text style={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: on ? colors.navy : colors.faint, fontWeight: on ? '700' : '500' }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
    </Column>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <ViewerProvider>
          <Shell />
        </ViewerProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
