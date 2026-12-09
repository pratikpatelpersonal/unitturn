import { remoteEnabled } from './backend';
import { DEFAULT_SETTINGS } from './settings';
import { Issue, Item, Proof, ProofRule, Role, Settings, Turn, TurnType } from './types';

// The Property Manager's live settings, set by the store on every render so
// completion and sign-off rules apply everywhere without threading settings through.
let ACTIVE: Settings = DEFAULT_SETTINGS;
export function setActiveSettings(s: Settings) { ACTIVE = s; }
export const activeSettings = () => ACTIVE;

// ─────────────────────────────────────────────────────────────────────────
//  THE TURNIP CREW WORKFLOW
//  A "turn" is one unit changing hands: a MOVE-OUT (make the unit ready) or
//  a MOVE-IN (make sure the new resident gets a perfect first day).
//  A turn is a set of stages, but tasks can be done in ANY order: people jump
//  around as the unit allows. Every task has an owner role and a proof rule
//  (photo / video / either / none) that the Property Manager can tune and mark
//  as required or recommended. The final sign-off stage is gated until every
//  issue is fixed AND verified by a second person.
// ─────────────────────────────────────────────────────────────────────────

export interface StageDef {
  key: string;
  label: string;
  owner: Role;
  blurb: string;
  gate?: boolean; // locked until every logged issue is verified
}

export const STAGES: Record<TurnType, StageDef[]> = {
  move_out: [
    { key: 'notice', label: 'Notice & scheduling', owner: 'assistant', blurb: 'Confirm notice, key return, elevator booking.' },
    { key: 'inspect', label: 'Move-out inspection', owner: 'leasing', blurb: 'Photo + video every room the day the resident leaves.' },
    { key: 'makeready', label: 'Make-ready', owner: 'maintenance', blurb: 'Fix the punch list, service systems, paint, clean.' },
    { key: 'qa', label: 'Final QA', owner: 'leasing', blurb: 'Independent sign-off before the unit is marked ready.', gate: true },
  ],
  move_in: [
    { key: 'prep', label: 'Pre-move-in check', owner: 'maintenance', blurb: 'Prove every system works before keys change hands.' },
    { key: 'walk', label: 'Leasing walkthrough', owner: 'leasing', blurb: 'Baseline condition photos + video with the resident.' },
    { key: 'welcome', label: 'Move-in welcome', owner: 'assistant', blurb: 'Parking, lockers, elevator, keys & fobs.', gate: true },
    { key: 'followup', label: '72-hour follow-up', owner: 'leasing', blurb: 'Check in and sweep for anything missed.' },
  ],
};

export const TYPE_LABEL: Record<TurnType, string> = {
  move_out: 'Move-out',
  move_in: 'Move-in',
};

export const DONE_LABEL: Record<TurnType, string> = {
  move_out: 'Ready to lease',
  move_in: 'Move-in complete',
};

interface Tpl {
  stage: string;
  text: string;
  owner: Role;
  proof: Proof;
}

const T = (stage: string, owner: Role, proof: Proof, text: string): Tpl => ({ stage, owner, proof, text });

