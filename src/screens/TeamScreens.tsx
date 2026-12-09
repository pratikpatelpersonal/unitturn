import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { shareText } from '../share';
import { timeAgo } from '../format';
import { inviteEmail, sendInvite } from '../invite';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, Role, ROLES, ROLE_BLURB, ROLE_LABEL, User } from '../types';
import { Avatar, Body, Btn, Card, Chip, Field, Header, Label, Pill, Screen, Sheet } from '../ui';

export function TeamScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const [sel, setSel] = useState<User | null>(null);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const status = (u: User) => (!u.hash ? 'Invited' : !u.active ? 'Deactivated' : 'Joined');
  const tone = (u: User) => (!u.hash ? 'progress' : !u.active ? 'neutral' : 'done');
  const joined = s.data.users.filter((u) => u.hash).length;
  const invited = s.data.users.filter((u) => !u.hash).length;

  const savePw = async () => {
    if (!sel) return;
    const e = await s.setUserPassword(sel.id, pw);
    if (e) return setErr(e);
    setPw(''); setErr(null); setSel(null);
    Alert.alert('Password reset', `Share the new password with ${sel.name} securely.`);
  };

  return (
    <Screen>
      <Header title="Team" subtitle={s.data.settings.team.name} onBack={nav.pop} />
      <Body>
        <Card style={{ gap: 4 }}>
          <Text style={{ color: colors.navy, fontSize: 14, lineHeight: 20 }}>Only you can add people. Invite each person with their role and designation; they get an email with a one-time code and set their own password.</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{joined} joined · {invited} invite{invited === 1 ? '' : 's'} pending</Text>
        </Card>
        <Btn label="+ Invite a team member" onPress={() => nav.push({ name: 'addMember' })} />
        <Card style={{ padding: 0 }}>
          {s.data.users.map((u, i) => (
            <Pressable key={u.id} onPress={() => { setSel(u); setPw(''); setErr(null); }} style={({ pressed }) => ({ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.7 : 1 })}>
              <Avatar name={u.name} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: colors.navy, fontSize: 15 }}>{u.name}{u.id === s.me?.id ? ' (you)' : ''}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{u.title} · {ROLE_LABEL[u.role]}</Text>
                <Text style={{ color: colors.faint, fontSize: 11 }}>{u.email}{!u.hash && u.invitedAt ? ` · invited ${timeAgo(u.invitedAt)}` : ''}</Text>
              </View>
              <Pill label={status(u)} tone={tone(u) as any} />
            </Pressable>
          ))}
        </Card>
      </Body>

      <Sheet visible={!!sel} onClose={() => setSel(null)} title={sel?.name ?? ''}>
        {sel ? (
          <>
            <Text style={{ color: colors.muted }}>{sel.title} · {ROLE_LABEL[sel.role]} · {sel.email}</Text>
            {!sel.hash ? (
              <>
                <Card style={{ backgroundColor: colors.progressSoft, borderColor: colors.progressSoft }}>
                  <Text style={{ color: colors.progress, fontSize: 13 }}>Hasn’t joined yet. Invite code {sel.inviteCode}.</Text>
                </Card>
                <Btn label="Resend invite email" onPress={async () => { const r = await s.resendInvite(sel.id); if (r.error) { setErr(r.error); return; } setSel(null); nav.push({ name: 'invite', userId: r.id! }); }} />
                <Btn label="Cancel invite" kind="secondary" onPress={() => { s.setUserActive(sel.id, false); setSel(null); }} />
              </>
            ) : (
              <>
                <Field label="Reset password" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" autoComplete="off" textContentType="none" placeholder="8+ characters, letters and a number" error={err} />
                <Btn label="Save new password" onPress={savePw} disabled={!pw} />
                {sel.id !== s.me?.id ? <Btn label={sel.active ? 'Deactivate account' : 'Reactivate account'} kind="secondary" onPress={() => { s.setUserActive(sel.id, !sel.active); setSel(null); }} /> : null}
              </>
            )}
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
  const [error, setError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const r = await s.inviteUser({ name, email, role, title });
    setBusy(false);
    if (r.error) return setError(r.error);
    nav.pop();
    nav.push({ name: 'invite', userId: r.id! });
  };

  return (
    <Screen>
      <Header title="Invite a team member" onBack={nav.pop} />
      <Body>
        <Field label="Full name" value={name} onChangeText={setName} placeholder="Jordan Lee" />
        <Field label="Work email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="jordan@company.com" />
        <View style={{ gap: 8 }}>
          <Label>Role (decides what they can do)</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ROLES.map((r) => <Chip key={r} label={ROLE_LABEL[r]} on={role === r} onPress={() => setRole(r)} />)}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>{ROLE_BLURB[role]}</Text>
        </View>
        <Field label="Designation (shown to the team)" value={title} onChangeText={setTitle} placeholder={role === 'maintenance' ? 'e.g. Lead Technician, Porter' : role === 'leasing' ? 'e.g. Senior Leasing Consultant' : 'e.g. Community Manager'} />
        {error ? <Text style={{ color: colors.open }}>{error}</Text> : null}
        <Btn label={busy ? 'One moment…' : 'Invite and email them'} onPress={submit} disabled={busy || !name || !email} />
      </Body>
    </Screen>
  );
}

