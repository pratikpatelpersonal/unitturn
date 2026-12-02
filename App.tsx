import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, Pressable, Text, View } from 'react-native';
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
import { AddMemberScreen, NewPasswordScreen, PasswordScreen, TeamScreen } from './src/screens/TeamScreens';
import { TurnScreen } from './src/screens/TurnScreen';
import { TurnsScreen } from './src/screens/TurnsScreen';
import { WorkflowScreen } from './src/screens/WorkflowScreen';
import { StoreProvider, useStore } from './src/store';
import { colors } from './src/theme';
import { Nav, Route, Tab } from './src/types';
import { Wordmark } from './src/ui';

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

  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const nav: Nav = {
    push: (r) => setStack((s) => [...s, r]),
    pop,
    goTab: (t) => { setStack([]); setTab(t); },
    startTour: () => { setStack([]); setTab('home'); setTour(0); },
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
    else if ((store.me.id === 'u_demo' || store.me.email.endsWith('@unitturn.test')) && !tourOffered.current) { tourOffered.current = true; setTour(0); }
  }, [store.me]);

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
  if (!store.me) return <LoginScreen />;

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
      case 'password': return <PasswordScreen nav={nav} />;
      case 'workflow': return <WorkflowScreen nav={nav} />;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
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