export const TEMPLATES: Record<TurnType, Tpl[]> = {
  move_out: [
    T('notice', 'assistant', 'none', 'Confirm written notice and move-out date'),
    T('notice', 'assistant', 'none', 'Schedule key, fob and garage-remote return'),
    T('notice', 'assistant', 'none', 'Reserve service elevator and loading window'),
    T('notice', 'assistant', 'none', 'Collect forwarding address; confirm final utility reads'),

    T('inspect', 'leasing', 'photo', 'Photos: entry and living room'),
    T('inspect', 'leasing', 'photo', 'Photos: kitchen, appliances and cabinets'),
    T('inspect', 'leasing', 'photo', 'Photos: bedrooms and closets'),
    T('inspect', 'leasing', 'photo', 'Photos: bathrooms'),
    T('inspect', 'leasing', 'video', 'Video: slow full walk-through of the unit'),
    T('inspect', 'assistant', 'photo', 'Keys, fobs and garage remotes returned (photo of the set)'),
    T('inspect', 'leasing', 'none', 'Compare to move-in baseline and log all damage as issues'),

    T('makeready', 'maintenance', 'photo', 'Replace HVAC filter'),
    T('makeready', 'maintenance', 'photo', 'Test smoke and CO detectors; replace batteries'),
    T('makeready', 'maintenance', 'photo', 'Check under-sink plumbing and water heater for leaks'),
    T('makeready', 'maintenance', 'video', 'Test range, dishwasher, fridge, washer and dryer'),
    T('makeready', 'maintenance', 'photo', 'Patch and touch-up paint'),
    T('makeready', 'maintenance', 'none', 'Re-key lock and reprogram fob access'),
    T('makeready', 'maintenance', 'photo', 'Deep clean complete'),

    T('qa', 'leasing', 'photo', 'Final QA photos: living room and kitchen'),
    T('qa', 'leasing', 'photo', 'Final QA photos: bedrooms and bathrooms'),
    T('qa', 'leasing', 'none', 'Mark unit Ready to Lease in the property system'),
  ],
  move_in: [
    T('prep', 'maintenance', 'photo', 'Heating and cooling working (photo of thermostat)'),
    T('prep', 'maintenance', 'photo', 'Smoke and CO detectors tested'),
    T('prep', 'maintenance', 'video', 'Hot water, pressure and toilets checked; no leaks'),
    T('prep', 'maintenance', 'video', 'Appliances tested including washer, dryer and gas cooktop'),
    T('prep', 'maintenance', 'photo', 'Lights, outlets and GFCIs tested'),
    T('prep', 'maintenance', 'photo', 'Door lock, windows and blinds working'),
    T('prep', 'maintenance', 'none', 'Lock and fob programmed for the new resident'),

    T('walk', 'leasing', 'photo', 'Baseline condition photos of every room'),
    T('walk', 'leasing', 'video', 'Baseline video walkthrough'),
    T('walk', 'leasing', 'photo', 'Condition form reviewed with resident (photo of signed form)'),
    T('walk', 'leasing', 'none', 'Appliance and thermostat orientation given'),

    T('welcome', 'assistant', 'photo', 'Parking assigned and garage remote issued'),
    T('welcome', 'assistant', 'none', 'Package locker and resident portal set up'),
    T('welcome', 'assistant', 'none', 'Service elevator reserved for move day'),
    T('welcome', 'assistant', 'photo', 'Keys and fobs handed off (photo of signed receipt)'),

    T('followup', 'leasing', 'none', '72-hour check-in call with the resident'),
    T('followup', 'maintenance', 'photo', '72-hour maintenance sweep for anything missed'),
  ],
};

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function buildItems(type: TurnType, turnId: string): Item[] {
  return TEMPLATES[type].map((t, i) => ({
    id: `${turnId}_i${i}`,
    stage: t.stage,
    text: t.text,
    owner: t.owner,
    proof: t.proof,
    done: false,
    media: [],
  }));
}

export function stageDef(turn: Turn, key: string): StageDef {
  // Fallback keeps older units rendering if a stage is ever renamed or removed.
  return STAGES[turn.type].find((s) => s.key === key) ?? { key, label: key, owner: 'manager', blurb: '' };
}

export function stageItems(turn: Turn, key: string): Item[] {
  return turn.items.filter((i) => i.stage === key);
}

export function stageDone(turn: Turn, key: string): boolean {
  return stageItems(turn, key).every((i) => i.done);
}

/** First stage that still has unfinished tasks, or null when every task is done. */
export function currentStageKey(turn: Turn): string | null {
  for (const s of STAGES[turn.type]) if (!stageDone(turn, s.key)) return s.key;
  return null;
}

export function unverifiedIssues(turn: Turn): Issue[] {
  return turn.issues.filter((i) => i.status !== 'verified');
}

/** Tasks the Property Manager marked as needed for sign-off. */
export function essentialItems(turn: Turn): Item[] {
  return turn.items.filter((i) => ruleOf(ACTIVE, turn, i).essential !== false);
}

/** Complete = every task needed for sign-off is done (+ all issues verified, if the PM requires it). Optional tasks don't block. */
export function isComplete(turn: Turn): boolean {
  if (essentialItems(turn).some((i) => !i.done)) return false;
  return !ACTIVE.signoff.requireIssuesVerified || unverifiedIssues(turn).length === 0;
}

