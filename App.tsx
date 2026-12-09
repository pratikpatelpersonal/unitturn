import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Platform, Pressable, Text, View } from 'react-native';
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
import { Nav, Route, Tab } from './src/types';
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

function Shell() {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('home');
  const [stack, setStack] = useState<Route[]>([]);
  const [tour, setTour] = useState<number | null>(null);
  const [intro, setIntro] = useState(true);
  const tourOffered = React.useRef(false);
  const lastTouch = React.useRef(Date.now());
  const lockMin = store.data.settings.security.autoLockMinutes;

  // Auto-lock: sign out after N minutes without a touch.
  useEffect(() => {
    if (!store.me || !lockMin) return;
    const iv = setInterval(() => {
      if (Date.now() - lastTouch.current > lockMin * 60_000) store.lockNow(`Locked after ${lockMin} minutes of inactivity.`);
    }, 15_000);
    return () => clearInterval(iv);
  }, [store.me, lockMin]);

  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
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

  // Reset navigation on sign-out; offer the guided tour once to the demo account.
  useEffect(() => {
    if (!store.me) { setStack([]); setTab('home'); setTour(null); tourOffered.current = false; }
    else if ((store.me.id === 'u_demo' || store.me.email === 'ariff.mclaren@unitturn.test') && store.data.turns.some((t) => t.id === 't_c437') && !tourOffered.current) { tourOffered.current = true; setTour(0); }
  }, [store.me, store.data.turns.length]);

  if (!store.ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
        <Wordmark light size={26} />
        <ActivityIndicator color="#fff" />
      </View>
    );
  }
  if (intro) return <Intro onDone={() => setIntro(false)} />;
  if (store.recovery) return <NewPasswordScreen />;
  if (!store.me) { lastTouch.current = Date.now(); return <LoginScreen />; }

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

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} onTouchStart={() => { lastTouch.current = Date.now(); }}>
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

      {store.syncError ? (
        <Pressable onPress={store.clearSyncError} style={{ position: 'absolute', top: insets.top + 6, left: 12, right: 12, backgroundColor: colors.open, borderRadius: 10, padding: 12 }}>
          <Text style={{ color: colors.white, fontSize: 13 }}>Not saved: {store.syncError} (tap to dismiss)</Text>
        </Pressable>
      ) : null}

      {tour !== null ? <TourCard step={tour} nav={nav} onStep={setTour} onClose={() => setTour(null)} raised={!top} /> : null}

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
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <StoreProvider>
        <ViewerProvider>
          <View style={{ flex: 1, backgroundColor: Platform.OS === 'web' ? '#0F2438' : undefined, alignItems: 'center' }}>
            <View style={{ flex: 1, width: '100%', maxWidth: Platform.OS === 'web' ? 480 : undefined, overflow: 'hidden' }}>
              <Shell />
            </View>
          </View>
        </ViewerProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
