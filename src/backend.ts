import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { AuditEntry, Media, Role, Settings, Turn, User } from './types';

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

export interface TeamInfo { id: string; name: string; joinCode: string; settings: Partial<Settings> }
interface InviteRow { id: string; email: string; name: string; role: Role; title: string; code: string; invited_by: string | null; invited_at: string }
/** Pending invites show in the team list as people who haven't joined yet (ids prefixed "inv:"). */
export const INVITE_PREFIX = 'inv:';
const inviteToUser = (i: InviteRow): User => ({
  id: INVITE_PREFIX + i.id, name: i.name, email: i.email, role: i.role, title: i.title, active: true,
  createdAt: Date.parse(i.invited_at), inviteCode: i.code, invitedAt: Date.parse(i.invited_at), invitedBy: i.invited_by ?? undefined,
});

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

/** Manager-only: set someone's password, or cancel an invite. */
export const teamAdmin = async (body: Record<string, unknown>): Promise<string | null> => {
  const r = await callFn('team-admin', body);
  return r?.error ?? null;
};

/** Manager-only: invite (or re-invite) a person; the server makes the one-time code. */
export async function invite(body: { action: 'invite' | 'resend_invite'; name?: string; email?: string; role?: Role; title?: string; invite_id?: string }): Promise<{ error?: string; id?: string }> {
  const r = await callFn('team-admin', body);
  return r?.error ? { error: r.error } : { id: INVITE_PREFIX + r.id };
}

/** Invitee joins with the emailed code and chooses a password. */
export async function acceptInvite(email: string, code: string, password: string): Promise<string | null> {
  const r = await callFn('sign-up', { email, inviteCode: code, password });
  return r?.error ?? null;
}

/** Property Manager saves the team's rules and settings. */
export async function saveSettings(teamId: string, settings: Settings) {
  const { error } = await sb!.from('teams').update({ settings, name: settings.team.name || undefined }).eq('id', teamId);
  if (error) throw error;
}

export const signOut = () => sb?.auth.signOut();

export async function changePassword(email: string, current: string, next: string): Promise<string | null> {
  const { error: e1 } = await sb!.auth.signInWithPassword({ email, password: current });
  if (e1) return 'Current password is incorrect.';
  const { error } = await sb!.auth.updateUser({ password: next });
  return error ? error.message : null;
}

/** Forgot password: email the person a one-time code (the recovery email template shows {{ .Token }}). */
export async function sendResetCode(email: string): Promise<string | null> {
  const { error } = await sb!.auth.resetPasswordForEmail(email.trim().toLowerCase());
  if (!error) return null;
  if (/rate|seconds|too many/i.test(error.message)) return 'Too many requests. Wait a minute and try again.';
  return error.message;
}

/** Forgot password: check the emailed code, then set the new password (this also signs the person in). */
export async function resetWithCode(email: string, code: string, next: string): Promise<string | null> {
  const { error } = await sb!.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'recovery' });
  if (error) return 'That code is wrong or has expired. Request a new one.';
  const { error: e2 } = await sb!.auth.updateUser({ password: next });
  return e2 ? e2.message : null;
}

export async function setNewPassword(next: string): Promise<string | null> {
  const { error } = await sb!.auth.updateUser({ password: next });
  return error ? error.message : null;
}

// ── data ──
const INVITES_Q = () => sb!.from('invites').select('id,email,name,role,title,code,invited_by,invited_at').is('accepted_at', null).is('cancelled_at', null).order('invited_at');
const readsMap = (rows: { user_id: string; turn_id: string; at: string }[]) => {
  const r: Record<string, number> = {};
  for (const x of rows) r[`${x.user_id}:${x.turn_id}`] = Date.parse(x.at);
  return r;
};

