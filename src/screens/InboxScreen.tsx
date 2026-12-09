import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { timeAgo } from '../format';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, ROLE_LABEL } from '../types';
import { Body, Btn, Card, Empty, Header, Screen, useDesktop } from '../ui';
import { TYPE_LABEL } from '../workflow';
import { ThreadTab } from './TurnScreen';

export function InboxScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const threads = s.data.turns
    .filter((t) => t.messages.length)
    .map((t) => ({ t, last: t.messages[t.messages.length - 1], n: s.unread(t.id) }))
    .sort((a, b) => b.last.at - a.last.at);
  const desk = useDesktop();
  const [sel, setSel] = useState<string | null>(null);
  const paneRef = React.useRef<any>(null);
  const selected = s.data.turns.find((t) => t.id === (sel ?? threads[0]?.t.id));
  // Computer: the open conversation counts as read, like opening the Thread tab on a phone.
  useEffect(() => { if (desk && selected) { s.markRead(selected.id); s.recordView(selected.id); } }, [desk, selected?.id, selected?.messages.length]);

  const list = (
        <Card style={{ padding: 0 }}>
          {threads.map(({ t, last, n }, i) => {
            const tagged = s.role && last.mentions.includes(s.role);
            return (
              <Pressable key={t.id} onPress={() => (desk ? setSel(t.id) : nav.push({ name: 'turn', id: t.id, tab: 'thread' }))} style={({ pressed, hovered }: any) => ({ padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, gap: 4, opacity: pressed ? 0.7 : 1, backgroundColor: desk && selected?.id === t.id ? colors.tealSoft : hovered ? '#F5FAFB' : undefined })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: colors.navy, fontSize: 16, flex: 1, fontWeight: n ? '700' : '400' }}>Unit {t.unit}</Text>
                  {tagged ? <Text style={{ color: colors.teal, fontSize: 11, fontWeight: '700' }}>@{ROLE_LABEL[s.role!].toUpperCase()}</Text> : null}
                  <Text style={{ color: colors.faint, fontSize: 11 }}>{timeAgo(last.at)}</Text>
                  {n > 0 ? <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.open, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{n}</Text></View> : null}
                </View>
                <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={2}>
                  {last.system ? '' : `${s.nameOf(last.by).split(' ')[0]}: `}{last.text || 'Sent an attachment'}
                </Text>
              </Pressable>
            );
          })}
        </Card>
  );

  if (desk) {
    return (
      <Screen>
        <Header title="Inbox" subtitle="One thread per unit, shared by the whole team" />
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <ScrollView style={{ width: 380, flexGrow: 0, borderRightWidth: 1, borderRightColor: colors.border }} contentContainerStyle={{ padding: 16 }}>
            {threads.length === 0 ? <Empty title="No conversations yet" /> : list}
          </ScrollView>
          <View style={{ flex: 1, backgroundColor: colors.white }}>
            {selected ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.navy, fontSize: 18, fontWeight: '600' }}>Unit {selected.unit}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{TYPE_LABEL[selected.type]} · {selected.plan}</Text>
                  </View>
                  <View style={{ width: 160 }}><Btn label="Open unit" kind="secondary" small onPress={() => nav.push({ name: 'turn', id: selected.id })} /></View>
                </View>
                <ScrollView ref={paneRef} contentContainerStyle={{ padding: 24, paddingBottom: 40, gap: 14, maxWidth: 860, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
                  <ThreadTab key={selected.id} turn={selected} scrollRef={paneRef} />
                </ScrollView>
              </>
            ) : <Empty title="Pick a conversation" />}
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="Inbox" subtitle="One thread per unit, shared by the whole team" />
      <Body>
        {threads.length === 0 ? <Empty title="No conversations yet" /> : list}
      </Body>
    </Screen>
  );
}
