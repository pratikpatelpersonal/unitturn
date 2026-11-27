import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { todayISO } from '../format';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, TurnType } from '../types';
import { Body, Btn, Chip, DatePickerSheet, Dropdown, Field, Header, Label, Screen, Segmented } from '../ui';
import { STAGES, TEMPLATES } from '../workflow';

const BEDS = [
  { value: 'studio', label: 'Studio' },
  { value: '1', label: '1 bedroom' },
  { value: '2', label: '2 bedrooms' },
  { value: '3', label: '3 bedrooms' },
];
const BATHS = [
  { value: '1', label: '1 bathroom' },
  { value: '1.5', label: '1.5 bathrooms' },
  { value: '2', label: '2 bathrooms' },
  { value: '2.5', label: '2.5 bathrooms' },
  { value: '3', label: '3 bathrooms' },
];
const QUICK: [number, string][] = [[0, 'Today'], [1, 'Tomorrow'], [3, '3 days'], [7, '1 week'], [14, '2 weeks'], [30, '30 days']];

function longDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function NewTurnScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const [type, setType] = useState<TurnType>('move_out');
  const [unit, setUnit] = useState('');
  const [beds, setBeds] = useState('1');
  const [baths, setBaths] = useState('1');
  const [person, setPerson] = useState('');
  const [date, setDate] = useState(todayISO(3));
  const [pickOpen, setPickOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quickMatch = QUICK.find(([n]) => todayISO(n) === date);
  const plan = `${beds === 'studio' ? 'Studio' : beds + ' bed'} / ${baths} bath`;

  const submit = () => {
    const r = s.createTurn({ type, unit, plan, person, date });
    if (r.error) return setError(r.error);
    nav.pop();
    nav.push({ name: 'turn', id: r.id! });
  };

  return (
    <Screen>
      <Header title="Start a new turn" onBack={nav.pop} />
      <Body>
        <View style={{ gap: 8 }}>
          <Label>Type</Label>
          <Segmented<TurnType> value={type} onChange={setType} options={[{ value: 'move_out', label: 'Move-out' }, { value: 'move_in', label: 'Move-in' }]} />
        </View>
        <Field label="Unit" value={unit} onChangeText={setUnit} autoCapitalize="characters" placeholder="e.g. B-310" />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Dropdown label="Bedrooms" value={beds} options={BEDS} onChange={setBeds} />
          <Dropdown label="Bathrooms" value={baths} options={BATHS} onChange={setBaths} />
        </View>
        <Field label={type === 'move_out' ? 'Outgoing resident (optional)' : 'Incoming resident (optional)'} value={person} onChangeText={setPerson} placeholder="Name" />
        <View style={{ gap: 8 }}>
          <Label>{type === 'move_out' ? 'Move-out date' : 'Move-in date'}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {QUICK.map(([n, l]) => <Chip key={n} label={l} on={quickMatch?.[0] === n} onPress={() => setDate(todayISO(n))} />)}
            <Chip label="Specific date…" on={!quickMatch} onPress={() => setPickOpen(true)} />
          </View>
          <Text style={{ color: colors.navy, fontSize: 14 }}>{longDate(date)}</Text>
        </View>
        <DatePickerSheet visible={pickOpen} onClose={() => setPickOpen(false)} value={date} onChange={setDate} />
        <View style={{ backgroundColor: colors.tealSoft, borderRadius: 12, padding: 14, gap: 4 }}>
          <Text style={{ color: colors.teal, fontWeight: '700', fontSize: 11, letterSpacing: 1.5 }}>THIS CREATES</Text>
          <Text style={{ color: colors.navy, fontSize: 13, lineHeight: 19 }}>
            {plan} · {TEMPLATES[type].length} tasks across {STAGES[type].length} stages: {STAGES[type].map((st) => st.label).join(' → ')}. Each task has an owner and a proof rule.
          </Text>
        </View>
        {error ? <Text style={{ color: colors.open }}>{error}</Text> : null}
        <Btn label="Create turn" onPress={submit} />
      </Body>
    </Screen>
  );
}