/** Shows the invite email and opens it in the mail app (phone). */
export function InviteSentScreen({ userId, nav }: { userId: string; nav: Nav }) {
  const s = useStore();
  const u = s.data.users.find((x) => x.id === userId);
  const [state, setState] = useState<'idle' | 'opened' | 'web' | 'failed'>('idle');
  const [copied, setCopied] = useState(false);
  const mail = u ? inviteEmail(s.data.settings.team.name, s.me?.name ?? 'Your property manager', u) : null;
  const send = async () => { if (u && mail) setState(await sendInvite(u.email, mail.subject, mail.body)); };
  useEffect(() => { send(); }, []);
  if (!u || !mail) return null;
  return (
    <Screen>
      <Header title="Invite ready" onBack={nav.pop} />
      <Body>
        <Card style={{ backgroundColor: colors.doneSoft, borderColor: colors.doneSoft, gap: 4 }}>
          <Text style={{ color: colors.done, fontWeight: '700' }}>{u.name} is on the team as {u.title}</Text>
          <Text style={{ color: colors.navy, fontSize: 13, lineHeight: 19 }}>
            {state === 'web' ? 'Your email app should open with this invite ready to send. If it didn’t, copy the email below and send it yourself.' : state === 'failed' ? 'No mail app is set up on this phone, so nothing was sent. Share the invite another way (text message, Teams) or read them the code.' : state === 'opened' ? 'Your mail app opened with this invite ready to send. Nothing is sent until you tap Send there.' : 'Opening your mail app…'} They show as Invited until they join.
          </Text>
        </Card>
        <Label>The email</Label>
        <Card style={{ gap: 8 }}>
          <Text style={{ color: colors.muted, fontSize: 12 }}>To: {u.email}</Text>
          <Text style={{ color: colors.navy, fontSize: 14, fontWeight: '600' }}>{mail.subject}</Text>
          <Text style={{ color: colors.navy, fontSize: 13, lineHeight: 19 }}>{mail.body}</Text>
        </Card>
        <Btn label="Open in mail app again" kind="secondary" onPress={send} />
        {Platform.OS !== 'web' ? <Btn label="Share the invite another way" kind="secondary" onPress={() => shareText(`${mail.subject}\n\n${mail.body}`, 'Invite')} /> : null}
        {state === 'web' ? <Btn label={copied ? 'Copied' : 'Copy email text'} kind="secondary" onPress={async () => { try { await navigator.clipboard.writeText(`To: ${u.email}\nSubject: ${mail.subject}\n\n${mail.body}`); setCopied(true); } catch {} }} /> : null}
        <Btn label="Done" onPress={nav.pop} />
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
        <Field label="Current password" value={cur} onChangeText={setCur} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" />
        <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" placeholder="8+ characters, letters and a number" error={error} />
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
        <Field label="New password" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" placeholder="8+ characters, letters and a number" error={error} />
        <Btn label={busy ? 'One moment…' : 'Save and sign in'} disabled={!pw || busy} onPress={async () => { setBusy(true); const e = await s.finishRecovery(pw); setBusy(false); if (e) setError(e); }} />
      </Body>
    </Screen>
  );
}
