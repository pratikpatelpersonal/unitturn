import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav } from '../types';
import { Body, Btn, Empty, Header, Screen, Segmented } from '../ui';
import { canStartTurn, isComplete } from '../workflow';
import { TurnCard } from './TurnCard';

type Filter = 'active' | 'move_out' | 'move_in' | 'done';

export function TurnsScreen({ nav }: { nav: Nav }) {
  const { data, role, unread } = useStore();
  const [f, setF] = useState<Filter>('active');
  const canCreate = !!role && canStartTurn(role);

  const list = data.turns
    .filter((t) => (f === 'done' ? isComplete(t) : !isComplete(t) && (f === 'active' || t.type === f)))
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Screen>
      <Header title="Units" subtitle="Move-ins and move-outs in progress" />
      <Body>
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
        {canCreate ? <Btn label="+ Start a new turn" kind="secondary" onPress={() => nav.push({ name: 'newTurn' })} /> : null}
        {list.length === 0 ? <Empty title="Nothing here" body="No units match this filter." /> : null}
        {list.map((t) => (
          <TurnCard key={t.id} turn={t} unread={unread(t.id)} onPress={() => nav.push({ name: 'turn', id: t.id })} />
        ))}
      </Body>
    </Screen>
  );
}
