import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { hashPassword, newSalt, validatePassword, validEmail } from './auth';
import { buildSeed } from './seed';
import * as api from './backend';
import { remoteEnabled } from './backend';
import { Platform } from 'react-native';
import {
  AppData, AuditEntry, DraftMedia, Issue, IssueStatus, Media, Message, Priority, Role, ROLES, ROLE_LABEL, Turn, TurnType, User,
} from './types';
import {
  buildItems, canDoItem, canFix, canStartTurn, canVerify, currentStageKey, isComplete, lockReason, proofOk, stageDef, TYPE_LABEL, uid, DONE_LABEL,
} from './workflow';

const DATA_KEY = 'unitturn.data.v4';
const SESSION_KEY = 'unitturn.session.v5';

type Result = string | null; // null = success, string = error message

interface Store {
  ready: boolean;
  data: AppData;
  me: User | null;
  /** The role the signed-in person is currently acting as (managers can preview other roles). */
  role: Role | null;
  nameOf: (userId: string) => string;
  login: (email: string, password: string) => Promise<Result>;
  logout: () => void;
  addUser: (u: { name: string; email: string; role: Role; title: string; password: string }) => Promise<Result>;
  setUserActive: (id: string, active: boolean) => void;
  setUserPassword: (id: string, password: string) => Promise<Result>;
  changePassword: (current: string, next: string) => Promise<Result>;
  setViewAs: (r: Role | null) => void;
  resetDemo: () => Promise<void>;
  createTurn: (t: { type: TurnType; unit: string; plan: string; person: string; date: string }) => { error?: string; id?: string };
  addItemMedia: (turnId: string, itemId: string, media: DraftMedia[]) => void;
  removeItemMedia: (turnId: string, itemId: string, mediaId: string) => void;
  completeItem: (turnId: string, itemId: string, note?: string) => Result;
  reopenItem: (turnId: string, itemId: string) => void;
  createIssue: (
    turnId: string,
    i: { title: string; room: string; priority: Priority; description?: string; media: DraftMedia[] },
  ) => { error?: string; id?: string };
  addIssueMedia: (turnId: string, issueId: string, side: 'before' | 'after', media: DraftMedia[]) => void;
  issueAction: (turnId: string, issueId: string, action: 'start' | 'resolve' | 'verify' | 'reopen', note?: string) => Result;
  addComment: (turnId: string, issueId: string, text: string) => void;
  postMessage: (turnId: string, text: string, mentions: Role[], media: DraftMedia[]) => void;
  recordView: (turnId: string) => void;
  markRead: (turnId: string) => void;
  signUp: (u: { name: string; email: string; role: Role; password: string; teamCode?: string; newTeam?: string }) => Promise<Result>;
  unread: (turnId: string) => number;
  /** true when connected to the shared backend (real accounts, shared data). */
  remote: boolean;
  /** last save/sync problem, shown as a banner; null when all is well */
  syncError: string | null;
  clearSyncError: () => void;
  /** opened from a password-reset email: the person must choose a new password */
  recovery: boolean;
  finishRecovery: (password: string) => Promise<Result>;
  sendPasswordReset: (email: string) => Promise<Result>;
  approveUser: (id: string, approve: boolean) => void;
  refresh: () => Promise<void>;
}

const empty: AppData = { users: [], turns: [], reads: {}, viewAs: null, version: 1 };
const Ctx = createContext<Store>(null as unknown as Store);
export const useStore = () => useContext(Ctx);

function stampMedia(drafts: DraftMedia[], by: string): Media[] {
  return drafts.map((d) => ({ ...d, id: uid(), by, at: Date.now() }));
}

/** Swap a local photo/video path for its uploaded copy wherever it appears in a turn. */
function replaceMediaUri(t: Turn, id: string, uri: string): Turn {
  const swap = (ms: Media[]) => ms.map((m) => (m.id === id ? { ...m, uri } : m));
  return {
    ...t,
    items: t.items.map((i) => ({ ...i, media: swap(i.media) })),
    issues: t.issues.map((x) => ({ ...x, before: swap(x.before), after: swap(x.after) })),
    messages: t.messages.map((m) => ({ ...m, media: swap(m.media) })),
  };
}

