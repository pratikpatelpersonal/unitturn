import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { fmtDate, relDay } from '../format';
import { residentName } from '../settings';
import { useStore } from '../store';
import { colors, radius } from '../theme';
import { Nav, Turn } from '../types';
import { Body, Btn, Card, Empty, Header, Pill, Progress, Screen, Segmented, useDesktop } from '../ui';
import { canStartTurn, isComplete, progress, statusLabel, TYPE_LABEL, unverifiedIssues } from '../workflow';
import { TurnCard } from './TurnCard';

type Filter = 'active' | 'move_out' | 'move_in' | 'done';

export function TurnsScreen({ nav }: { nav: Nav }) {
  const { data, role, unread } = useStore();
  const desk = useDesktop();
  const [f, setF] = useState<Filter>('active');
  const [q, setQ] = useState('');
  const canCreate = !!role && canStartTurn(role);

  const list = data.turns
    .filter((t) => (f === 'done' ? isComplete(t) : !isComplete(t) && (f === 'active' || t.type === f)))
    .filter((t) => !q.trim() || `${t.unit} ${t.plan}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.date.localeCompare(b.date));

  const filters = (
    <Segmented<Filter>
      value={f}
      onChange={setF}
      options={[
        { value: 'active', label: 'Active' },
        { value: 'move_out', label: 'Move-out' },
        { value: 'move_in', label: 'Move-in' },
        { value: 'done', label: 'Done' },
      ]}
    />
  );

  if (desk) {
    return (
      <Screen>
        <Header
          title="Units"
          subtitle="Move-ins and move-outs in progress"
          right={canCreate ? <View style={{ width: 220 }}><Btn label="+ Start a new turn" onPress={() => nav.push({ name: 'newTurn' })} /></View> : undefined}
        />
        <Body full>
          <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
            <View style={{ width: 460 }}>{filters}</View>
            <View style={{ flex: 1 }} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search unit or floor plan"
              placeholderTextColor={colors.faint}
              style={{ width: 300, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: colors.navy }}
            />
          </View>
          {list.length === 0 ? <Empty title="Nothing here" body="No units match this filter." /> : (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              <Row head cells={['Unit', 'Type', 'Resident', 'Floor plan', 'Status', 'Progress', 'Issues', 'Due']} />
              {list.map((t, i) => <TurnRow key={t.id} turn={t} unread={unread(t.id)} first={i === 0} onPress={() => nav.push({ name: 'turn', id: t.id })} />)}
            </Card>
          )}
          <Text style={{ color: colors.muted, fontSize: 12 }}>{list.length} unit{list.length === 1 ? '' : 's'}</Text>
        </Body>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="Units" subtitle="Move-ins and move-outs in progress" />
      <Body>
        {filters}
        {canCreate ? <Btn label="+ Start a new turn" kind="secondary" onPress={() => nav.push({ name: 'newTurn' })} /> : null}
        {list.length === 0 ? <Empty title="Nothing here" body="No units match this filter." /> : null}
        {list.map((t) => (
          <TurnCard key={t.id} turn={t} unread={unread(t.id)} onPress={() => nav.push({ name: 'turn', id: t.id })} />
        ))}
      </Body>
    </Screen>
  );
}

const COLS = [1.1, 1, 1.4, 1.1, 1.6, 1.6, 1, 1.3];

function Row({ cells, head }: { cells: React.ReactNode[]; head?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: head ? 11 : 0, backgroundColor: head ? '#F3F6F8' : undefined, borderBottomWidth: head ? 1 : 0, borderBottomColor: colors.border, gap: 12 }}>
      {cells.map((c, i) => (
        <View key={i} style={{ flex: COLS[i] }}>
          {typeof c === 'string' ? <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>{c}</Text> : c}
        </View>
      ))}
    </View>
  );
}

function TurnRow({ turn, onPress, unread, first }: { turn: Turn; onPress: () => void; unread: number; first: boolean }) {
  const st = useStore();
  const p = progress(turn);
  const done = isComplete(turn);
  const open = unverifiedIssues(turn).length;
  const soon = !done && (relDay(turn.date) === 'Today' || relDay(turn.date) === 'Tomorrow');
  const T = (s: string, o?: object) => <Text style={[{ color: colors.navy, fontSize: 14 }, o]} numberOfLines={1}>{s}</Text>;
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered, pressed }: any) => ({ borderTopWidth: first ? 0 : 1, borderTopColor: colors.border, paddingVertical: 14, backgroundColor: pressed ? '#E9F2F4' : hovered ? '#F5FAFB' : colors.white, cursor: 'pointer' } as any)}
    >
      <Row cells={[
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {T(turn.unit, { fontSize: 16, fontWeight: '600' })}
          {unread > 0 ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.open }} /> : null}
        </View>,
        <View style={{ alignItems: 'flex-start' }}><Pill label={TYPE_LABEL[turn.type]} tone={turn.type === 'move_out' ? 'neutral' : 'teal'} /></View>,
        T(residentName(turn.person, st.data.settings, st.me?.role === 'manager'), { color: colors.muted }),
        T(turn.plan, { color: colors.muted }),
        <View style={{ alignItems: 'flex-start' }}><Pill label={statusLabel(turn)} tone={done ? 'done' : 'navy'} /></View>,
        <View style={{ gap: 5, paddingRight: 8 }}>
          <Progress pct={done ? 100 : p.pct} tone={done ? 'done' : 'teal'} />
          <Text style={{ color: colors.muted, fontSize: 12 }}>{p.done}/{p.total} tasks</Text>
        </View>,
        open ? <View style={{ alignItems: 'flex-start' }}><Pill label={`${open} open`} tone="open" /></View> : T('—', { color: colors.faint }),
        <View>
          {T(relDay(turn.date), { fontWeight: soon ? '700' : '400', color: soon ? colors.progress : colors.navy })}
          <Text style={{ color: colors.muted, fontSize: 12 }}>{fmtDate(turn.date)}</Text>
        </View>,
      ]} />
    </Pressable>
  );
}
