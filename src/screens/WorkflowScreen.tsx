import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { colors } from '../theme';
import { Nav, TurnType } from '../types';
import { Body, Card, Header, Label, Pill, RolePill, Screen, Segmented } from '../ui';
import { PROOF_LABEL, STAGES, TEMPLATES, TYPE_LABEL } from '../workflow';

const RULES = [
  ['Owned', 'Every task belongs to one role: maintenance crew, leasing agent or assistant property manager.'],
  ['Proven', 'Photo and video tasks are required by default; the Property Manager can change each task to required, recommended or none. Time and person are stamped automatically.'],
  ['Any order', 'Tasks can be done in any order. The Property Manager decides what sign-off needs: which tasks are required and whether issues must be verified first.'],
  ['Reported', 'When a unit is complete, a PDF report goes to the team by email.'],
  ['Talked through', 'Each unit has one shared thread. Tag a role and it lands in their action list.'],
  ['On the record', 'Every unit keeps an audit trail of who viewed its thread and who changed anything, and when. Management and leasing can see it. Messages show read ticks.'],
];

export function WorkflowScreen({ nav }: { nav: Nav }) {
  const [type, setType] = useState<TurnType>('move_out');
  return (
    <Screen>
      <Header title="The Turnip Crew workflow" onBack={nav.pop} />
      <Body>
        <Text style={{ color: colors.navy, fontSize: 15, lineHeight: 22, fontWeight: '300' }}>
          A “turn” is one unit changing hands. Every turn runs through the same stages, with an owner and proof for each task, so nothing is missed and everything is on record.
        </Text>
        <Segmented<TurnType> value={type} onChange={setType} options={[{ value: 'move_out', label: 'Move-out' }, { value: 'move_in', label: 'Move-in' }]} />
        {STAGES[type].map((st, i) => {
          const tasks = TEMPLATES[type].filter((t) => t.stage === st.key);
          return (
            <Card key={st.key} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{i + 1}</Text>
                </View>
                <Text style={{ color: colors.navy, fontSize: 17, flex: 1 }}>{st.label}</Text>
                <RolePill role={st.owner} />
              </View>
              <Text style={{ color: colors.muted, fontSize: 13 }}>{st.blurb}</Text>
              {st.gate ? <Pill label="Locked until all issues are verified" tone="progress" /> : null}
              {tasks.map((t, k) => (
                <Text key={k} style={{ color: colors.navy, fontSize: 13, lineHeight: 18 }}>
                  · {t.text} <Text style={{ color: colors.faint }}>({t.proof === 'none' ? 'checkbox' : PROOF_LABEL[t.proof].replace(' required', '') + ' by default'})</Text>
                </Text>
              ))}
            </Card>
          );
        })}
        <Label>Rules of the road</Label>
        <Card style={{ gap: 12 }}>
          {RULES.map(([t, d]) => (
            <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
              <Text style={{ color: colors.teal, fontWeight: '700', width: 92, fontSize: 12, letterSpacing: 0.5, textTransform: 'uppercase' }}>{t}</Text>
              <Text style={{ color: colors.navy, fontSize: 13, lineHeight: 18, flex: 1 }}>{d}</Text>
            </View>
          ))}
        </Card>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{TYPE_LABEL[type]} turn: {TEMPLATES[type].length} tasks, {STAGES[type].length} stages.</Text>
      </Body>
    </Screen>
  );
}
