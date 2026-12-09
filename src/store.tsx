import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { hashPassword, newSalt, validatePassword, validEmail } from './auth';
import { buildSeed } from './seed';
import * as api from './backend';
import { remoteEnabled } from './backend';
import { AppState, Platform } from 'react-native';
import { clearSession, loadSession, saveSession } from './secure';
import { mergeSettings } from './settings';
import {
  AppData, AuditEntry, DraftMedia, Issue, IssueStatus, Media, Message, Priority, ProofRule, ReportLog, Role, ROLE_LABEL, Settings, Turn, TurnType, User,
} from './types';
import {
  buildItems, canDoItem, canFix, canReopen, finalStageItems, canStartTurn, canVerify, isComplete, lockReason, proofLabel, proofMet, proofOk, ruleOf, setActiveSettings, stageDone, STAGES, TYPE_LABEL, uid, DONE_LABEL,
} from './workflow';

const DATA_KEY = 'unitturn.data.v5';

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
  setUserActive: (id: string, active: boolean) => void;
  setUserPassword: (id: string, password: string) => Promise<Result>;
  changePassword: (current: string, next: string) => Promise<Result>;
  /** Forgot password, step 1: send a one-time code to the email (local demo: returns the code to show). */
  requestPasswordReset: (email: string) => Promise<{ error?: string; demoCode?: string }>;
  /** Forgot password, step 2: code + new password; signs the person in. */
  resetPassword: (email: string, code: string, password: string) => Promise<Result>;
  setViewAs: (r: Role | null) => void;
  resetDemo: () => Promise<void>;
  createTurn: (t: { type: TurnType; unit: string; plan: string; person: string; date: string }) => { error?: string; id?: string };
  addItemMedia: (turnId: string, itemId: string, media: DraftMedia[]) => void;
  removeItemMedia: (turnId: string, itemId: string, mediaId: string) => void;
  completeItem: (turnId: string, itemId: string, note?: string) => Result;
  reopenItem: (turnId: string, itemId: string, reason?: string) => string | null;
  reopenTurn: (turnId: string, reason?: string) => string | null;
  createIssue: (
    turnId: string,
    i: { title: string; room: string; priority: Priority; description?: string; media: DraftMedia[] },
  ) => { error?: string; id?: string };
  addIssueMedia: (turnId: string, issueId: string, side: 'before' | 'after', media: DraftMedia[]) => void;
  issueAction: (turnId: string, issueId: string, action: 'start' | 'resolve' | 'verify' | 'reopen', note?: string) => Result;
  addComment: (turnId: string, issueId: string, text: string) => void;
  postMessage: (turnId: string, text: string, mentions: Role[], media: DraftMedia[], replyTo?: string) => void;
  recordView: (turnId: string) => void;
  markRead: (turnId: string) => void;
  /** Property Manager only. */
  updateSettings: (fn: (s: Settings) => Settings) => void;
  setProofRule: (type: TurnType, idx: number, rule: ProofRule | null) => void;
  logReport: (turnId: string, to: string[], method: ReportLog['method'], hash: string) => void;
  /** Set when the session was locked for inactivity or expiry; shown on the sign-in screen. */
  lockNotice: string | null;
  lockNow: (reason: string) => void;
  /** Property Manager creates the team and becomes its manager. */
  startTeam: (t: { team: string; name: string; email: string; password: string }) => Promise<Result>;
  /** Property Manager invites a person with a role + designation; returns the new (pending) user id. */
  inviteUser: (u: { name: string; email: string; role: Role; title: string }) => Promise<{ error?: string; id?: string }>;
  /** New one-time code for a pending invite; returns the (possibly new) pending user id. */
  resendInvite: (userId: string) => Promise<{ error?: string; id?: string }>;
  /** Invitee joins with the emailed code and sets their own password. */
  acceptInvite: (email: string, code: string, password: string) => Promise<Result>;
  toggleLike: (turnId: string, messageId: string) => void;
  commentOnMessage: (turnId: string, messageId: string, text: string) => void;
  unread: (turnId: string) => number;
  /** true when connected to the shared backend (real accounts, shared data). */
  remote: boolean;
  /** last save/sync problem, shown as a banner; null when all is well */
  syncError: string | null;
  clearSyncError: () => void;
  /** opened from a password-reset email: the person must choose a new password */
  recovery: boolean;
  finishRecovery: (password: string) => Promise<Result>;
  approveUser: (id: string, approve: boolean) => void;
  refresh: () => Promise<void>;
  /** Changes that failed to save (offline, etc.); retried on tap and when the app comes back. */
  unsaved: number;
  retryFailed: () => void;
}

