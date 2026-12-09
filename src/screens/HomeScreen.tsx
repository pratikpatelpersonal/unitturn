import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { daysFromToday, fmtDate, relDay, timeAgo } from '../format';
import { residentName } from '../settings';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, Role, ROLE_LABEL } from '../types';
import { Body, Card, Header, Label, Pill, RolePill, Screen, Segmented, Wordmark } from '../ui';
import { canDoItem, canFix, canVerify, currentStageKey, isComplete, lockReason, progress, proofLabel, ruleOf, stageDef, TYPE_LABEL, unverifiedIssues } from '../workflow';

interface Action { key: string; turnId: string; unit: string; text: string; sub: string; tab: 'checklist' | 'issues'; urgent?: boolean }

export function HomeScreen({ nav }: { nav: Nav }) {
  const { data, me, role } = useStore();
  const [mode, setMode] = useState<'simple' | 'detailed'>('simple');
  useEffect(() => { AsyncStorage.getItem('unitturn.dashmode').then((v) => { if (v === 'simple' || v === 'detailed') setMode(v); }).catch(() => {}); }, []);
  const pick = (m: 'simple' | 'detailed') => { setMode(m); AsyncStorage.setItem('unitturn.dashmode', m).catch(() => {}); };
  if (!me || !role) return null;
  const active = data.turns.filter((t) => !isComplete(t));
  const allIssues = data.turns.flatMap((t) => t.issues.map((i) => ({ t, i })));
  const openIssues = allIssues.filter((x) => x.i.status !== 'verified');

  // Everything waiting on this role right now.
  const actions: Action[] = [];
  active.forEach((t) => {
    const cur = currentStageKey(t);
    t.items.forEach((it) => {
      if (it.done || !canDoItem(role, it) || lockReason(t, it)) return;
      actions.push({ key: it.id, turnId: t.id, unit: t.unit, text: it.text, sub: `${TYPE_LABEL[t.type]} · ${proofLabel(ruleOf(data.settings, t, it)).toLowerCase()}`, tab: 'checklist' });
    });
    t.issues.forEach((i) => {
      const fix = canFix(role) && (i.status === 'open' || i.status === 'in_progress');
      const verify = canVerify(role) && i.status === 'resolved';
      if (fix || verify) {
        actions.push({ key: i.id, turnId: t.id, unit: t.unit, text: verify ? `Verify fix: ${i.title}` : `${i.status === 'open' ? 'Start' : 'Finish'}: ${i.title}`, sub: `Issue · ${i.room}${i.priority === 'urgent' ? ' · URGENT' : ''}`, tab: 'issues', urgent: i.priority === 'urgent' });
      }
    });
  });
  actions.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));

  const upcoming = [...active].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const feed = data.turns
    .flatMap((t) => t.messages.filter((m) => m.system).map((m) => ({ t, m })))
    .sort((a, b) => b.m.at - a.m.at)
    .slice(0, 5);

  const bucket = (t: typeof data.turns[number]) => {
    if (isComplete(t)) return 'done';
    return progress(t).done === 0 ? 'new' : 'going';
  };
  const outs = data.turns.filter((t) => t.type === 'move_out');
  const ins = data.turns.filter((t) => t.type === 'move_in');
  const cnt = (list: typeof outs, b: string) => list.filter((t) => bucket(t) === b).length;
  const iss = (st: string) => allIssues.filter((x) => x.i.status === st).length;
  const atRisk = active.filter((t) => daysFromToday(t.date) <= 2);
  const byStage: Record<string, number> = {};
  active.forEach((t) => { const k = currentStageKey(t); const l = k ? stageDef(t, k).label : 'Verify issues'; byStage[l] = (byStage[l] || 0) + 1; });
  const byRole: Record<string, number> = {};
  active.forEach((t) => { const cur = currentStageKey(t); t.items.forEach((it) => { if (!it.done && it.stage === cur) byRole[it.owner] = (byRole[it.owner] || 0) + 1; }); });

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <Screen>
      <Header title="Today" right={<Wordmark size={13} />} />
      <Body>
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.navy, fontSize: 28, fontWeight: '300' }}>{greet}, {me.name.split(' ')[0]}</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <RolePill role={role} />
            {me.role === 'manager' && role !== 'manager' ? <Pill label="Previewing" tone="progress" /> : null}
          </View>
        </View>

        <Segmented<'simple' | 'detailed'> value={mode} onChange={pick} options={[{ value: 'simple', label: 'Simple' }, { value: 'detailed', label: 'Detailed' }]} />

        {mode === 'simple' ? (
          <>
            <Label>Move-outs</Label>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Stat n={cnt(outs, 'new')} label="Not started" onPress={() => nav.goTab('turns')} />
              <Stat n={cnt(outs, 'going')} label="In progress" tone="teal" onPress={() => nav.goTab('turns')} />
              <Stat n={cnt(outs, 'done')} label="Ready" onPress={() => nav.goTab('turns')} />
            </View>
            <Label>Move-ins</Label>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Stat n={cnt(ins, 'new')} label="Not started" onPress={() => nav.goTab('turns')} />
              <Stat n={cnt(ins, 'going')} label="In progress" tone="teal" onPress={() => nav.goTab('turns')} />
              <Stat n={cnt(ins, 'done')} label="Complete" onPress={() => nav.goTab('turns')} />
            </View>
            <Label>Issues</Label>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Stat n={iss('open')} label="Open" tone={iss('open') ? 'open' : undefined} />
              <Stat n={iss('in_progress')} label="In progress" />
              <Stat n={iss('resolved')} label="To verify" tone={iss('resolved') ? 'teal' : undefined} />
              <Stat n={iss('verified')} label="Verified" />
            </View>
            <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: colors.navy, fontSize: 14 }}>Due within 2 days, not done</Text>
              <Pill label={String(atRisk.length)} tone={atRisk.length ? 'open' : 'neutral'} />
            </Card>
            <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }} onPress={() => actions[0] && nav.push({ name: 'turn', id: actions[0].turnId, tab: actions[0].tab })}>
              <Text style={{ color: colors.navy, fontSize: 14 }}>Waiting on {role === 'leasing' || role === 'assistant' ? 'Leasing & Asst. PM' : ROLE_LABEL[role]}</Text>
              <Pill label={String(actions.length)} tone={actions.length ? 'progress' : 'neutral'} />
            </Card>
          </>
        ) : null}

        {mode === 'detailed' ? (<>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat n={active.length} label="Active turns" onPress={() => nav.goTab('turns')} />
          <Stat n={openIssues.length} label="Open issues" tone={openIssues.length ? 'open' : undefined} />
          <Stat n={actions.length} label="Needs you" tone={actions.length ? 'teal' : undefined} />
        </View>

        <Label>Active units by stage</Label>
        <Card style={{ gap: 8 }}>
          {Object.entries(byStage).map(([k, n]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: colors.navy, fontSize: 14 }}>{k}</Text><Text style={{ color: colors.muted }}>{n}</Text></View>
          ))}
          {Object.keys(byStage).length === 0 ? <Text style={{ color: colors.muted }}>No active units.</Text> : null}
        </Card>
        <Label>Open tasks by role (current stage)</Label>
        <Card style={{ gap: 8 }}>
          {Object.entries(byRole).map(([k, n]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: colors.navy, fontSize: 14 }}>{ROLE_LABEL[k as Role]}</Text><Text style={{ color: colors.muted }}>{n}</Text></View>
          ))}
        </Card>

        <Label>Needs your action</Label>
        {actions.length === 0 ? (
          <Card><Text style={{ color: colors.muted }}>You’re all caught up. Nothing is waiting on {ROLE_LABEL[role]}.</Text></Card>
        ) : (
          <Card style={{ padding: 0 }}>
            {actions.slice(0, 6).map((a, i) => (
              <Pressable key={a.key} onPress={() => nav.push({ name: 'turn', id: a.turnId, tab: a.tab })} style={({ pressed }) => ({ padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.7 : 1, flexDirection: 'row', gap: 12, alignItems: 'center' })}>
                <View style={{ backgroundColor: a.urgent ? colors.openSoft : colors.tealSoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, minWidth: 58, alignItems: 'center' }}>
                  <Text style={{ color: a.urgent ? colors.open : colors.teal, fontWeight: '700', fontSize: 12 }}>{a.unit}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.navy, fontSize: 14 }} numberOfLines={2}>{a.text}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{a.sub}</Text>
                </View>
                <Text style={{ color: colors.faint, fontSize: 20 }}>›</Text>
              </Pressable>
            ))}
            {actions.length > 6 ? <Text style={{ padding: 12, color: colors.muted, fontSize: 12, textAlign: 'center', borderTopWidth: 1, borderTopColor: colors.border }}>+ {actions.length - 6} more in Units</Text> : null}
          </Card>
        )}

        <Label>Coming up</Label>
        <Card style={{ padding: 0 }}>
          {upcoming.map((t, i) => (
            <Pressable key={t.id} onPress={() => nav.push({ name: 'turn', id: t.id })} style={({ pressed }) => ({ padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.navy, fontSize: 15 }}>Unit {t.unit} · {TYPE_LABEL[t.type]}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{fmtDate(t.date)} · {residentName(t.person, data.settings, me.role === 'manager')}</Text>
              </View>
              <Pill label={relDay(t.date)} tone={relDay(t.date) === 'Tomorrow' || relDay(t.date) === 'Today' ? 'progress' : 'neutral'} />
            </Pressable>
          ))}
          {upcoming.length === 0 ? <Text style={{ padding: 14, color: colors.muted }}>No active turns.</Text> : null}
        </Card>

        <Label>Recent activity</Label>
        <Card style={{ gap: 12 }}>
          {feed.map(({ t, m }) => (
            <Pressable key={m.id} onPress={() => nav.push({ name: 'turn', id: t.id, tab: 'thread' })} style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.teal, marginTop: 7 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.navy, fontSize: 13, lineHeight: 18 }}>{m.text}</Text>
                <Text style={{ color: colors.faint, fontSize: 11, marginTop: 1 }}>Unit {t.unit} · {timeAgo(m.at)}</Text>
              </View>
            </Pressable>
          ))}
        </Card>
        </>) : null}
      </Body>
    </Screen>
  );
}

function Stat({ n, label, tone, onPress }: { n: number; label: string; tone?: 'open' | 'teal'; onPress?: () => void }) {
  const color = tone === 'open' ? colors.open : tone === 'teal' ? colors.teal : colors.navy;
  return (
    <Card onPress={onPress} style={{ flex: 1, paddingVertical: 14, alignItems: 'center', gap: 2 }}>
      <Text style={{ color, fontSize: 30, fontWeight: '300' }}>{n}</Text>
      <Text style={{ color: colors.muted, fontSize: 11, letterSpacing: 0.4 }}>{label}</Text>
    </Card>
  );
}
