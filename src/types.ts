export type Role = 'maintenance' | 'leasing' | 'manager' | 'assistant';

export const ROLE_LABEL: Record<Role, string> = {
  maintenance: 'Maintenance Crew',
  leasing: 'Leasing Agent',
  manager: 'Property Manager',
  assistant: 'Assistant Property Manager',
};

export const ROLES: Role[] = ['maintenance', 'leasing', 'manager', 'assistant'];

export const ROLE_BLURB: Record<Role, string> = {
  maintenance: 'Repairs, make-ready work and move-in system checks.',
  leasing: 'Inspections, walkthroughs, keys and welcome tasks; starts turns, verifies and reopens. Same access as the Assistant PM.',
  manager: 'Starts the team, invites people, sets the rules for sign-off and proof.',
  assistant: 'Keys, parking, inspections and walkthroughs; starts turns, verifies and reopens. Same access as a Leasing Agent.',
};

export type TurnType = 'move_out' | 'move_in';
export type Proof = 'photo' | 'video' | 'either' | 'none';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  salt?: string;
  hash?: string; // undefined = invite pending (no password set yet)
  inviteCode?: string; // one-time code emailed by the property manager
  invitedAt?: number;
  invitedBy?: string;
  joinedAt?: number;
  active: boolean;
  approved?: boolean; // backend mode: a manager must approve new sign-ups
  createdAt: number;
}

export interface Media {
  id: string;
  kind: 'photo' | 'video';
  uri?: string; // undefined = seeded placeholder
  label?: string;
  durationMs?: number;
  by: string;
  at: number;
}

export type DraftMedia = Pick<Media, 'kind' | 'uri' | 'label' | 'durationMs'>;

export interface Item {
  id: string;
  stage: string;
  text: string;
  owner: Role;
  proof: Proof;
  done: boolean;
  doneBy?: string;
  doneAs?: Role;
  doneAt?: number;
  note?: string;
  media: Media[];
}

export type IssueStatus = 'open' | 'in_progress' | 'resolved' | 'verified';
export type Priority = 'low' | 'normal' | 'urgent';

export interface Comment {
  id: string;
  by: string;
  at: number;
  text: string;
}

export interface Issue {
  id: string;
  title: string;
  room: string;
  priority: Priority;
  description?: string;
  status: IssueStatus;
  assignee: Role;
  before: Media[];
  after: Media[];
  comments: Comment[];
  createdBy: string;
  createdAt: number;
  startedAt?: number;
  startedBy?: string;
  resolvedAt?: number;
  resolvedBy?: string;
  verifiedAt?: number;
  verifiedBy?: string;
  /** Set when a fix was sent back; a new "after" photo is needed before it can be marked fixed again. */
  sentBackAt?: number;
}

export interface Message {
  id: string;
  by: string; // user id, or 'system'
  at: number;
  text: string;
  mentions: Role[];
  system?: boolean;
  media: Media[];
  likes?: string[]; // user ids
  replyTo?: string; // message id being quoted
  comments?: Comment[]; // threaded comments under this message
}

export interface AuditEntry {
  id: string;
  at: number;
  by: string; // user id
  as: Role; // role the person was acting as
  kind: 'view' | 'update';
  action: string;
  detail?: string;
}

export interface Turn {
  id: string;
  type: TurnType;
  unit: string;
  plan: string;
  person: string;
  date: string; // YYYY-MM-DD (move-out or move-in date)
  createdAt: number;
  createdBy: string;
  items: Item[];
  issues: Issue[];
  messages: Message[];
  audit: AuditEntry[]; // unit-level audit trail: who viewed the thread, who changed the record
  reports?: ReportLog[]; // completion reports sent or saved for this unit
}

/** Per-task proof rule. `required` = absolute (can't complete without it); otherwise recommended only. */
export interface ProofRule { proof: Proof; required: boolean; /** Needed before the unit can be signed off. Default true. */ essential?: boolean }

export interface Settings {
  /** Overrides keyed `${turnType}:${taskIndex}`; anything missing uses the workflow default. */
  proofRules: Record<string, ProofRule>;
  report: {
    recipientRoles: Role[]; // default "to" list: everyone active with these roles
    extraEmails: string[];
    includePhotos: boolean;
    includeResident: boolean; // resident name in the PDF (off by default: data minimisation)
    prompt: boolean; // nudge to send the report when a turn completes
  };
  security: {
    autoLockMinutes: number; // 0 = never
    maskResidents: boolean; // show initials instead of resident names (managers see full)
  };
  team: { name: string };
  signoff: { requireIssuesVerified: boolean };
  storage: { provider: 'device' | 'sharepoint'; site: string; library: string };
  integrations: { entrata: { enabled: boolean; propertyId: string } };
}

export interface ReportLog {
  id: string;
  turnId: string;
  at: number;
  by: string;
  to: string[]; // emails
  method: 'mail' | 'share' | 'print' | 'demo';
  hash: string; // SHA-256 of the report content, for integrity
}

export interface AppData {
  users: User[];
  turns: Turn[];
  reads: Record<string, number>; // `${userId}:${turnId}` -> last read ts
  viewAs: Role | null;
  settings: Settings;
  reports: ReportLog[];
  version: number;
  team?: { id: string; name: string; joinCode: string } | null; // backend mode only
}

export type Tab = 'home' | 'turns' | 'inbox' | 'more';

export type Route =
  | { name: 'turn'; id: string; tab?: 'checklist' | 'issues' | 'proof' | 'thread' | 'audit' }
  | { name: 'issue'; turnId: string; issueId: string }
  | { name: 'newIssue'; turnId: string }
  | { name: 'newTurn' }
  | { name: 'team' }
  | { name: 'addMember' }
  | { name: 'invite'; userId: string }
  | { name: 'password' }
  | { name: 'workflow' }
  | { name: 'report'; turnId: string }
  | { name: 'proofRules' }
  | { name: 'reportSettings' }
  | { name: 'security' }
  | { name: 'integrations' };

export interface Nav {
  push: (r: Route) => void;
  pop: () => void;
  goTab: (t: Tab) => void;
  startTour?: () => void;
}