const empty: AppData = { users: [], turns: [], reads: {}, viewAs: null, settings: mergeSettings(), reports: [], version: 1 };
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

/** Short, unambiguous one-time code (no 0/O/1/I). */
function inviteCode(): string {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += a[Math.floor(Math.random() * a.length)];
  return s.slice(0, 4) + '-' + s.slice(4);
}

/** Invite codes are typed in all sorts of ways: "abcd1234", "ABCD-1234", "abcd 1234" all mean ABCD-1234. */
export function normalizeCode(code: string): string {
  const c = code.replace(/[^a-z0-9]/gi, '').toUpperCase();
  return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

/** Plain-English version of a save error (the raw database text is not for users). */
function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as any).message) : '';
  if (!m || /network|fetch|load failed|timed? ?out|socket|offline/i.test(m)) return 'Could not reach the server. Check your connection.';
  if (/row-level security|permission|not allowed|403|401|JWT/i.test(m)) return 'You don’t have permission for that, or your session ended. Sign in again if it keeps happening.';
  if (/kept changing/i.test(m)) return m;
  if (/duplicate|already exists/i.test(m)) return 'That was already saved.';
  if (/payload|too large|413|exceeded the maximum/i.test(m)) return 'That file is too large to upload (limit 100 MB).';
  if (/multiple \(or no\) rows|JSON object requested/i.test(m)) return 'That unit no longer exists on the server. Refresh to see the latest.';
  return m.length > 140 ? 'Something went wrong while saving.' : m;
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
  const resetCodes = useRef<Record<string, { code: string; until: number; tries: number }>>({});
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  setActiveSettings(data.settings);
  const fail = (e: unknown) => setSyncError(friendly(e));
  // Saves that failed (no signal, server hiccup). Kept so they can be retried instead of silently lost.
  const failedJobs = useRef<(() => Promise<void>)[]>([]);
  const [unsaved, setUnsaved] = useState(0);
  const pendingSaves = useRef(new Map<string, number>()); // turnId -> saves in flight
  const settingsRef = useRef(data.settings); // always current, even between synchronous updates
  useEffect(() => { settingsRef.current = data.settings; }, [data.settings]);
  const settingsSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const codeReset = useRef(false); // true while a "forgot password" code is being checked
  const signingOut = useRef(false);
  const retryFailed = useCallback(() => {
    const jobs = failedJobs.current; failedJobs.current = []; setUnsaved(0); setSyncError(null);
    jobs.forEach((j) => { j().catch(() => {}); });
  }, []);

  /** Load everything for the signed-in member's team (backend mode). */
  const loadRemote = useCallback(async (): Promise<Result> => {
    const prof = await api.currentProfile();
    if (!prof) return 'Could not load your profile.';
    if (!prof.approved) { await api.signOut(); return 'Your profile is waiting for your property manager to approve it.'; }
    if (!prof.active) { await api.signOut(); return 'This account has been deactivated. Contact your property manager.'; }
    const t = await api.loadTeam();
    if (!t.team) { await api.signOut(); return 'Your account is not linked to a team yet. Ask your property manager for an invite.'; }
    setData((d) => ({ ...d, users: t.users, turns: t.turns, reads: t.reads, team: t.team, settings: mergeSettings(t.team!.settings), viewAs: null }));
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
        // Our own save is still in flight for this unit: wait, or the server copy would overwrite it.
        if ((pendingSaves.current.get(id) ?? 0) > 0) { reloadTurn(id); return; }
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
      try {
        const users = await api.loadPeople();
        const mine = users.find((u) => u.id === meId);
        if (mine && !mine.active) { store.lockNow('This account has been deactivated. Contact your property manager.'); return; }
        setData((d) => ({ ...d, users }));
      } catch (e) { fail(e); }
    };
    const reloadReads = async () => { try { const reads = await api.loadReads(); setData((d) => ({ ...d, reads })); } catch {} };
    const reloadTeam = async () => {
      try { const t = await api.loadTeamInfo(); if (t) setData((d) => ({ ...d, team: t, settings: mergeSettings(t.settings) })); } catch (e) { fail(e); }
    };
    const off = api.subscribe(teamId, { turn: reloadTurn, people: reloadPeople, reads: reloadReads, team: reloadTeam, status: (st) => { if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') setSyncError('Live updates paused. Teammates’ changes may be delayed until the connection is back.'); } });
    // Coming back from the background: catch up on anything missed and retry failed saves.
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { store.refresh(); retryFailed(); } });
    return () => { off(); sub.remove(); pending.forEach(clearTimeout); };
  }, [teamId, meId]);

  // ── boot ──
  useEffect(() => {
    (async () => {
      if (remoteEnabled) {
        api.sb!.auth.onAuthStateChange((event) => {
          // A code-based reset also fires PASSWORD_RECOVERY; that flow handles itself.
          if (event === 'PASSWORD_RECOVERY' && !codeReset.current) setRecovery(true);
          if (event === 'SIGNED_OUT' && !signingOut.current) { setMeId((id) => { if (id) { setData(empty); clearSession(); setLockNotice('You were signed out. Sign in again to continue.'); } return null; }); }
        });
        try {
          if (await api.currentProfile()) {
            // Sessions expire after 12 hours (the marker lives in the phone's Keychain / Keystore).
            if (await loadSession()) {
              let e: Result = null;
              for (let i = 0; i < 3; i++) {
                try { e = await loadRemote(); break; }
                catch (err) { e = 'Could not reach the server. Check your connection and sign in again.'; await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
              }
              if (e) { await api.signOut(); setLockNotice(e); }
            }
            else { await api.signOut(); setLockNotice('Your session expired.'); }
          }
        } catch (e) { fail(e); }
        setReady(true);
        return;
      }
      let loaded: AppData | null = null;
      try {
        const raw = await AsyncStorage.getItem(DATA_KEY);
        if (raw) loaded = JSON.parse(raw) as AppData;
      } catch {}
      if (!loaded) loaded = await buildSeed();
      loaded = { ...loaded, settings: mergeSettings(loaded.settings), reports: [] };
      setData(loaded);
      const sid = await loadSession();
      if (sid && loaded.users.some((u) => u.id === sid && u.active && u.hash)) setMeId(sid);
      setReady(true);
    })();
  }, []);

  // ── persist (local demo mode only; backend mode keeps nothing but the session on the device) ──
  useEffect(() => {
    if (!ready || remoteEnabled) return;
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

  const mapTurn = useCallback((turnId: string, fn: (t: Turn) => Turn, force = false) => {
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
    const docChanged = force || JSON.stringify(b0) !== JSON.stringify(a0);
    const save = async () => {
      if (docChanged) await api.updateTurn(turnId, fn);
      await api.appendAudit(team, turnId, added);
    };
    // Saves for one unit run strictly in order. A failed save is kept for retry, not dropped.
    const prev = saveQueue.current.get(turnId) ?? Promise.resolve();
    pendingSaves.current.set(turnId, (pendingSaves.current.get(turnId) ?? 0) + 1);
    const job = prev.then(async () => {
      try { await save(); }
      catch (e) {
        const retry = async () => {
          pendingSaves.current.set(turnId, (pendingSaves.current.get(turnId) ?? 0) + 1);
          try { await save(); } catch (err) { failedJobs.current.push(retry); setUnsaved(failedJobs.current.length); fail(err); }
          finally { pendingSaves.current.set(turnId, (pendingSaves.current.get(turnId) ?? 1) - 1); }
        };
        failedJobs.current.push(retry); setUnsaved(failedJobs.current.length); fail(e);
      } finally { pendingSaves.current.set(turnId, (pendingSaves.current.get(turnId) ?? 1) - 1); }
    });
    saveQueue.current.set(turnId, job);
  }, []);

  /**
   * Save "read up to now" for a unit. Queued behind that unit's other saves, so a unit that was
   * just created (and opened straight away) exists in the database before its read marker does.
   */
  const saveReadMarker = (userId: string, turnId: string) => {
    const prev = saveQueue.current.get(turnId) ?? Promise.resolve();
    const job = prev.then(async () => {
      const { error } = await api.markRead(userId, turnId);
      if (error) fail(error);
    });
    saveQueue.current.set(turnId, job);
  };

  /** Upload newly attached photos/videos, then point the record at the stored copies. */
  const uploadMedia = (turnId: string, media: Media[]) => {
    const team = dataRef.current.team?.id;
    if (!remoteEnabled || !team) return;
    media.forEach((m) => {
      const up = async () => {
        try {
          const ref = await api.uploadMedia(team, m);
          // Always write the swap: the local copy may have been replaced by a server reload meanwhile.
          if (ref) mapTurn(turnId, (t) => replaceMediaUri(t, m.id, ref), true);
        } catch (e) { failedJobs.current.push(up); setUnsaved(failedJobs.current.length); fail(e); }
      };
      up();
    });
  };

  /** Adds a system message when a stage finishes or the whole turn completes. */
  const withStageMessages = (before: Turn, after: Turn): Turn => {
    const msgs: Message[] = [];
    STAGES[after.type].forEach((st) => {
      if (!stageDone(before, st.key) && stageDone(after, st.key)) msgs.push(sys(`“${st.label}” complete.`, []));
    });
    if (!isComplete(before) && isComplete(after)) {
      msgs.push(sys(`Unit ${after.unit}: ${DONE_LABEL[after.type]}. Every task needed for sign-off is done. The completion report is ready to send.`, ['manager']));
    }
    return msgs.length ? { ...after, messages: [...after.messages, ...msgs] } : after;
  };

  const view = useMemo(() => ({ ...data, reports: data.turns.flatMap((t) => t.reports ?? []) }), [data]);
  const store: Store = {
    ready,
    data: view,
    me,
    role,
    nameOf,
    remote: remoteEnabled,
    syncError,
    clearSyncError: () => setSyncError(null),
    recovery,
    unsaved,
    retryFailed,

    async refresh() {
      if (!remoteEnabled || !meId) return;
      if ([...pendingSaves.current.values()].some((n) => n > 0)) return; // don't overwrite saves in flight
      try {
        const t = await api.loadTeam();
        const mine = t.users.find((u) => u.id === meId);
        if (mine && !mine.active) { store.lockNow('This account has been deactivated. Contact your property manager.'); return; }
        setData((d) => ({ ...d, users: t.users, turns: t.turns, reads: t.reads, team: t.team, settings: t.team ? mergeSettings(t.team.settings) : d.settings }));
      } catch (e) { fail(e); }
    },

    async finishRecovery(password) {
      const pwErr = validatePassword(password);
      if (pwErr) return pwErr;
      const e = await api.setNewPassword(password);
      if (e) return e;
      setRecovery(false);
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.history.replaceState(null, '', '/');
      const r = await loadRemote();
      if (!r) { setLockNotice(null); saveSession('remote'); }
      return r;
    },


    approveUser(id, approve) {
      if (!remoteEnabled || role !== 'manager') return;
      setData((d) => ({ ...d, users: d.users.map((u) => (u.id === id ? { ...u, approved: approve, active: approve ? true : u.active } : u)) }));
      api.updateProfile(id, approve ? { approved: true, active: true } : { approved: false }).then(({ error }) => error && fail(error));
    },

    async requestPasswordReset(email) {
      if (!validEmail(email)) return { error: 'Enter a valid email address.' };
      if (remoteEnabled) {
        const e = await api.sendResetCode(email);
        return e ? { error: e } : {};
      }
      const key = email.trim().toLowerCase();
      const user = dataRef.current.users.find((u) => u.email.toLowerCase() === key && u.hash && u.active);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      if (user) resetCodes.current[key] = { code, until: Date.now() + 15 * 60000, tries: 0 };
      return { demoCode: user ? code : undefined };
    },

    async resetPassword(email, code, password) {
      const pwErr = validatePassword(password);
      if (pwErr) return pwErr;
      if (!code.trim()) return 'Enter the code from your email.';
      if (remoteEnabled) {
        codeReset.current = true;
        const e = await api.resetWithCode(email, code, password).finally(() => { setTimeout(() => { codeReset.current = false; }, 2000); });
        setRecovery(false);
        if (e) return e;
        try {
          const r = await loadRemote();
          if (!r) { setLockNotice(null); saveSession('remote'); }
          return r;
        } catch (err) { await api.signOut(); return err instanceof Error ? err.message : 'Could not load your team.'; }
      }
      const key = email.trim().toLowerCase();
      const rec = resetCodes.current[key];
      if (!rec || rec.until < Date.now() || rec.tries >= 5) return 'That code is wrong or has expired. Request a new one.';
      if (rec.code !== code.trim()) { rec.tries += 1; return 'That code is wrong or has expired. Request a new one.'; }
      delete resetCodes.current[key];
      const salt = newSalt();
      const hash = await hashPassword(password, salt);
      setData((d) => ({ ...d, users: d.users.map((u) => (u.email.toLowerCase() === key ? { ...u, salt, hash } : u)) }));
      const user = dataRef.current.users.find((u) => u.email.toLowerCase() === key);
      if (user) { setMeId(user.id); setLockNotice(null); saveSession(user.id); }
      return null;
    },

    async login(email, password) {
      if (remoteEnabled) {
        if (!validEmail(email)) return 'Enter a valid email address.';
        const e = await api.signIn(email, password);
        if (e) return e;
        try {
          const r = await loadRemote();
          if (!r) { setLockNotice(null); saveSession('remote'); }
          return r;
        } catch (err) { await api.signOut(); return err instanceof Error ? err.message : 'Could not load your team.'; }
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
      if (!user.hash || !user.salt) return 'This account has no password yet. Join with your invite code first.';
      if (!user.active) return 'This account has been deactivated. Contact your property manager.';
      const h = await hashPassword(password, user.salt);
      if (h !== user.hash) return fail();
      attempts.current = { n: 0, until: 0 };
      setMeId(user.id);
      setLockNotice(null);
      saveSession(user.id);
      return null;
    },

    logout() {
      signingOut.current = true; setTimeout(() => { signingOut.current = false; }, 3000);
      if (remoteEnabled) { api.signOut(); setData(empty); }
      setMeId(null);
      clearSession();
      setLockNotice(null);
      setData((d) => ({ ...d, viewAs: null }));
    },

    lockNow(reason) {
      signingOut.current = true; setTimeout(() => { signingOut.current = false; }, 3000);
      if (remoteEnabled) { api.signOut(); setData(empty); }
      setMeId(null);
      clearSession();
      setLockNotice(reason);
      setData((d) => ({ ...d, viewAs: null }));
    },
    lockNotice,

    async startTeam(u) {
      if (!u.team.trim()) return 'Name your team or property.';
      if (!u.name.trim()) return 'Enter your name.';
      if (!validEmail(u.email)) return 'Enter a valid email address.';
      const pwErr = validatePassword(u.password);
      if (pwErr) return pwErr;
      if (remoteEnabled) {
        const r = await api.signUp({ name: u.name, email: u.email, password: u.password, role: 'manager', newTeam: u.team });
        if (r.error) return r.error;
        const e = await api.signIn(u.email, u.password);
        if (e) return e;
        const l = await loadRemote();
        if (!l) { setLockNotice(null); saveSession('remote'); }
        return l;
      }
      const salt = newSalt();
      const hash = await hashPassword(u.password, salt);
      const user: User = {
        id: 'u_' + uid(), name: u.name.trim(), email: u.email.trim().toLowerCase(), role: 'manager', title: ROLE_LABEL.manager,
        salt, hash, active: true, createdAt: Date.now(), joinedAt: Date.now(),
      };
      setData({ users: [user], turns: [], reads: {}, viewAs: null, reports: [], version: 2, settings: { ...mergeSettings(), team: { name: u.team.trim() } } });
      setMeId(user.id);
      setLockNotice(null);
      saveSession(user.id);
      return null;
    },

    async inviteUser(u) {
      if (me?.role !== 'manager') return { error: 'Only the property manager can invite people.' };
      if (!u.name.trim()) return { error: 'Enter a name.' };
      if (!validEmail(u.email)) return { error: 'Enter a valid email address.' };
      if (dataRef.current.users.some((x) => x.active && x.email.toLowerCase() === u.email.trim().toLowerCase())) return { error: 'That email is already on the team.' };
      const title = u.title.trim() || ROLE_LABEL[u.role];
      if (remoteEnabled) {
        const r = await api.invite({ action: 'invite', name: u.name.trim(), email: u.email.trim().toLowerCase(), role: u.role, title });
        if (r.error) return r;
        try { const users = await api.loadPeople(); setData((d) => ({ ...d, users })); } catch (e) { fail(e); }
        return r;
      }
      const user: User = {
        id: 'u_' + uid(), name: u.name.trim(), email: u.email.trim().toLowerCase(), role: u.role, title,
        active: true, createdAt: Date.now(), inviteCode: inviteCode(), invitedAt: Date.now(), invitedBy: me.id,
      };
      setData((d) => ({ ...d, users: [...d.users, user] }));
      return { id: user.id };
    },

    async resendInvite(userId) {
      if (me?.role !== 'manager') return { error: 'Only the property manager can invite people.' };
      if (remoteEnabled) {
        if (!userId.startsWith(api.INVITE_PREFIX)) return { error: 'That person has already joined.' };
        const r = await api.invite({ action: 'resend_invite', invite_id: userId.slice(api.INVITE_PREFIX.length) });
        if (r.error) return r;
        try { const users = await api.loadPeople(); setData((d) => ({ ...d, users })); } catch (e) { fail(e); }
        return r;
      }
      setData((d) => ({ ...d, users: d.users.map((x) => (x.id === userId && !x.hash ? { ...x, inviteCode: inviteCode(), invitedAt: Date.now(), invitedBy: me.id } : x)) }));
      return { id: userId };
    },

    async acceptInvite(email, code, password) {
      if (!validEmail(email)) return 'Enter the email the invite was sent to.';
      const pwErr = validatePassword(password);
      if (pwErr) return pwErr;
      if (remoteEnabled) {
        const e = await api.acceptInvite(email, normalizeCode(code), password);
        if (e) return e;
        const e2 = await api.signIn(email, password);
        if (e2) return e2;
        const l = await loadRemote();
        if (!l) { setLockNotice(null); saveSession('remote'); }
        return l;
      }
      const user = dataRef.current.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!user || user.hash || !user.inviteCode || user.inviteCode !== normalizeCode(code)) return 'That email and invite code don’t match. Check the invite email or ask your property manager to resend it.';
      if (!user.active) return 'This invite was cancelled. Contact your property manager.';
      const salt = newSalt();
      const hash = await hashPassword(password, salt);
      setData((d) => ({ ...d, users: d.users.map((x) => (x.id === user.id ? { ...x, salt, hash, inviteCode: undefined, joinedAt: Date.now() } : x)) }));
      setMeId(user.id);
      setLockNotice(null);
      saveSession(user.id);
      return null;
    },

    updateSettings(fn) {
      if (me?.role !== 'manager') return;
      const next = fn(settingsRef.current);
      settingsRef.current = next; // so several changes in a row build on each other
      setData((d) => ({ ...d, settings: next }));
      const team = dataRef.current.team?.id;
      if (!remoteEnabled || !team) return;
      if (settingsSaveTimer.current) clearTimeout(settingsSaveTimer.current);
      settingsSaveTimer.current = setTimeout(() => { api.saveSettings(team, settingsRef.current).catch(fail); }, 250);
    },

    setProofRule(type, idx, rule) {
      store.updateSettings((st) => {
        const proofRules = { ...st.proofRules };
        if (rule) proofRules[`${type}:${idx}`] = rule; else delete proofRules[`${type}:${idx}`];
        return { ...st, proofRules };
      });
    },

    logReport(turnId, to, method, hash) {
      if (!me) return;
      const entry: ReportLog = { id: uid(), turnId, at: Date.now(), by: me.id, to, method, hash };
      mapTurn(turnId, (t) => ({
        ...t,
        reports: [...(t.reports ?? []), entry],
        audit: [...t.audit, aud('update', method === 'print' ? 'Saved completion report PDF' : 'Sent completion report', `${to.length} recipient${to.length === 1 ? '' : 's'} · SHA-256 ${hash.slice(0, 12)}`)],
      }));
    },

    setUserActive(id, active) {
      if (id === meId) return;
      if (remoteEnabled && id.startsWith(api.INVITE_PREFIX)) {
        // Cancelling a pending invite.
        setData((d) => ({ ...d, users: d.users.filter((u) => u.id !== id) }));
        api.teamAdmin({ action: 'cancel_invite', invite_id: id.slice(api.INVITE_PREFIX.length) }).then((e) => e && fail(new Error(e)));
        return;
      }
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
      if (!role || !canStartTurn(role)) return { error: 'Only leasing agents, assistant PMs or property managers can start a turn.' };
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
      const rule = ruleOf(dataRef.current.settings, turn, item);
      if (!proofOk(item, rule)) return rule.proof === 'video' ? 'Attach a video as proof first.' : rule.proof === 'photo' ? 'Attach a photo as proof first.' : 'Attach a photo or video as proof first.';
      const skipped = rule.proof !== 'none' && !proofMet(item, rule);
      mapTurn(turnId, (t) => {
        const cur = t.items.find((i) => i.id === itemId);
        if (!cur || cur.done || lockReason(t, cur)) return t; // already done, or locked on the server's copy
        const next: Turn = {
          ...t,
          items: t.items.map((i) => (i.id === itemId ? { ...i, done: true, doneBy: me.id, doneAs: role, doneAt: Date.now(), note: note?.trim() || undefined } : i)),
          audit: [...t.audit, aud('update', 'Completed task', skipped ? `${item.text} (proof skipped: ${proofLabel(rule).toLowerCase()})` : item.text)],
        };
        return withStageMessages(t, next);
      });
      return null;
    },

    reopenItem(turnId, itemId, reason) {
      if (!role || !canReopen(role)) return 'Only the property manager, assistant PM or a leasing agent can reopen tasks.';
      const item = dataRef.current.turns.find((t) => t.id === turnId)?.items.find((i) => i.id === itemId);
      if (!item?.done) return 'That task is not done.';
      const why = reason?.trim();
      mapTurn(turnId, (t) => ({
        ...t,
        items: t.items.map((i) => (i.id === itemId ? { ...i, done: false, doneBy: undefined, doneAs: undefined, doneAt: undefined } : i)),
        messages: [...t.messages, sys(`${me?.name} reopened a task: “${item.text}”${why ? `. Reason: ${why}` : '.'}`, [item.owner])],
        audit: [...t.audit, aud('update', 'Reopened task', why ? `${item.text} (${why})` : item.text)],
      }));
      return null;
    },

    reopenTurn(turnId, reason) {
      if (!role || !canReopen(role)) return 'Only the property manager, assistant PM or a leasing agent can reopen a unit.';
      const turn = dataRef.current.turns.find((t) => t.id === turnId);
      if (!turn || !isComplete(turn)) return 'This unit is not complete.';
      const items = finalStageItems(turn);
      if (!items.length) return 'Nothing to reopen.';
      const ids = new Set(items.map((i) => i.id));
      const why = reason?.trim();
      mapTurn(turnId, (t) => ({
        ...t,
        items: t.items.map((i) => (ids.has(i.id) ? { ...i, done: false, doneBy: undefined, doneAs: undefined, doneAt: undefined } : i)),
        messages: [...t.messages, sys(`${me?.name} reopened Unit ${t.unit}. The final sign-off tasks need doing again${why ? `. Reason: ${why}` : '.'}`, [...new Set(items.map((i) => i.owner))])],
        audit: [...t.audit, aud('update', 'Reopened unit', `${items.length} sign-off task${items.length > 1 ? 's' : ''}${why ? ` (${why})` : ''}`)],
      }));
      return null;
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
        if (!fixer) return 'Only the maintenance crew (or the property manager) can start work on an issue.';
        if (issue.status !== 'open') return 'Work on this issue has already started.';
        status = 'in_progress';
        patch.startedAt = now;
        patch.startedBy = me.id;
        text = `${me.name} started work on “${issue.title}”.`;
        auditAction = 'Started work on issue';
      } else if (action === 'resolve') {
        if (!fixer) return 'Only the maintenance crew (or the property manager) can mark an issue fixed.';
        if (issue.status === 'resolved' || issue.status === 'verified') return 'This issue is already marked fixed.';
        if (issue.after.length === 0) return 'Attach an “after” photo or video as proof of the fix.';
        if (issue.sentBackAt && !issue.after.some((m) => m.at > issue.sentBackAt!)) return 'This fix was sent back. Attach a new “after” photo or video of the finished repair.';
        status = 'resolved';
        patch.resolvedAt = now;
        patch.resolvedBy = me.id;
        if (!issue.startedAt) { patch.startedAt = now; patch.startedBy = me.id; }
        text = `${me.name} fixed “${issue.title}”. Needs verification.`;
        auditAction = 'Marked issue fixed';
        mentions = ['leasing', 'assistant'];
      } else if (action === 'verify') {
        if (!checker) return 'Leasing agents, assistant PMs and property managers verify fixes.';
        if (issue.status !== 'resolved') return issue.status === 'verified' ? 'This fix is already verified.' : 'The crew hasn’t marked this fixed yet.';
        status = 'verified';
        patch.verifiedAt = now;
        patch.verifiedBy = me.id;
        text = `${me.name} verified the fix for “${issue.title}”.`;
        auditAction = 'Verified fix';
      } else {
        if (!checker) return 'Leasing agents, assistant PMs and property managers can send a fix back or reopen an issue.';
        if (issue.status !== 'resolved' && issue.status !== 'verified') return 'Only a fixed or verified issue can be reopened.';
        const wasVerified = issue.status === 'verified';
        status = wasVerified ? 'open' : 'in_progress';
        patch.resolvedAt = undefined;
        patch.resolvedBy = undefined;
        patch.verifiedAt = undefined;
        patch.verifiedBy = undefined;
        patch.sentBackAt = now;
        const why = note?.trim();
        text = wasVerified
          ? `${me.name} reopened “${issue.title}”${why ? `: ${why}` : '.'}`
          : `${me.name} sent “${issue.title}” back${why ? `: ${why}` : '.'}`;
        auditAction = wasVerified ? 'Reopened issue' : 'Sent fix back';
        mentions = ['maintenance'];
      }
      mapTurn(turnId, (t) => {
        // Re-applied on the server's copy: if a teammate already moved the issue on, leave it alone.
        if (t.issues.find((x) => x.id === issueId)?.status !== issue.status) return t;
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

    postMessage(turnId, text, mentions, media, replyTo) {
      if (!me || (!text.trim() && media.length === 0)) return;
      const m: Message = { id: uid(), by: me.id, at: Date.now(), text: text.trim(), mentions, media: stampMedia(media, me.id), replyTo };
      setTimeout(() => uploadMedia(turnId, m.media), 0);
      mapTurn(turnId, (t) => ({ ...t, messages: [...t.messages, m], audit: [...t.audit, aud('update', replyTo ? 'Replied to a message' : 'Posted a message', (text.trim() || 'Attachment').slice(0, 70))] }));
      setData((d) => ({ ...d, reads: { ...d.reads, [`${me.id}:${turnId}`]: Date.now() } }));
      if (remoteEnabled) saveReadMarker(me.id, turnId);
    },

    toggleLike(turnId, messageId) {
      if (!me) return;
      mapTurn(turnId, (t) => {
        const msg = t.messages.find((m) => m.id === messageId);
        if (!msg) return t;
        const liked = (msg.likes ?? []).includes(me.id);
        return {
          ...t,
          messages: t.messages.map((m) => (m.id === messageId ? { ...m, likes: liked ? (m.likes ?? []).filter((x) => x !== me.id) : [...(m.likes ?? []), me.id] } : m)),
          audit: [...t.audit, aud('update', liked ? 'Removed a like' : 'Liked a message', msg.text.slice(0, 60))],
        };
      });
    },

    commentOnMessage(turnId, messageId, text) {
      if (!me || !text.trim()) return;
      const c = { id: uid(), by: me.id, at: Date.now(), text: text.trim() };
      mapTurn(turnId, (t) => ({
        ...t,
        messages: t.messages.map((m) => (m.id === messageId ? { ...m, comments: [...(m.comments ?? []), c] } : m)),
        audit: [...t.audit, aud('update', 'Commented on a message', text.trim().slice(0, 70))],
      }));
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
      if (remoteEnabled) saveReadMarker(me.id, turnId);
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