export async function loadTeam(): Promise<{ team: TeamInfo | null; users: User[]; turns: Turn[]; reads: Record<string, number> }> {
  const [team, profiles, turns, audit, reads, invites] = await Promise.all([
    sb!.from('teams').select('id,name,join_code,settings').maybeSingle(),
    sb!.from('profiles').select('*').order('created_at'),
    sb!.from('turns').select('id,team_id,doc,version').order('created_at', { ascending: false }),
    sb!.from('audit').select('*').order('at'),
    sb!.from('reads').select('*'),
    INVITES_Q(),
  ]);
  // A failed query must not look like an empty team (that would sign the person out).
  for (const r of [team, profiles, turns, audit, reads, invites]) if (r.error) throw r.error;
  const byTurn: Record<string, AuditEntry[]> = {};
  for (const a of (audit.data ?? []) as AuditRow[]) (byTurn[a.turn_id] ??= []).push(toAudit(a));
  return {
    team: team.data ? { id: team.data.id, name: team.data.name, joinCode: team.data.join_code, settings: { ...(team.data.settings ?? {}), team: { name: team.data.name } } } : null,
    users: [...((profiles.data ?? []) as ProfileRow[]).map(toUser), ...((invites.data ?? []) as InviteRow[]).map(inviteToUser)],
    turns: ((turns.data ?? []) as TurnRow[]).map((t) => ({ ...t.doc, id: t.id, audit: byTurn[t.id] ?? [] })),
    reads: readsMap((reads.data ?? []) as any),
  };
}

/** Just the people (profiles + pending invites): used when a teammate joins or an invite changes. */
export async function loadPeople(): Promise<User[]> {
  const [profiles, invites] = await Promise.all([sb!.from('profiles').select('*').order('created_at'), INVITES_Q()]);
  if (profiles.error) throw profiles.error;
  if (invites.error) throw invites.error;
  return [...((profiles.data ?? []) as ProfileRow[]).map(toUser), ...((invites.data ?? []) as InviteRow[]).map(inviteToUser)];
}

/** Just the read markers: used when someone reads a thread. */
export async function loadReads(): Promise<Record<string, number>> {
  const { data, error } = await sb!.from('reads').select('*');
  if (error) throw error;
  return readsMap((data ?? []) as any);
}

/** Just the team row (name + settings). */
export async function loadTeamInfo(): Promise<TeamInfo | null> {
  const { data, error } = await sb!.from('teams').select('id,name,join_code,settings').maybeSingle();
  if (error) throw error;
  return data ? { id: data.id, name: data.name, joinCode: data.join_code, settings: { ...(data.settings ?? {}), team: { name: data.name } } } : null;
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
export function subscribe(teamId: string, on: { turn: (id: string) => void; people: () => void; reads: () => void; team: () => void; status?: (status: string) => void }) {
  const turnId = (p: any) => p?.new?.id ?? p?.old?.id ?? p?.new?.turn_id;
  const ch = sb!
    .channel('team-' + teamId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'turns', filter: `team_id=eq.${teamId}` }, (p: any) => { const id = turnId(p); if (id) on.turn(id); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'audit', filter: `team_id=eq.${teamId}` }, (p: any) => { const id = p?.new?.turn_id; if (id) on.turn(id); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `team_id=eq.${teamId}` }, () => on.people())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'invites', filter: `team_id=eq.${teamId}` }, () => on.people())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reads' }, () => on.reads())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'teams', filter: `id=eq.${teamId}` }, () => on.team())
    .subscribe((status) => { on.status?.(status); });
  return () => { sb!.removeChannel(ch); };
}

// ── proof media ──
/** Upload a local photo/video; returns the sb:// reference stored in the record. */
const EXT_TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', webm: 'video/webm', '3gp': 'video/3gpp' };
const TYPE_EXT: Record<string, string> = Object.fromEntries(Object.entries(EXT_TYPES).map(([e, t]) => [t, e]));
export async function uploadMedia(teamId: string, m: Media): Promise<string | null> {
  if (!m.uri || m.uri.startsWith(REMOTE_PREFIX)) return null;
  // Read the file as bytes. (Response.blob() exists on the web but React Native's Blob has no
  // arrayBuffer(), so go straight to arrayBuffer(), which works on iOS, Android and the web.)
  const res = await fetch(m.uri);
  const body = await res.arrayBuffer();
  const fromExt = EXT_TYPES[(m.uri.split('?')[0].split('.').pop() ?? '').toLowerCase()];
  const header = (res.headers.get('content-type') ?? '').split(';')[0].trim();
  const fallback = m.kind === 'video' ? 'video/mp4' : 'image/jpeg';
  const type = header && header !== 'application/octet-stream' ? header : fromExt ?? fallback;
  const path = `${teamId}/${m.id}.${TYPE_EXT[type] ?? (m.kind === 'video' ? 'mp4' : 'jpg')}`;
  const { error } = await sb!.storage.from(BUCKET).upload(path, body, { contentType: type });
  if (error && !/already exists|duplicate/i.test(error.message)) throw error; // a retry of a finished upload is fine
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
