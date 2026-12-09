import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { AuditEntry, Media, Role, Turn, User } from './types';

/**
 * Backend connection (Supabase). Both values are public by design: the anon key only
 * allows what the database security rules allow. When they're missing the app runs in
 * local demo mode (everything stays on the device), so nothing breaks before setup.
 */
const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const remoteEnabled = !!(URL && ANON);

export const sb: SupabaseClient | null = remoteEnabled
  ? createClient(URL, ANON, {
      auth: {
        storage: AsyncStorage as any,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: Platform.OS === 'web', // password-reset links open the website
      },
    })
  : null;

const BUCKET = 'proof';
export const REMOTE_PREFIX = 'sb://';

// ── row <-> app shapes ──
interface ProfileRow { id: string; team_id: string | null; name: string; email: string; role: Role; title: string; approved: boolean; active: boolean; created_at: string }
interface TurnRow { id: string; team_id: string; doc: Omit<Turn, 'audit'>; version: number }
interface AuditRow { id: string; turn_id: string; at: string; by: string; as_role: Role; kind: 'view' | 'update'; action: string; detail: string | null }

export const toUser = (p: ProfileRow): User => ({
  id: p.id, name: p.name, email: p.email, role: p.role, title: p.title || '', active: p.active,
  approved: p.approved, createdAt: Date.parse(p.created_at), hash: 'remote',
});
const toAudit = (a: AuditRow): AuditEntry => ({
  id: a.id, at: Date.parse(a.at), by: a.by, as: a.as_role, kind: a.kind, action: a.action, detail: a.detail ?? undefined,
});
const withoutAudit = (t: Turn): Omit<Turn, 'audit'> => { const { audit: _a, ...rest } = t; return rest; };

export interface TeamInfo { id: string; name: string; joinCode: string }

// ── auth ──
export async function currentProfile(): Promise<User | null> {
  if (!sb) return null;
  const { data: s } = await sb.auth.getSession();
  if (!s.session) return null;
  const { data } = await sb.from('profiles').select('*').eq('id', s.session.user.id).maybeSingle();
  return data ? toUser(data as ProfileRow) : null;
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await sb!.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (!error) return null;
  if (/confirm/i.test(error.message)) return 'Check your email and tap the confirmation link first.';
  if (/invalid/i.test(error.message)) return 'Incorrect email or password.';
  return error.message;
}

/** Call one of Turnip Crew's server functions; returns its JSON, or { error } with a readable message. */
async function callFn(name: string, body: Record<string, unknown>): Promise<any> {
  const { data, error } = await sb!.functions.invoke(name, { body });
  if (!error) return data;
  try { const j = await (error as any).context?.json(); if (j?.error) return { error: j.error }; } catch {}
  return { error: error.message || 'Could not reach the server. Check your connection.' };
}

/** Create a profile: start a new team (become its manager) or join one with its code (needs approval). */
export async function signUp(u: { name: string; email: string; password: string; role: Role; teamCode?: string; newTeam?: string }): Promise<{ error?: string; approved?: boolean }> {
  const r = await callFn('sign-up', u);
  return r?.error ? { error: r.error } : { approved: !!r?.approved };
}

/** Manager-only: add a teammate with a temporary password, or set someone's password. */
export const teamAdmin = async (body: Record<string, unknown>): Promise<string | null> => {
  const r = await callFn('team-admin', body);
  return r?.error ?? null;
};

export const signOut = () => sb?.auth.signOut();
export const sendReset = (email: string) =>
  sb!.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: 'https://unitturn.netlify.app' });

export async function changePassword(email: string, current: string, next: string): Promise<string | null> {
  const { error: e1 } = await sb!.auth.signInWithPassword({ email, password: current });
  if (e1) return 'Current password is incorrect.';
  const { error } = await sb!.auth.updateUser({ password: next });
  return error ? error.message : null;
}

export async function setNewPassword(next: string): Promise<string | null> {
  const { error } = await sb!.auth.updateUser({ password: next });
  return error ? error.message : null;
}

