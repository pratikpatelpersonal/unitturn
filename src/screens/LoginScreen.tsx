import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../auth';
import { useStore } from '../store';
import { colors, radius } from '../theme';
import { Role, ROLES, ROLE_BLURB, ROLE_LABEL } from '../types';
import { Btn, Field, Label, Wordmark } from '../ui';

export function LoginScreen() {
  const { login, signUp } = useStore();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (m: 'signin' | 'signup') => {
    setMode(m);
    setError(null);
  };

  const submit = async (e = email, p = password) => {
    setBusy(true);
    setError(null);
    const err = mode === 'signup' && role ? await signUp({ name, email: e, password: p, role }) : await login(e, p);
    setBusy(false);
    if (err) setError(err);
  };

  const signup = mode === 'signup';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.navy }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ paddingTop: insets.top + 48, paddingBottom: 38, paddingHorizontal: 28, gap: 14 }}>
          <Wordmark light size={24} />
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 15, fontWeight: '300', letterSpacing: 0.3, lineHeight: 22 }}>
            Every move-in and move-out,{'\n'}documented from start to finish.
          </Text>
          <Text style={{ color: colors.teal, fontSize: 11, letterSpacing: 2.2, fontWeight: '700', marginTop: 6 }}>TEAM PORTAL</Text>
        </View>

        <View style={{ flex: 1, backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 24, gap: 18, paddingBottom: insets.bottom + 24 }}>
          <Text style={{ color: colors.navy, fontSize: 24, fontWeight: '300' }}>{signup ? 'Create your profile' : 'Sign in'}</Text>

          {signup ? <Field label="Full name" value={name} onChangeText={setName} placeholder="Jordan Lee" autoCapitalize="words" /> : null}

          {signup ? (
            <View style={{ gap: 8 }}>
              <Label>Your role</Label>
              {ROLES.map((r) => {
                const on = role === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setRole(r)}
                    style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: radius.md, borderWidth: 1.5, borderColor: on ? colors.navy : colors.border, backgroundColor: on ? colors.white : colors.white }}
                  >
                    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: on ? colors.navy : colors.faint, alignItems: 'center', justifyContent: 'center' }}>
                      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.navy }} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.navy, fontSize: 15, fontWeight: on ? '700' : '400' }}>{ROLE_LABEL[r]}</Text>
                      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1, lineHeight: 16 }}>{ROLE_BLURB[r]}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <Field
            label="Work email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="you@company.com"
            textContentType="username"
          />
          <View>
            <Field
              label={signup ? 'Create a password' : 'Password'}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!show}
              autoCapitalize="none"
              placeholder={signup ? '8+ characters, letters and a number' : '••••••••'}
              textContentType={signup ? 'newPassword' : 'password'}
              onSubmitEditing={() => submit()}
              error={error}
            />
            <Pressable onPress={() => setShow(!show)} style={{ position: 'absolute', right: 12, top: 31, padding: 4 }}>
              <Text style={{ color: colors.teal, fontSize: 12, fontWeight: '600' }}>{show ? 'HIDE' : 'SHOW'}</Text>
            </Pressable>
          </View>

          <Btn
            label={busy ? 'One moment…' : signup ? 'Create profile' : 'Sign in'}
            onPress={() => submit()}
            disabled={busy || !email || !password || (signup && (!name.trim() || !role))}
          />

          <Pressable onPress={() => switchMode(signup ? 'signin' : 'signup')} style={{ alignItems: 'center', padding: 4 }}>
            <Text style={{ color: colors.teal, fontSize: 13, fontWeight: '600' }}>
              {signup ? 'Already have a profile? Sign in' : 'New to the team? Create your profile'}
            </Text>
          </Pressable>

          {!signup ? (
            <View style={{ backgroundColor: colors.tealSoft, borderRadius: radius.md, padding: 14, gap: 8 }}>
              <Text style={{ color: colors.teal, fontWeight: '700', fontSize: 11, letterSpacing: 1.5 }}>DEMO · BEATRIZ PATEL</Text>
              <Text style={{ color: colors.navy, fontSize: 13 }}>Property Manager · sees everything and can preview each role.</Text>
              <View style={{ backgroundColor: colors.white, borderRadius: 8, padding: 10, gap: 2 }}>
                <Text style={{ color: colors.navy, fontSize: 13 }}>{DEMO_EMAIL}</Text>
                <Text style={{ color: colors.navy, fontSize: 13 }}>{DEMO_PASSWORD}</Text>
              </View>
              <Btn
                label="Sign in as Beatriz"
                kind="secondary"
                small
                onPress={() => {
                  setEmail(DEMO_EMAIL);
                  setPassword(DEMO_PASSWORD);
                  submit(DEMO_EMAIL, DEMO_PASSWORD);
                }}
              />
            </View>
          ) : null}

          <Text style={{ color: colors.faint, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
            Internal use only. Forgot your password? Ask your property manager.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
