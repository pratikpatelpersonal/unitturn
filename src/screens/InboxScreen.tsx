import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { timeAgo } from '../format';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, ROLE_LABEL } from '../types';
import { Body, Card, Empty, Header, Screen } from '../ui';

export function InboxScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const threads = s.data.turns
    .filter((t) => t.messages.length)
    .map((t) => ({ t, last: t.messages[t.messages.length - 1], n: s.unread(t.id) }))
    .sort((a, b) => b.last.at - a.last.at);

  return (
    <Screen>
      <Header title="Inbox" subtitle="One thread per unit, shared by every team" />
      <Body>
        {threads.length === 0 ? <Empty title="No conversations yet" /> : null}
        <Card style={{ padding: 0 }}>
          {threads.map(({ t, last, n }, i) => {
            const tagged = s.role && last.mentions.includes(s.role);
            return (
              <Pressable key={t.id} onPress={() => nav.push({ name: 'turn', id: t.id, tab: 'thread' })} style={({ pressed }) => ({ padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, gap: 4, opacity: pressed ? 0.7 : 1 })}>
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
      </Body>
    </Screen>
  );
}
