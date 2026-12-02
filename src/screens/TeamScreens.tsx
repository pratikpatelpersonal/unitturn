import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, Role, ROLES, ROLE_BLURB, ROLE_LABEL, User } from '../types';
import { Avatar, Body, Btn, Card, Chip, Field, Header, Label, Pill, Screen, Sheet } from '../ui';

export function TeamScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const [sel, setSel] = useState<User | null>(null);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const status = (u: User) => (u.approved === false ? 'Needs approval' : !u.hash ? 'Invite pending' : !u.active ? 'Deactivated' : 'Active');
  const tone = (u: User) => (u.approved === false || !u.hash ? 'progress' : !u.active ? 'neutral' : 'done');

  const savePw = async () => {
    if (!sel) return;
    const e = await s.setUserPassword(sel.id, pw);
    if (e) return setErr(e);
    setPw('');
    setErr(null);
    setSel(null);
    Alert.alert(
      s.remote ? 'Reset email sent' : 'Password set',
      s.remote ? `${sel.name} will get an email with a link to choose a new password.` : `${sel.name} can now sign in with the password you chose. Share it with them securely.`,
    );
  };

  return (
    <Screen>
      <Header title="Team & logins" onBack={nav.pop} />
      <Body>
        {s.remote && s.data.team ? (
          <Card style={{ gap: 6 }}>
            <Label>Team code</Label>
            <Text selectable style={{ color: colors.navy, fontSize: 26, letterSpacing: 4, fontWeight: '300' }}>{s.data.team.joinCode}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>
              New team members download UnitTurn, tap “Create your profile” and enter this code. They appear below as “Needs approval”; tap them to approve.
            </Text>
          </Card>
        ) : (
          <Btn label="+ Add team member" onPress={() => nav.push({ name: 'addMember' })} />
        )}
        <Card style={{ padding: 0 }}>
          {s.data.users.map((u, i) => (
            <Pressable key={u.id} onPress={() => { setSel(u); setPw(''); setErr(null); }} style={({ pressed }) => ({ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.7 : 1 })}>
              <Avatar name={u.name} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: colors.navy, fontSize: 15 }}>{u.name}{u.id === s.me?.id ? ' (you)' : ''}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{ROLE_LABEL[u.role]} · {u.email}</Text>
              </View>
              <Pill label={status(u)} tone={tone(u) as any} />
            </Pressable>
          ))}
        </Card>
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>
          Roles decide what each person can do. Maintenance crew complete repair tasks, leasing agents inspect and verify, the assistant property manager handles keys, parking and welcome, and the property manager sees everything, manages logins and reviews the audit trail.
        </Text>
      </Body>

      <Sheet visible={!!sel} onClose={() => setSel(null)} title={sel?.name ?? ''}>
        {sel ? (
          <>
            <Text style={{ color: colors.muted }}>{sel.title || ROLE_LABEL[sel.role]} · {sel.email}</Text>
            {s.remote && sel.approved === false ? (
              <>
                <Text style={{ color: colors.navy }}>Signed up as {ROLE_LABEL[sel.role]}. Approve only if you know this person.</Text>
                <Btn label="Approve" onPress={() => { s.approveUser(sel.id, true); setSel(null); }} />
                <Btn label="Decline" kind="secondary" onPress={() => { s.setUserActive(sel.id, false); setSel(null); }} />
              </>
            ) : s.remote ? (
              <Btn label="Email a password-reset link" kind="secondary" onPress={savePw} />
            ) : null}
            {s.remote ? null : <Field label={sel.hash ? 'Reset password' : 'Set a password to activate'} value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" placeholder="8+ characters, letters and a number" error={err} />}
            {s.remote ? null : <Btn label={sel.hash ? 'Save new password' : 'Activate login'} onPress={savePw} disabled={!pw} />}
            {sel.id !== s.me?.id && sel.hash && sel.approved !== false ? <Btn label={sel.active ? 'Deactivate account' : 'Reactivate account'} kind="secondary" onPress={() => { s.setUserActive(sel.id, !sel.active); setSel(null); }} /> : null}
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

export function AddMemberScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [role, setRole] = useState<Role>('maintenance');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const e = await s.addUser({ name, email, role, title, password });
    if (e) return setError(e);
    Alert.alert('Team member added', `${name.trim()} can sign in with ${email.trim().toLowerCase()} and the password you set.`);
    nav.pop();
  };

  return (
    <Screen>
      <Header title="Add team member" onBack={nav.pop} />
      <Body>
        <Field label="Full name" value={name} onChangeText={setName} placeholder="Jordan Lee" />
        <Field label="Work email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="jordan@company.com" />
        <Field label="Job title (optional)" value={title} onChangeText={setTitle} placeholder="Maintenance Technician" />
        <View style={{ gap: 8 }}>
          <Label>Role</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ROLES.map((r) => <Chip key={r} label={ROLE_LABEL[r]} on={role === r} onPress={() => setRole(r)} />)}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>
            {ROLE_BLURB[role]}
          </Text>
        </View>
        <Field label="Temporary password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder="8+ characters, letters and a number" />
        {error ? <Text style={{ color: colors.open }}>{error}</Text> : null}
        <Btn label="Create login" onPress={submit} disabled={!name || !email || !password} />
      </Body>
    </Screen>
  );
}

export function PasswordScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const e = await s.changePassword(cur, next);
    if (e) return setError(e);
    Alert.alert('Password updated');
    nav.pop();
  };
  return (
    <Screen>
      <Header title="Change password" onBack={nav.pop} />
      <Body>
        <Field label="Current password" value={cur} onChangeText={setCur} secureTextEntry autoCapitalize="none" />
        <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" placeholder="8+ characters, letters and a number" error={error} />
        <Btn label="Update password" onPress={submit} disabled={!cur || !next} />
      </Body>
    </Screen>
  );
}

/** Opened from a password-reset email (backend mode). */
export function NewPasswordScreen() {
  const s = useStore();
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <Header title="Choose a new password" />
      <Body>
        <Field label="New password" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" placeholder="8+ characters, letters and a number" error={error} />
        <Btn label={busy ? 'One moment…' : 'Save and sign in'} disabled={!pw || busy} onPress={async () => { setBusy(true); const e = await s.finishRecovery(pw); setBusy(false); if (e) setError(e); }} />
      </Body>
    </Screen>
  );
}
