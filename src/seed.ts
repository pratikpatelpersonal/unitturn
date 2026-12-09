import { mergeSettings } from './settings';
import { hashPassword, newSalt, DEMO_EMAIL, DEMO_PASSWORD } from './auth';
import { AppData, AuditEntry, Issue, Item, Media, Message, Role, Turn, TurnType, User } from './types';
import { buildItems, stageItems, TYPE_LABEL, uid } from './workflow';

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

function isoDay(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * DAY);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function ph(kind: 'photo' | 'video', label: string, by: string, at: number): Media {
  return { id: uid(), kind, label, by, at, durationMs: kind === 'video' ? 18000 : undefined };
}

function finish(item: Item, by: string, at: number) {
  item.done = true;
  item.doneBy = by;
  item.doneAs = item.owner;
  item.doneAt = at;
  if (item.proof === 'photo' || item.proof === 'either') item.media.push(ph('photo', item.text, by, at));
  if (item.proof === 'video') item.media.push(ph('video', item.text, by, at));
}

const PEOPLE = {
  demo: 'u_demo',
  marcus: 'u_marcus',
  tom: 'u_tom',
  sofia: 'u_sofia',
  jess: 'u_jess',
};

const OWNER_USER: Record<string, string> = {
  maintenance: PEOPLE.marcus,
  leasing: PEOPLE.sofia,
  assistant: PEOPLE.jess,
  manager: PEOPLE.demo,
};

/** Complete every task in the given stages, plus the first `partial` tasks of `partialStage`. */
function advance(turn: Turn, fullStages: string[], partialStage?: string, partial = 0, startAt = Date.now() - 2 * DAY) {
  let t = startAt;
  fullStages.forEach((s) =>
    stageItems(turn, s).forEach((it) => {
      t += 40 * 60 * 1000;
      finish(it, OWNER_USER[it.owner], t);
    }),
  );
  if (partialStage) {
    stageItems(turn, partialStage)
      .slice(0, partial)
      .forEach((it) => {
        t += 35 * 60 * 1000;
        finish(it, OWNER_USER[it.owner], t);
      });
  }
}

function newTurn(type: TurnType, unit: string, plan: string, person: string, dayOffset: number, createdBy: string): Turn {
  const id = 't_' + unit.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return {
    id,
    type,
    unit,
    plan,
    person,
    date: isoDay(dayOffset),
    createdAt: Date.now() - 5 * DAY,
    createdBy,
    items: buildItems(type, id),
    issues: [],
    messages: [],
    audit: [],
  };
}

function msg(by: string, ago: number, text: string, mentions: Message['mentions'] = [], system = false): Message {
  return { id: uid(), by, at: Date.now() - ago, text, mentions, system, media: [] };
}

function issue(p: Partial<Issue> & Pick<Issue, 'title' | 'room' | 'status' | 'createdBy'>, ageHours: number): Issue {
  const created = Date.now() - ageHours * HOUR;
  return {
    id: uid(),
    priority: 'normal',
    assignee: 'maintenance',
    before: [],
    after: [],
    comments: [],
    createdAt: created,
    ...p,
  };
}

const USER_ROLE: Record<string, Role> = {
  [PEOPLE.demo]: 'manager',
  [PEOPLE.marcus]: 'maintenance',
  [PEOPLE.tom]: 'maintenance',
  [PEOPLE.sofia]: 'leasing',
  [PEOPLE.jess]: 'assistant',
};

/** Build a believable audit trail from the seeded history of a unit. */
function deriveAudit(t: Turn): AuditEntry[] {
  const out: AuditEntry[] = [];
  const push = (at: number, by: string, kind: AuditEntry['kind'], action: string, detail?: string) =>
    out.push({ id: uid(), at, by, as: USER_ROLE[by] ?? 'manager', kind, action, detail });
  push(t.createdAt, t.createdBy, 'update', 'Created turn', `${TYPE_LABEL[t.type]} · Unit ${t.unit}`);
  t.items.forEach((i) => {
    if (i.done) {
      if (i.media.length) push(i.doneAt! - 4 * 60000, i.doneBy!, 'update', `Attached proof (${i.media.length})`, i.text);
      push(i.doneAt!, i.doneBy!, 'update', 'Completed task', i.text);
    }
  });
  t.issues.forEach((is) => {
    push(is.createdAt, is.createdBy, 'update', 'Reported issue', is.title);
    if (is.startedAt) push(is.startedAt, is.startedBy!, 'update', 'Started work on issue', is.title);
    if (is.after.length && is.resolvedAt) push(is.resolvedAt - 3 * 60000, is.resolvedBy!, 'update', 'Added “after” proof', is.title);
    if (is.resolvedAt) push(is.resolvedAt, is.resolvedBy!, 'update', 'Marked issue fixed', is.title);
    if (is.verifiedAt) push(is.verifiedAt, is.verifiedBy!, 'update', 'Verified fix', is.title);
  });
  const viewers = [PEOPLE.marcus, PEOPLE.sofia, PEOPLE.jess, PEOPLE.demo];
  t.messages.filter((m) => !m.system).forEach((m, k) => {
    push(m.at, m.by, 'update', 'Posted a message', m.text.slice(0, 70));
    viewers.filter((v) => v !== m.by).slice(0, 2 + (k % 2)).forEach((v, j) => {
      const at = m.at + (j + 1) * 17 * 60000;
      if (at < Date.now()) push(at, v, 'view', 'Viewed thread');
    });
  });
  return out.sort((a, b) => a.at - b.at);
}