function sys(text: string, mentions: Role[] = []): Message {
  return { id: uid(), by: 'system', at: Date.now(), text, mentions, system: true, media: [] };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData>(empty);
  const [meId, setMeId] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const attempts = useRef({ n: 0, until: 0 });
  const [syncError, setSyncError] = useState<string | null>(null);
  const saveQueue = useRef(new Map<string, Promise<void>>());
  const [recovery, setRecovery] = useState(false);
  const fail = (e: unknown) => setSyncError(e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as any).message) : 'Could not save. Check your connection.');

  /** Load everything for the signed-in member's team (backend mode). */
  const loadRemote = useCallback(async (): Promise<Result> => {
    const prof = await api.currentProfile();
    if (!prof) return 'Could not load your profile.';
    if (!prof.approved) { await api.signOut(); return 'Your profile is waiting for your property manager to approve it.'; }
    if (!prof.active) { await api.signOut(); return 'This account has been deactivated. Contact your property manager.'; }
    const t = await api.loadTeam();
    if (!t.team) { await api.signOut(); return 'Your account is not linked to a team yet. Ask your property manager for the team code.'; }
    setData((d) => ({ ...d, users: t.users, turns: t.turns, reads: t.reads, team: t.team, viewAs: null }));
    setMeId(prof.id);
    return null;
  }, []);

  // Live updates from teammates (backend mode).
  const teamId = data.team?.id;
  useEffect(() => {
    if (!remoteEnabled || !teamId || !meId) return;
    const pending = new Map<string, ReturnType<typeof setTimeout>>();
    const reloadTurn = (id: string) => {
      clearTimeout(pending.get(id));
      pending.set(id, setTimeout(async () => {
        try {
          const t = await api.loadTurn(id);
          setData((d) => {
            if (!t) return { ...d, turns: d.turns.filter((x) => x.id !== id) };
            const has = d.turns.some((x) => x.id === id);
            return { ...d, turns: has ? d.turns.map((x) => (x.id === id ? t : x)) : [t, ...d.turns] };
          });
        } catch (e) { fail(e); }
      }, 250));
    };
    const reloadPeople = async () => {
      try { const t = await api.loadTeam(); setData((d) => ({ ...d, users: t.users })); } catch (e) { fail(e); }
    };
    const off = api.subscribe(teamId, { turn: reloadTurn, people: reloadPeople });
    return () => { off(); pending.forEach(clearTimeout); };
  }, [teamId, meId]);

  // ── boot ──
  useEffect(() => {
    (async () => {
      if (remoteEnabled) {
        api.sb!.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') setRecovery(true); });
        try { if (await api.currentProfile()) await loadRemote(); } catch (e) { fail(e); }
        setReady(true);
        return;
      }
      let loaded: AppData | null = null;
      try {
        const raw = await AsyncStorage.getItem(DATA_KEY);
        if (raw) loaded = JSON.parse(raw) as AppData;
      } catch {}
      if (!loaded) loaded = await buildSeed();
      setData(loaded);
      try {
        const sid = await AsyncStorage.getItem(SESSION_KEY);
        if (sid && loaded.users.some((u) => u.id === sid && u.active && u.hash)) setMeId(sid);
      } catch {}
      setReady(true);
    })();
  }, []);

  // ── persist ──
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      AsyncStorage.setItem(DATA_KEY, JSON.stringify(data)).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [data, ready]);

  const me = useMemo(() => data.users.find((u) => u.id === meId) ?? null, [data.users, meId]);
  const role: Role | null = me ? (me.role === 'manager' && data.viewAs ? data.viewAs : me.role) : null;
  const nameOf = useCallback(
    (id: string) => (id === 'system' ? 'Turnip Crew' : data.users.find((u) => u.id === id)?.name ?? 'Former member'),
    [data.users],
  );

  /** One audit-trail entry stamped with who did it, the role they acted as, and when. */
  const aud = (kind: AuditEntry['kind'], action: string, detail?: string): AuditEntry => ({
    id: uid(), at: Date.now(), by: meId ?? 'unknown', as: role ?? 'manager', kind, action, detail,
  });

  const mapTurn = useCallback((turnId: string, fn: (t: Turn) => Turn) => {
    const before = dataRef.current.turns.find((t) => t.id === turnId);
    setData((d) => ({ ...d, turns: d.turns.map((t) => (t.id === turnId ? fn(t) : t)) }));
    const team = dataRef.current.team?.id;
    if (!remoteEnabled || !team || !before) return;
    // New audit entries go to the append-only audit table; the rest of the record is saved
    // by re-applying the same change to the latest server copy.
    const after = fn(before);
    const added = after.audit.filter((a) => !before.audit.some((b) => b.id === a.id));
    const { audit: _x, ...b0 } = before;
    const { audit: _y, ...a0 } = after;
    const docChanged = JSON.stringify(b0) !== JSON.stringify(a0);
    // Saves for one unit run strictly in order.
    const prev = saveQueue.current.get(turnId) ?? Promise.resolve();
    const job = prev.then(async () => {
      try {
        if (docChanged) await api.updateTurn(turnId, fn);
        await api.appendAudit(team, turnId, added);
      } catch (e) { fail(e); }
    });
    saveQueue.current.set(turnId, job);
  }, []);

  /** Upload newly attached photos/videos, then point the record at the stored copies. */
  const uploadMedia = (turnId: string, media: Media[]) => {
    const team = dataRef.current.team?.id;
    if (!remoteEnabled || !team) return;
    media.forEach(async (m) => {
      try {
        const ref = await api.uploadMedia(team, m);
        if (ref) mapTurn(turnId, (t) => replaceMediaUri(t, m.id, ref));
      } catch (e) { fail(e); }
    });
  };

  /** Adds a system message when a stage finishes or the whole turn completes. */
  const withStageMessages = (before: Turn, after: Turn): Turn => {
    const msgs: Message[] = [];
    const b = currentStageKey(before);
    const a = currentStageKey(after);
    if (b && b !== a) {
      const label = stageDef(after, b).label;
      msgs.push(sys(a ? `“${label}” complete. Now in “${stageDef(after, a).label}”.` : `“${label}” complete.`, a ? [stageDef(after, a).owner] : []));
    }
    if (!isComplete(before) && isComplete(after)) {
      msgs.push(sys(`Unit ${after.unit}: ${DONE_LABEL[after.type]}. Every task has proof on file.`, ['manager']));
    }
    return msgs.length ? { ...after, messages: [...after.messages, ...msgs] } : after;
  };

  const store: Store = {
    ready,
    data,
    me,
    role,
    nameOf,
    remote: remoteEnabled,
    syncError,
    clearSyncError: () => setSyncError(null),
    recovery,

    async refresh() {
      if (!remoteEnabled || !meId) return;
      try { const t = await api.loadTeam(); setData((d) => ({ ...d, users: t.users, turns: t.turns, reads: t.reads, team: t.team })); }
      catch (e) { fail(e); }
    },

    async finishRecovery(password) {
      const pwErr = validatePassword(password);
      if (pwErr) return pwErr;
      const e = await api.setNewPassword(password);
      if (e) return e;
      setRecovery(false);
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.history.replaceState(null, '', '/');
      return loadRemote();
    },

    async sendPasswordReset(email) {
      if (!remoteEnabled) return 'Ask your property manager to reset your password.';
      if (!validEmail(email)) return 'Enter your work email above first.';
      const { error } = await api.sendReset(email);
      return error ? error.message : null;
    },

    approveUser(id, approve) {
      if (!remoteEnabled || role !== 'manager') return;
      setData((d) => ({ ...d, users: d.users.map((u) => (u.id === id ? { ...u, approved: approve, active: approve ? true : u.active } : u)) }));
      api.updateProfile(id, approve ? { approved: true, active: true } : { approved: false }).then(({ error }) => error && fail(error));
    },

    async login(email, password) {
      if (remoteEnabled) {
        if (!validEmail(email)) return 'Enter a valid email address.';
        const e = await api.signIn(email, password);
        if (e) return e;
        try { return await loadRemote(); } catch (err) { await api.signOut(); return err instanceof Error ? err.message : 'Could not load your team.'; }
      }
      const now = Date.now();
      if (attempts.current.until > now) {
        return `Too many attempts. Try again in ${Math.ceil((attempts.current.until - now) / 1000)}s.`;
      }
      const user = dataRef.current.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      const fail = () => {
        attempts.current.n += 1;
        if (attempts.current.n >= 5) {
          attempts.current = { n: 0, until: Date.now() + 30000 };
          return 'Too many attempts. Try again in 30s.';
        }
        return 'Incorrect email or password.';
      };
      if (!user) return fail();
      if (!user.hash || !user.salt) return 'This account has no password yet. Ask your property manager to set one.';
      if (!user.active) return 'This account has been deactivated. Contact your property manager.';
      const h = await hashPassword(password, user.salt);
      if (h !== user.hash) return fail();
      attempts.current = { n: 0, until: 0 };
      setMeId(user.id);
      AsyncStorage.setItem(SESSION_KEY, user.id).catch(() => {});
      return null;
    },

    logout() {
      if (remoteEnabled) { api.signOut(); setData(empty); }
      setMeId(null);
      AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
      setData((d) => ({ ...d, viewAs: null }));
    },

    async signUp(u) {
      if (!u.name.trim()) return 'Enter your name.';
      if (!validEmail(u.email)) return 'Enter a valid email address.';
      if (!u.newTeam && !ROLES.includes(u.role)) return 'Choose your role.';
      if (!remoteEnabled && dataRef.current.users.some((x) => x.email.toLowerCase() === u.email.trim().toLowerCase())) return 'That email already has a profile. Sign in instead.';
      const pwErr = validatePassword(u.password);
      if (pwErr) return pwErr;
      if (remoteEnabled) {
        if (!u.newTeam?.trim() && !u.teamCode?.trim()) return 'Enter the team code from your property manager.';
        const r = await api.signUp({ name: u.name, email: u.email, password: u.password, role: u.role, teamCode: u.teamCode, newTeam: u.newTeam });
        if (r.error) return r.error;
        if (!r.approved) return 'PENDING'; // joined a team: wait for the manager to approve
        const e = await api.signIn(u.email, u.password);
        if (e) return e;
        return loadRemote();
      }
      const salt = newSalt();
      const hash = await hashPassword(u.password, salt);
      const user: User = {
        id: 'u_' + uid(), name: u.name.trim(), email: u.email.trim().toLowerCase(), role: u.role, title: ROLE_LABEL[u.role],
        salt, hash, active: true, createdAt: Date.now(),
      };
      setData((d) => ({ ...d, users: [...d.users, user], viewAs: null }));
      setMeId(user.id);
      AsyncStorage.setItem(SESSION_KEY, user.id).catch(() => {});
      return null;
    },

    async addUser(u) {
      if (role !== 'manager') return 'Only the property manager can add team members.';
      if (remoteEnabled) {
        if (!validEmail(u.email)) return 'Enter a valid email address.';
        const pwErr = validatePassword(u.password);
        if (pwErr) return pwErr;
        const e = await api.teamAdmin({ action: 'create_member', ...u });
        if (e) return e;
        try { const t = await api.loadTeam(); setData((d) => ({ ...d, users: t.users })); } catch (err) { fail(err); }
        return null;
      }
      if (!u.name.trim()) return 'Enter a name.';
      if (!validEmail(u.email)) return 'Enter a valid email address.';
      if (dataRef.current.users.some((x) => x.email.toLowerCase() === u.email.trim().toLowerCase())) return 'That email already has an account.';
      const pwErr = validatePassword(u.password);
      if (pwErr) return pwErr;
      const salt = newSalt();
      const hash = await hashPassword(u.password, salt);
      const user: User = {
        id: 'u_' + uid(),
        name: u.name.trim(),
        email: u.email.trim().toLowerCase(),
        role: u.role,
        title: u.title.trim() || ROLE_LABEL[u.role],
        salt,
        hash,
        active: true,
        createdAt: Date.now(),
      };
      setData((d) => ({ ...d, users: [...d.users, user] }));
      return null;
    },

    setUserActive(id, active) {
      if (id === meId) return;
      setData((d) => ({ ...d, users: d.users.map((u) => (u.id === id ? { ...u, active } : u)) }));
      if (remoteEnabled) api.updateProfile(id, { active }).then(({ error }) => error && fail(error));
    },

    async setUserPassword(id, password) {
      if (remoteEnabled) {
        const pwErr = validatePassword(password);
        if (pwErr) return pwErr;
        return api.teamAdmin({ action: 'set_password', user_id: id, password });
      }
      const pwErr = validatePassword(password);
      if (pwErr) return pwErr;
      const salt = newSalt();
      const hash = await hashPassword(password, salt);
      setData((d) => ({ ...d, users: d.users.map((u) => (u.id === id ? { ...u, salt, hash } : u)) }));
      return null;
    },

    async changePassword(current, next) {
      if (remoteEnabled) {
        if (!me) return 'Not signed in.';
        const pwErr = validatePassword(next);
        if (pwErr) return pwErr;
        return api.changePassword(me.email, current, next);
      }
      if (!me || !me.salt) return 'Not signed in.';
      if ((await hashPassword(current, me.salt)) !== me.hash) return 'Current password is incorrect.';
      const pwErr = validatePassword(next);
      if (pwErr) return pwErr;
      const salt = newSalt();
      const hash = await hashPassword(next, salt);
      setData((d) => ({ ...d, users: d.users.map((u) => (u.id === me.id ? { ...u, salt, hash } : u)) }));
      return null;
    },

    setViewAs(r) {
      setData((d) => ({ ...d, viewAs: r }));
    },

    async resetDemo() {
      if (remoteEnabled) return;
      const fresh = await buildSeed();
      // keep any members the manager added so logins still work
      const extra = dataRef.current.users.filter((u) => !fresh.users.some((f) => f.id === u.id));
      setData({ ...fresh, users: [...fresh.users, ...extra] });
    },

    createTurn(t) {
      if (!role || !canStartTurn(role)) return { error: 'Only leasing agents or property managers can start a turn.' };
      if (!t.unit.trim()) return { error: 'Enter a unit number.' };
      if (dataRef.current.turns.some((x) => x.unit.toLowerCase() === t.unit.trim().toLowerCase() && !isComplete(x))) {
        return { error: `Unit ${t.unit.trim()} already has an active turn.` };
      }
      const id = 't_' + uid();
      const unit = t.unit.trim().toUpperCase();
      const turn: Turn = {
        id,
        type: t.type,
        unit,
        plan: t.plan.trim() || '—',
        person: t.person.trim() || (t.type === 'move_out' ? 'Outgoing resident' : 'Incoming resident'),
        date: t.date,
        createdAt: Date.now(),
        createdBy: me!.id,
        items: buildItems(t.type, id),
        issues: [],
        messages: [sys(`${TYPE_LABEL[t.type]} turn started for ${unit}. ${t.type === 'move_out' ? 'The assistant property manager kicks off with notice & scheduling.' : 'Maintenance kicks off with the pre-move-in check.'}`, [t.type === 'move_out' ? 'assistant' : 'maintenance'])],
        audit: [aud('update', 'Created turn', `${TYPE_LABEL[t.type]} · Unit ${unit}`)],
      };
      setData((d) => ({ ...d, turns: [turn, ...d.turns] }));
      const team = dataRef.current.team?.id;
      if (remoteEnabled && team) saveQueue.current.set(id, api.insertTurn(team, me!.id, turn).catch(fail));
      return { id };
    },

    addItemMedia(turnId, itemId, media) {
      if (!me) return;
      const stamped = stampMedia(media, me.id);
      uploadMedia(turnId, stamped);
      mapTurn(turnId, (t) => ({
        ...t,
        items: t.items.map((i) => (i.id === itemId ? { ...i, media: [...i.media, ...stamped] } : i)),
        audit: [...t.audit, aud('update', `Attached proof (${stamped.length})`, t.items.find((i) => i.id === itemId)?.text)],
      }));
    },

    removeItemMedia(turnId, itemId, mediaId) {
      mapTurn(turnId, (t) => ({
        ...t,
        items: t.items.map((i) => (i.id === itemId && !i.done ? { ...i, media: i.media.filter((m) => m.id !== mediaId) } : i)),
        audit: [...t.audit, aud('update', 'Removed proof', t.items.find((i) => i.id === itemId)?.text)],
      }));
    },

    completeItem(turnId, itemId, note) {
      const turn = dataRef.current.turns.find((t) => t.id === turnId);
      const item = turn?.items.find((i) => i.id === itemId);
      if (!turn || !item || !me || !role) return 'Task not found.';
      if (!canDoItem(role, item)) return `This task belongs to ${ROLE_LABEL[item.owner]}.`;
      const lock = lockReason(turn, item);
      if (lock) return lock + '.';
      if (!proofOk(item)) return item.proof === 'video' ? 'Attach a video as proof first.' : item.proof === 'photo' ? 'Attach a photo as proof first.' : 'Attach a photo or video as proof first.';
      mapTurn(turnId, (t) => {
        const next: Turn = {
          ...t,
          items: t.items.map((i) => (i.id === itemId ? { ...i, done: true, doneBy: me.id, doneAs: role, doneAt: Date.now(), note: note?.trim() || undefined } : i)),
          audit: [...t.audit, aud('update', 'Completed task', item.text)],
        };
        return withStageMessages(t, next);
      });
      return null;
    },

    reopenItem(turnId, itemId) {
      if (role !== 'manager') return;
      mapTurn(turnId, (t) => {
        const text = t.items.find((i) => i.id === itemId)?.text;
        return {
          ...t,
          items: t.items.map((i) => (i.id === itemId ? { ...i, done: false, doneBy: undefined, doneAs: undefined, doneAt: undefined } : i)),
          messages: [...t.messages, sys(`${me?.name} reopened a task: “${text}”.`)],
          audit: [...t.audit, aud('update', 'Reopened task', text)],
        };
      });
    },

    createIssue(turnId, i) {
      if (!me) return { error: 'Not signed in.' };
      if (!i.title.trim()) return { error: 'Give the issue a short title.' };
      if (i.media.length === 0) return { error: 'Add at least one photo or video of the problem.' };
      const issue: Issue = {
        id: 'is_' + uid(),
        title: i.title.trim(),
        room: i.room,
        priority: i.priority,
        description: i.description?.trim() || undefined,
        status: 'open',
        assignee: 'maintenance',
        before: (() => { const b = stampMedia(i.media, me.id); setTimeout(() => uploadMedia(turnId, b), 0); return b; })(),
        after: [],
        comments: [],
        createdBy: me.id,
        createdAt: Date.now(),
      };
      mapTurn(turnId, (t) => ({
        ...t,
        issues: [...t.issues, issue],
        messages: [...t.messages, { ...sys(`${me.name} reported ${i.priority === 'urgent' ? 'an URGENT ' : 'an '}issue: ${issue.title} (${issue.room}).`, ['maintenance']), by: me.id, system: false }],
        audit: [...t.audit, aud('update', 'Reported issue', `${issue.title} (${issue.room})`)],
      }));
      return { id: issue.id };
    },

    addIssueMedia(turnId, issueId, side, media) {
      if (!me) return;
      const stamped = stampMedia(media, me.id);
      uploadMedia(turnId, stamped);
      mapTurn(turnId, (t) => ({
        ...t,
        issues: t.issues.map((x) => (x.id === issueId ? { ...x, [side]: [...x[side], ...stamped] } : x)),
        audit: [...t.audit, aud('update', `Added “${side}” proof (${stamped.length})`, t.issues.find((x) => x.id === issueId)?.title)],
      }));
    },

    issueAction(turnId, issueId, action, note) {
      const turn = dataRef.current.turns.find((t) => t.id === turnId);
      const issue = turn?.issues.find((x) => x.id === issueId);
      if (!turn || !issue || !me || !role) return 'Issue not found.';
      const fixer = canFix(role);
      const checker = canVerify(role);
      let status: IssueStatus = issue.status;
      const patch: Partial<Issue> = {};
      let text = '';
      let auditAction = '';
      let mentions: Role[] = [];
      const now = Date.now();
      if (action === 'start') {
        if (!fixer) return 'Only the maintenance crew can start work on an issue.';
        status = 'in_progress';
        patch.startedAt = now;
        patch.startedBy = me.id;
        text = `${me.name} started work on “${issue.title}”.`;
        auditAction = 'Started work on issue';
      } else if (action === 'resolve') {
        if (!fixer) return 'Only the maintenance crew can mark an issue fixed.';
        if (issue.after.length === 0) return 'Attach an “after” photo or video as proof of the fix.';
        status = 'resolved';
        patch.resolvedAt = now;
        patch.resolvedBy = me.id;
        if (!issue.startedAt) { patch.startedAt = now; patch.startedBy = me.id; }
        text = `${me.name} fixed “${issue.title}”. Needs verification.`;
        auditAction = 'Marked issue fixed';
        mentions = ['leasing', 'assistant'];
      } else if (action === 'verify') {
        if (!checker) return 'Leasing agents and property managers verify fixes.';
        status = 'verified';
        patch.verifiedAt = now;
        patch.verifiedBy = me.id;
        text = `${me.name} verified the fix for “${issue.title}”.`;
        auditAction = 'Verified fix';
      } else {
        if (!checker) return 'Leasing agents and property managers can send a fix back.';
        status = 'in_progress';
        patch.resolvedAt = undefined;
        patch.resolvedBy = undefined;
        text = `${me.name} sent “${issue.title}” back${note ? `: ${note}` : '.'}`;
        auditAction = 'Sent fix back';
        mentions = ['maintenance'];
      }
      mapTurn(turnId, (t) => {
        const next: Turn = {
          ...t,
          issues: t.issues.map((x) => (x.id === issueId ? { ...x, ...patch, status } : x)),
          messages: [...t.messages, sys(text, mentions)],
          audit: [...t.audit, aud('update', auditAction, issue.title)],
        };
        return withStageMessages(t, next);
      });
      return null;
    },

    addComment(turnId, issueId, text) {
      if (!me || !text.trim()) return;
      mapTurn(turnId, (t) => ({
        ...t,
        issues: t.issues.map((x) => (x.id === issueId ? { ...x, comments: [...x.comments, { id: uid(), by: me.id, at: Date.now(), text: text.trim() }] } : x)),
        audit: [...t.audit, aud('update', 'Commented on issue', t.issues.find((x) => x.id === issueId)?.title)],
      }));
    },

    postMessage(turnId, text, mentions, media) {
      if (!me || (!text.trim() && media.length === 0)) return;
      const m: Message = { id: uid(), by: me.id, at: Date.now(), text: text.trim(), mentions, media: stampMedia(media, me.id) };
      setTimeout(() => uploadMedia(turnId, m.media), 0);
      mapTurn(turnId, (t) => ({ ...t, messages: [...t.messages, m], audit: [...t.audit, aud('update', 'Posted a message', (text.trim() || 'Attachment').slice(0, 70))] }));
      setData((d) => ({ ...d, reads: { ...d.reads, [`${me.id}:${turnId}`]: Date.now() } }));
      if (remoteEnabled) api.markRead(me.id, turnId).then(({ error }) => error && fail(error));
    },

    recordView(turnId) {
      if (!me || !role) return;
      const t = dataRef.current.turns.find((x) => x.id === turnId);
      if (!t) return;
      const last = [...t.audit].reverse().find((a) => a.by === me.id && a.kind === 'view');
      if (last && Date.now() - last.at < 120000) return; // don't log every re-render, one view per two minutes
      const n = t.messages.filter((m) => !m.system).length;
      mapTurn(turnId, (tt) => ({ ...tt, audit: [...tt.audit, aud('view', 'Viewed thread', `${n} message${n === 1 ? '' : 's'}`)] }));
    },

    markRead(turnId) {
      if (!me) return;
      setData((d) => ({ ...d, reads: { ...d.reads, [`${me.id}:${turnId}`]: Date.now() } }));
      if (remoteEnabled) api.markRead(me.id, turnId).then(({ error }) => error && fail(error));
    },

    unread(turnId) {
      if (!me) return 0;
      const last = data.reads[`${me.id}:${turnId}`] ?? 0;
      const t = data.turns.find((x) => x.id === turnId);
      return t ? t.messages.filter((m) => !m.system && m.by !== me.id && m.at > last).length : 0;
    },
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