export function progress(turn: Turn) {
  const done = turn.items.filter((i) => i.done).length;
  const total = turn.items.length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function statusLabel(turn: Turn): string {
  if (isComplete(turn)) return DONE_LABEL[turn.type];
  const cur = STAGES[turn.type].find((s) => essentialItems(turn).some((i) => i.stage === s.key && !i.done))?.key;
  if (!cur) return 'Verify open issues';
  return stageDef(turn, cur).label;
}

/** Why a task can't be completed right now, or null if it can. Tasks can be done in any order; only the final sign-off waits on issues. */
export function lockReason(turn: Turn, item: Item): string | null {
  if (item.done) return null;
  if (stageDef(turn, item.stage).gate && ACTIVE.signoff.requireIssuesVerified) {
    const n = unverifiedIssues(turn).length;
    if (n) return `Fix and verify ${n} open issue${n > 1 ? 's' : ''} first`;
  }
  return null;
}

/** Effective proof rule for a task: the Property Manager's override, else the workflow default (photo/video tasks are required). */
export function ruleOf(settings: Settings, turn: Turn, item: Item): ProofRule {
  const idx = turn.items.findIndex((i) => i.id === item.id);
  return settings.proofRules[`${turn.type}:${idx}`] ?? { proof: item.proof, required: item.proof !== 'none', essential: true };
}

export function defaultRule(type: TurnType, idx: number): ProofRule {
  const p = TEMPLATES[type][idx].proof;
  return { proof: p, required: p !== 'none', essential: true };
}

/** True when the attached media satisfies the rule's photo/video type. */
export function proofMet(item: Item, rule: ProofRule): boolean {
  const real = item.media.filter((m) => !remoteEnabled || !!m.uri); // demo placeholders only count in the local demo
  const photos = real.filter((m) => m.kind === 'photo').length;
  const videos = real.filter((m) => m.kind === 'video').length;
  switch (rule.proof) {
    case 'photo': return photos > 0;
    case 'video': return videos > 0;
    case 'either': return photos + videos > 0;
    default: return true;
  }
}

/** Can the task be completed? Only a *required* rule blocks completion. */
export function proofOk(item: Item, rule: ProofRule): boolean {
  return !rule.required || proofMet(item, rule);
}

export function proofLabel(rule: ProofRule): string {
  if (rule.proof === 'none') return 'No proof needed';
  const what = rule.proof === 'either' ? 'Photo or video' : rule.proof === 'photo' ? 'Photo' : 'Video';
  return `${what} ${rule.required ? 'required' : 'recommended'}`;
}

export const PROOF_LABEL: Record<Proof, string> = {
  photo: 'Photo required',
  video: 'Video required',
  either: 'Photo or video required',
  none: 'No proof needed',
};

/** Leasing Agents and Assistant PMs have identical capabilities: either can do the other's tasks. */
export const isOffice = (r: Role) => r === 'leasing' || r === 'assistant';

export function canDoItem(role: Role, item: Item): boolean {
  return role === 'manager' || item.owner === role || (isOffice(role) && isOffice(item.owner));
}

export const canFix = (r: Role) => r === 'maintenance' || r === 'manager';
export const canVerify = (r: Role) => r === 'manager' || isOffice(r);
export const canStartTurn = (r: Role) => r === 'manager' || isOffice(r);
/** Reopen a finished task, a verified issue or a completed turn. */
export const canReopen = (r: Role) => r === 'manager' || isOffice(r);
/** Everyone on the team can see the audit trail (the database enforces the same rule). */
export const canSeeAudit = (_r: Role) => true;

/** Tasks to reopen when a completed turn is reopened: the last stage that has tasks (its sign-off). */
export function finalStageItems(turn: Turn): Item[] {
  const keys = STAGES[turn.type].map((s) => s.key).filter((k) => turn.items.some((i) => i.stage === k));
  const last = keys[keys.length - 1];
  return turn.items.filter((i) => i.stage === last && i.done);
}

export function turnMedia(turn: Turn) {
  let n = 0;
  turn.items.forEach((i) => (n += i.media.length));
  turn.issues.forEach((i) => (n += i.before.length + i.after.length));
  turn.messages.forEach((m) => (n += m.media.length));
  return n;
}

export const ISSUE_STATUS_LABEL = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Fixed · needs verify',
  verified: 'Verified',
} as const;
