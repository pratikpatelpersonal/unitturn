import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { colors } from '../theme';
import { Btn, Field, Segmented, useDesktop, Wordmark } from '../ui';

type Mode = 'signin' | 'join' | 'start';
type Reset = null | 'email' | 'code';

export function LoginScreen() {
  const { login, acceptInvite, startTeam, lockNotice, requestPasswordReset, resetPassword } = useStore();
  const insets = useSafeAreaInsets();
  const desk = useDesktop();
  const [mode, setMode] = useState<Mode>('signin');
  const [team, setTeam] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState<Reset>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sendCode = async () => {
    setBusy(true); setError(null);
    const r = await requestPasswordReset(email);
    setBusy(false);
    if (r.error) return setError(r.error);
    setCode(''); setPassword(''); setReset('code');
    setNotice(r.demoCode
      ? `Demo: no email is sent on this device. Your code is ${r.demoCode}.`
      : `If ${email.trim()} has an account, a 6-digit code is on its way. Check your inbox (and spam).`);
  };
  const finishReset = async () => {
    setBusy(true); setError(null);
    const err = await resetPassword(email, code, password);
    setBusy(false);
    if (err) setError(err);
  };
  const leaveReset = () => { setReset(null); setNotice(null); setError(null); setCode(''); setPassword(''); };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const err = await (mode === 'join'
      ? acceptInvite(email, code, password)
      : mode === 'start'
        ? startTeam({ team, name, email, password })
        : login(email, password));
    setBusy(false);
    if (err) setError(err);
  };

  const ready = !!email && !!password && (mode !== 'join' || !!code) && (mode !== 'start' || (!!team.trim() && !!name.trim()));

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: desk ? colors.bg : colors.navy }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {desk ? null : <View style={{ paddingTop: insets.top + 48, paddingBottom: 38, paddingHorizontal: 28, gap: 14 }}>
          <Wordmark light size={24} />
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 15, fontWeight: '300', letterSpacing: 0.3, lineHeight: 22 }}>
            Every move-in and move-out,{'\n'}documented from start to finish.
          </Text>
          <Text style={{ color: colors.teal, fontSize: 11, letterSpacing: 2.2, fontWeight: '700', marginTop: 6 }}>TEAM PORTAL</Text>
        </View>}

        <View style={desk ? { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 56, paddingVertical: 48, gap: 16, justifyContent: 'center' } : { flex: 1, backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 24, gap: 16, paddingBottom: insets.bottom + 24 }}>
          {reset ? (
            <>
              <Text style={{ color: colors.navy, fontSize: 20, fontWeight: '300' }}>Reset your password</Text>
              <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
                {reset === 'email' ? 'Enter the email you sign in with. We’ll send you a 6-digit code.' : 'Enter the code from the email and choose a new password.'}
              </Text>
              {notice ? <Text style={{ color: colors.navy, backgroundColor: colors.tealSoft, padding: 10, borderRadius: 8, fontSize: 13, lineHeight: 18 }}>{notice}</Text> : null}
              <Field label="Work email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="you@company.com" textContentType="username" autoComplete="email" editable={reset === 'email'} error={reset === 'email' ? error : null} />
              {reset === 'code' ? (
                <>
                  <Field label="Code from the email" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" placeholder="123456" textContentType="oneTimeCode" />
                  <View>
                    <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none" placeholder="8+ characters, letters and a number" textContentType="newPassword" autoComplete="new-password" error={error} onSubmitEditing={() => code && password && finishReset()} />
                    <Pressable onPress={() => setShow(!show)} style={{ position: 'absolute', right: 12, top: 31, padding: 4 }}>
                      <Text style={{ color: colors.teal, fontSize: 12, fontWeight: '600' }}>{show ? 'HIDE' : 'SHOW'}</Text>
                    </Pressable>
                  </View>
                  <Btn label={busy ? 'One moment…' : 'Set new password and sign in'} onPress={finishReset} disabled={busy || !code || !password} />
                  <Pressable onPress={sendCode} disabled={busy} style={{ alignSelf: 'center', padding: 6 }}>
                    <Text style={{ color: colors.teal, fontSize: 13, fontWeight: '600' }}>Send a new code</Text>
                  </Pressable>
                </>
              ) : (
                <Btn label={busy ? 'One moment…' : 'Send code'} onPress={sendCode} disabled={busy || !email} />
              )}
              <Pressable onPress={leaveReset} style={{ alignSelf: 'center', padding: 6 }}>
                <Text style={{ color: colors.muted, fontSize: 13 }}>Back to sign in</Text>
              </Pressable>
              <Text style={{ color: colors.faint, fontSize: 12, textAlign: 'center' }}>No email arriving? Your property manager can also set a new password for you.</Text>
            </>
          ) : (
            <>
            <Segmented<Mode>
              value={mode}
              onChange={(m) => { setMode(m); setError(null); }}
              options={[{ value: 'signin', label: 'Sign in' }, { value: 'join', label: 'Join with invite' }, { value: 'start', label: 'Start a team' }]}
            />
            {lockNotice && mode === 'signin' ? (
              <Text style={{ color: colors.progress, backgroundColor: colors.progressSoft, padding: 10, borderRadius: 8, fontSize: 13 }}>🔒 {lockNotice}{/deactivated|invite/i.test(lockNotice) ? '' : ' Sign in again to continue.'}</Text>
            ) : null}

            {mode === 'join' ? (
              <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Your property manager emailed you an invite code. Enter it with the email it was sent to and choose a password.</Text>
            ) : null}
            {mode === 'start' ? (
              <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>For property managers. You create the team, then invite your crew, leasing agents and assistant with their roles. Nobody can join without your invite.</Text>
            ) : null}

            {mode === 'start' ? <Field label="Team / property name" value={team} onChangeText={setTeam} placeholder="e.g. Oak Ridge Apartments" autoCapitalize="words" /> : null}
            {mode === 'start' ? <Field label="Your full name" value={name} onChangeText={setName} placeholder="Jordan Lee" autoCapitalize="words" /> : null}
            <Field label="Work email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="you@company.com" textContentType="username" autoComplete="email" />
            {mode === 'join' ? <Field label="Invite code" value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} placeholder="ABCD-1234" /> : null}
            <View>
              <Field
                label={mode === 'signin' ? 'Password' : 'Choose a password'}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!show}
                autoCapitalize="none"
                placeholder={mode === 'signin' ? '••••••••' : '8+ characters, letters and a number'}
                textContentType={mode === 'signin' ? 'password' : 'newPassword'}
                onSubmitEditing={() => ready && submit()}
                error={error}
              />
              <Pressable onPress={() => setShow(!show)} style={{ position: 'absolute', right: 12, top: 31, padding: 4 }}>
                <Text style={{ color: colors.teal, fontSize: 12, fontWeight: '600' }}>{show ? 'HIDE' : 'SHOW'}</Text>
              </Pressable>
            </View>

            <Btn label={busy ? 'One moment…' : mode === 'join' ? 'Join the team' : mode === 'start' ? 'Create team' : 'Sign in'} onPress={submit} disabled={busy || !ready} />

            {mode === 'signin' ? (
              <Pressable onPress={() => { setReset('email'); setError(null); setPassword(''); }} style={{ alignSelf: 'center', padding: 6 }}>
                <Text style={{ color: colors.teal, fontSize: 13, fontWeight: '600' }}>Forgot password?</Text>
              </Pressable>
            ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