// ── data ──
export async function loadTeam(): Promise<{ team: TeamInfo | null; users: User[]; turns: Turn[]; reads: Record<string, number> }> {
  const [team, profiles, turns, audit, reads] = await Promise.all([
    sb!.from('teams').select('id,name,join_code').maybeSingle(),
    sb!.from('profiles').select('*').order('created_at'),
    sb!.from('turns').select('id,team_id,doc,version').order('created_at', { ascending: false }),
    sb!.from('audit').select('*').order('at'),
    sb!.from('reads').select('*'),
  ]);
  const byTurn: Record<string, AuditEntry[]> = {};
  for (const a of (audit.data ?? []) as AuditRow[]) (byTurn[a.turn_id] ??= []).push(toAudit(a));
  const r: Record<string, number> = {};
  for (const x of (reads.data ?? []) as { user_id: string; turn_id: string; at: string }[]) r[`${x.user_id}:${x.turn_id}`] = Date.parse(x.at);
  return {
    team: team.data ? { id: team.data.id, name: team.data.name, joinCode: team.data.join_code } : null,
    users: ((profiles.data ?? []) as ProfileRow[]).map(toUser),
    turns: ((turns.data ?? []) as TurnRow[]).map((t) => ({ ...t.doc, id: t.id, audit: byTurn[t.id] ?? [] })),
    reads: r,
  };
}

export async function loadTurn(id: string): Promise<Turn | null> {
  const [t, a] = await Promise.all([
    sb!.from('turns').select('id,doc').eq('id', id).maybeSingle(),
    sb!.from('audit').select('*').eq('turn_id', id).order('at'),
  ]);
  if (!t.data) return null;
  return { ...(t.data.doc as Turn), id, audit: ((a.data ?? []) as AuditRow[]).map(toAudit) };
}

export async function insertTurn(teamId: string, me: string, t: Turn) {
  const { error } = await sb!.from('turns').insert({ id: t.id, team_id: teamId, doc: withoutAudit(t), created_by: me });
  if (error) throw error;
  await appendAudit(teamId, t.id, t.audit);
}

/** Apply fn to the latest saved copy and write it only if nobody changed it meanwhile. */
export async function updateTurn(id: string, fn: (t: Turn) => Turn) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await sb!.from('turns').select('doc,version').eq('id', id).single();
    if (error) throw error;
    const next = fn({ ...(data.doc as Turn), id, audit: [] });
    const { data: upd, error: e2 } = await sb!
      .from('turns')
      .update({ doc: withoutAudit(next), version: data.version + 1 })
      .eq('id', id)
      .eq('version', data.version)
      .select('id');
    if (e2) throw e2;
    if (upd && upd.length) return;
  }
  throw new Error('Could not save: the unit kept changing. Pull to refresh and try again.');
}

export async function appendAudit(teamId: string, turnId: string, entries: AuditEntry[]) {
  if (!entries.length) return;
  const { error } = await sb!.from('audit').insert(
    entries.map((a) => ({ id: a.id, team_id: teamId, turn_id: turnId, by: a.by, as_role: a.as, kind: a.kind, action: a.action, detail: a.detail ?? null })),
  );
  if (error) throw error;
}

export const markRead = (userId: string, turnId: string) =>
  sb!.from('reads').upsert({ user_id: userId, turn_id: turnId, at: new Date().toISOString() });

export const updateProfile = (id: string, patch: Partial<Pick<ProfileRow, 'approved' | 'active' | 'role' | 'title'>>) =>
  sb!.from('profiles').update(patch).eq('id', id);

/** Live updates: any change to this team's units, audit trail or people. */
export function subscribe(teamId: string, on: { turn: (id: string) => void; people: () => void }) {
  const ch = sb!
    .channel('team-' + teamId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'turns', filter: `team_id=eq.${teamId}` }, (p: any) => on.turn((p.new?.id ?? p.old?.id) as string))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'audit', filter: `team_id=eq.${teamId}` }, (p: any) => on.turn(p.new.turn_id as string))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `team_id=eq.${teamId}` }, () => on.people())
    .subscribe();
  return () => { sb!.removeChannel(ch); };
}

// ── proof media ──
/** Upload a local photo/video; returns the sb:// reference stored in the record. */
export async function uploadMedia(teamId: string, m: Media): Promise<string | null> {
  if (!m.uri || m.uri.startsWith(REMOTE_PREFIX)) return null;
  const ext = m.kind === 'video' ? 'mp4' : 'jpg';
  const path = `${teamId}/${m.id}.${ext}`;
  const body = await (await fetch(m.uri)).arrayBuffer();
  const { error } = await sb!.storage.from(BUCKET).upload(path, body, {
    contentType: m.kind === 'video' ? 'video/mp4' : 'image/jpeg',
    upsert: true,
  });
  if (error) throw error;
  return REMOTE_PREFIX + path;
}

const signed = new Map<string, { url: string; until: number }>();
/** Turn an sb:// reference into a short-lived viewing URL (cached). */
export async function viewUrl(uri: string): Promise<string> {
  if (!uri.startsWith(REMOTE_PREFIX) || !sb) return uri;
  const hit = signed.get(uri);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(uri.slice(REMOTE_PREFIX.length), 3600);
  if (error || !data) throw error ?? new Error('No URL');
  signed.set(uri, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}
