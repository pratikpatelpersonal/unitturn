import React from 'react';
import { Text, View } from 'react-native';
import { fmtDate, relDay } from '../format';
import { residentName } from '../settings';
import { useStore } from '../store';
import { colors } from '../theme';
import { Turn } from '../types';
import { Card, Pill, Progress } from '../ui';
import { isComplete, progress, statusLabel, TYPE_LABEL, unverifiedIssues } from '../workflow';

export function TurnCard({ turn, onPress, unread = 0 }: { turn: Turn; onPress: () => void; unread?: number }) {
  const st = useStore();
  const p = progress(turn);
  const done = isComplete(turn);
  const open = unverifiedIssues(turn).length;
  return (
    <Card onPress={onPress} style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: colors.navy, fontSize: 22, fontWeight: '300', flex: 1 }}>Unit {turn.unit}</Text>
        {unread > 0 ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.open }} /> : null}
        <Pill label={TYPE_LABEL[turn.type]} tone={turn.type === 'move_out' ? 'neutral' : 'teal'} />
      </View>
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        {turn.plan} · {residentName(turn.person, st.data.settings, st.me?.role === 'manager')}
      </Text>
      <Progress pct={done ? 100 : p.pct} tone={done ? 'done' : 'teal'} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Pill label={statusLabel(turn)} tone={done ? 'done' : 'navy'} />
        {open > 0 ? <Pill label={`${open} open issue${open > 1 ? 's' : ''}`} tone="open" /> : null}
        <Text style={{ color: colors.muted, fontSize: 12, marginLeft: 'auto' }}>
          {p.done}/{p.total} tasks · {relDay(turn.date)} · {fmtDate(turn.date)}
        </Text>
      </View>
    </Card>
  );
}
