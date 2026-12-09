import React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, Role, ROLE_LABEL } from '../types';
import { Avatar, Body, Btn, Card, Header, Label, Pill, Screen, Segmented } from '../ui';

export function MoreScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  if (!s.me || !s.role) return null;
  const isMgr = s.me.role === 'manager';

  const Row = ({ title, sub, onPress }: { title: string; sub?: string; onPress: () => void }) => (
    <Pressable onPress={onPress} style={({ pressed }) => ({ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.navy, fontSize: 15 }}>{title}</Text>
        {sub ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{sub}</Text> : null}
      </View>
      <Text style={{ color: colors.faint, fontSize: 20 }}>›</Text>
    </Pressable>
  );
  const Divider = () => <View style={{ height: 1, backgroundColor: colors.border }} />;

  return (
    <Screen>
      <Header title="More" />
      <Body>
        <Card style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Avatar name={s.me.name} size={52} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: colors.navy, fontSize: 18 }}>{s.me.name}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{s.me.email}</Text>
            <Pill label={s.me.title} tone="teal" />
          </View>
        </Card>

        {isMgr ? (
          <View style={{ gap: 8 }}>
            <Label>Preview the app as</Label>
            <Segmented<Role | 'self'>
              value={s.data.viewAs ?? 'self'}
              onChange={(v) => s.setViewAs(v === 'self' ? null : v)}
              options={[
                { value: 'self', label: 'Manager' },
                { value: 'assistant', label: 'Asst. PM' },
                { value: 'maintenance', label: 'Crew' },
                { value: 'leasing', label: 'Leasing' },
              ]}
            />
            <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>
              {s.data.viewAs ? `You’re seeing and acting as ${ROLE_LABEL[s.data.viewAs]}: only their tasks and permissions are active.` : 'Switch roles to see exactly what each team member sees and is allowed to do.'}
            </Text>
          </View>
        ) : null}

        <Card style={{ padding: 0 }}>
          {nav.startTour ? <><Row title="Guided tour" sub="Replay the walkthrough" onPress={() => nav.startTour!()} /><Divider /></> : null}
          <Row title="How the workflow works" sub="Stages, owners and proof rules" onPress={() => nav.push({ name: 'workflow' })} />
          {s.role === 'manager' ? <><Divider /><Row title="Team & invites" sub={`${s.data.users.filter((u) => u.hash && u.active).length} joined · ${s.data.users.filter((u) => !u.hash && u.active).length} invited`} onPress={() => nav.push({ name: 'team' })} /></> : null}
          <Divider />
          <Row title="Change password" onPress={() => nav.push({ name: 'password' })} />
        </Card>

        {s.me.role === 'manager' ? (
          <>
            <Label>Property manager settings</Label>
            <Card style={{ padding: 0 }}>
              <Row title="Task rules & sign-off" sub="What’s needed to sign off a unit, and which tasks need a photo or video" onPress={() => nav.push({ name: 'proofRules' })} />
              <Divider />
              <Row title="Completion reports" sub="Who gets the PDF when a move-in or move-out finishes" onPress={() => nav.push({ name: 'reportSettings' })} />
              <Divider />
              <Row title="Security & privacy" sub="Auto-lock, sessions, name masking" onPress={() => nav.push({ name: 'security' })} />
              <Divider />
              <Row title="Storage & integrations" sub="SharePoint for media, Entrata (planned)" onPress={() => nav.push({ name: 'integrations' })} />
            </Card>
          </>
        ) : null}

        {isMgr && !s.remote ? (
          <Btn
            label="Reset demo data"
            kind="secondary"
            onPress={() => Alert.alert('Reset demo data?', 'Restores the sample units. Team members you added keep their logins.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: () => s.resetDemo() }])}
          />
        ) : null}
        <Btn label="Sign out" kind="ghost" onPress={s.logout} />
        <Text style={{ color: colors.faint, fontSize: 11, textAlign: 'center' }}>{s.remote ? `Turnip Crew · ${s.data.settings.team.name || ''}` : 'Turnip Crew · demo build'}</Text>
      </Body>
    </Screen>
  );
}