export async function buildSeed(): Promise<AppData> {
  const now = Date.now();
  const salt = newSalt();
  const demo: User = {
    id: PEOPLE.demo,
    name: 'Ariff McLaren',
    email: DEMO_EMAIL,
    role: 'manager',
    title: 'Property Manager',
    salt,
    hash: await hashPassword(DEMO_PASSWORD, salt),
    active: true,
    createdAt: now - 30 * DAY,
  };
  const pending = (id: string, name: string, email: string, role: User['role'], title: string, code: string): User => ({
    id,
    name,
    email,
    role,
    title,
    active: true,
    createdAt: now - 30 * DAY,
    inviteCode: code,
    invitedAt: now - 2 * DAY,
    invitedBy: 'u_demo',
  });
  // Marcus and Jess have already joined (password: Team2026!); Tom and Sofia still have invites waiting.
  const joined = async (u: User): Promise<User> => { const s2 = newSalt(); return { ...u, salt: s2, hash: await hashPassword('Team2026!', s2), inviteCode: undefined, joinedAt: now - DAY }; };
  const users: User[] = [
    demo,
    await joined(pending(PEOPLE.marcus, 'Marcus Reed', 'marcus@unitturn.test', 'maintenance', 'Maintenance Supervisor', 'MARC-2026')),
    pending(PEOPLE.tom, 'Tom Alvarez', 'tom@unitturn.test', 'maintenance', 'Maintenance Technician', 'TOMA-2026'),
    pending(PEOPLE.sofia, 'Sofia Bennett', 'sofia@unitturn.test', 'leasing', 'Leasing Consultant', 'SOFI-2026'),
    await joined(pending(PEOPLE.jess, 'Jess Park', 'jess@unitturn.test', 'assistant', 'Assistant Property Manager', 'JESS-2026')),
  ];

  // ── Turn 1: C-437 move-out, mid make-ready, 3 issues in different states ──
  const t1 = newTurn('move_out', 'C-437', 'A7 · 1 bed / 1 bath', 'R. Whitaker (outgoing)', -1, PEOPLE.jess);
  advance(t1, ['notice', 'inspect'], 'makeready', 2, now - 30 * HOUR);
  t1.issues = [
    issue(
      {
        title: 'Cracked kitchen cabinet door',
        room: 'Kitchen',
        status: 'in_progress',
        createdBy: PEOPLE.sofia,
        priority: 'normal',
        startedAt: now - 3 * HOUR,
        startedBy: PEOPLE.marcus,
        before: [ph('photo', 'Cracked cabinet door', PEOPLE.sofia, now - 27 * HOUR)],
        comments: [{ id: uid(), by: PEOPLE.marcus, at: now - 3 * HOUR, text: 'Replacement door ordered, arrives tomorrow AM.' }],
      },
      27,
    ),
    issue(
      {
        title: 'Stained carpet in bedroom',
        room: 'Bedroom',
        status: 'resolved',
        createdBy: PEOPLE.sofia,
        priority: 'normal',
        startedAt: now - 20 * HOUR,
        startedBy: PEOPLE.tom,
        resolvedAt: now - 2 * HOUR,
        resolvedBy: PEOPLE.tom,
        before: [ph('photo', 'Carpet stain', PEOPLE.sofia, now - 27 * HOUR)],
        after: [ph('photo', 'Carpet after extraction', PEOPLE.tom, now - 2 * HOUR)],
      },
      27,
    ),
    issue(
      {
        title: 'Scuffed paint behind bedroom door',
        room: 'Bedroom',
        status: 'open',
        createdBy: PEOPLE.sofia,
        priority: 'low',
        before: [ph('photo', 'Wall scuffs', PEOPLE.sofia, now - 26 * HOUR)],
      },
      26,
    ),
  ];
  t1.messages = [
    msg('system', 30 * HOUR, 'Move-out turn started for C-437.', [], true),
    msg(PEOPLE.sofia, 27 * HOUR, 'Inspection done. Logged 3 issues, photos attached. Carpet stain is the big one.', ['maintenance']),
    msg(PEOPLE.marcus, 26 * HOUR, 'Got it. Tom takes the carpet today, I’ll handle the cabinet door.'),
    msg(PEOPLE.jess, 4 * HOUR, 'Heads up: new resident for C-437 wants a Dec 4 move-in. Can we hit that?', ['leasing', 'maintenance']),
    msg(PEOPLE.demo, 3 * HOUR, 'Let’s aim for it. Marcus, confirm by end of day?', ['maintenance']),
    msg(PEOPLE.demo, 20 * 60 * 1000, 'Carpet vendor is booked for Thursday 9am.'),
  ];
  // likes, a quoted reply and a comment thread so the chat features show up in the demo
  t1.messages[1].likes = [PEOPLE.marcus, PEOPLE.demo];
  t1.messages[4].likes = [PEOPLE.jess];
  t1.messages[4].comments = [
    { id: uid(), by: PEOPLE.marcus, at: now - 2.5 * HOUR, text: 'Yes if the carpet lands Thursday. Cabinet door is done tomorrow.' },
    { id: uid(), by: PEOPLE.jess, at: now - 2 * HOUR, text: 'Great, I’ll tell the resident.' },
  ];
  t1.messages.push({ ...msg(PEOPLE.marcus, 2.8 * HOUR, 'Confirmed. We’ll make Dec 4.'), replyTo: t1.messages[4].id });
  t1.messages.sort((a, b) => a.at - b.at);

  // ── Turn 2: A-408 move-in in six days, pre-move-in checks under way ──
  const t2 = newTurn('move_in', 'A-408', 'B1L · 2 bed / 2 bath', 'J. Okafor (incoming)', 6, PEOPLE.sofia);
  advance(t2, [], 'prep', 4, now - 6 * HOUR);
  t2.messages = [
    msg('system', 8 * HOUR, 'Move-in turn started for A-408.', [], true),
    msg(PEOPLE.sofia, 7 * HOUR, 'Resident asked for a gas cooktop demo at the walkthrough. Adding to my list.', ['maintenance']),
  ];

  // ── Turn 3: B-215 move-out in two days, just starting ──
  const t3 = newTurn('move_out', 'B-215', 'A2 · 1 bed / 1 bath', 'M. Chen (outgoing)', 2, PEOPLE.jess);
  advance(t3, [], 'notice', 2, now - 10 * HOUR);
  t3.messages = [msg('system', 12 * HOUR, 'Move-out turn started for B-215.', [], true)];

  // ── Turn 4: C-312 move-in tomorrow, nearly done, one fully verified issue ──
  const t4 = newTurn('move_in', 'C-312', 'B2 · 2 bed / 2 bath', 'A. Rivera (incoming)', 1, PEOPLE.sofia);
  advance(t4, ['prep', 'walk'], 'welcome', 2, now - 3 * DAY);
  t4.issues = [
    issue(
      {
        title: 'Front door lock sticking',
        room: 'Entry',
        status: 'verified',
        createdBy: PEOPLE.tom,
        priority: 'urgent',
        startedAt: now - 52 * HOUR,
        startedBy: PEOPLE.marcus,
        resolvedAt: now - 49 * HOUR,
        resolvedBy: PEOPLE.marcus,
        verifiedAt: now - 47 * HOUR,
        verifiedBy: PEOPLE.sofia,
        before: [ph('video', 'Lock sticking when turning key', PEOPLE.tom, now - 55 * HOUR)],
        after: [ph('video', 'Lock turning smoothly after rebuild', PEOPLE.marcus, now - 49 * HOUR), ph('photo', 'New cylinder installed', PEOPLE.marcus, now - 49 * HOUR)],
        comments: [{ id: uid(), by: PEOPLE.sofia, at: now - 47 * HOUR, text: 'Tried it 5 times with the new key. Smooth.' }],
      },
      55,
    ),
  ];
  t4.messages = [
    msg('system', 3 * DAY, 'Move-in turn started for C-312.', [], true),
    msg(PEOPLE.tom, 55 * HOUR, 'Front door lock is sticking. Logged an issue with video.', ['maintenance', 'leasing']),
    msg(PEOPLE.sofia, 47 * HOUR, 'Verified the lock fix. Thanks Marcus!'),
    msg(PEOPLE.jess, 2 * HOUR, 'Parking assigned. Package locker setup is next.', ['leasing']),
  ];

  // ── Turn 5: A-122 move-out, complete: shows the finished state ──
  const t5 = newTurn('move_out', 'A-122', 'A2 · 1 bed / 1 bath', 'D. Brooks (outgoing)', -12, PEOPLE.jess);
  advance(t5, ['notice', 'inspect', 'makeready', 'qa'], undefined, 0, now - 11 * DAY);
  t5.messages = [
    msg('system', 11 * DAY, 'Move-out turn started for A-122.', [], true),
    msg('system', 9 * DAY, 'Unit A-122 is Ready to lease.', [], true),
  ];

  const turns = [t1, t2, t3, t4, t5];
  turns.forEach((t) => (t.audit = deriveAudit(t)));
  // Everyone who has joined read the manager's earlier message (blue ticks); the newest is read by one person so far.
  const firstMgr = t1.messages.find((m) => m.by === PEOPLE.demo)!;
  [PEOPLE.marcus, PEOPLE.jess].forEach((v, j) => t1.audit.push({ id: uid(), at: firstMgr.at + (j + 1) * 9 * 60000, by: v, as: USER_ROLE[v] ?? 'manager', kind: 'view', action: 'Viewed thread' }));
  t1.audit.sort((a, b) => a.at - b.at);
  return { users, turns, reads: {}, viewAs: null, settings: mergeSettings(), reports: [], version: 2 };
}
