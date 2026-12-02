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
  leasing: 'Inspections, walkthroughs and verifying fixes.',
  manager: 'Sees everything, manages logins, reviews the audit trail.',
  assistant: 'Keys, parking and welcome tasks, starts turns, verifies fixes, reviews the audit trail.',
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
}

export interface Message {
  id: string;
  by: string; // user id, or 'system'
  at: number;
  text: string;
  mentions: Role[];
  system?: boolean;
  media: Media[];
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
}

export interface AppData {
  users: User[];
  turns: Turn[];
  reads: Record<string, number>; // `${userId}:${turnId}` -> last read ts
  viewAs: Role | null;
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
  | { name: 'password' }
  | { name: 'workflow' };

export interface Nav {
  push: (r: Route) => void;
  pop: () => void;
  goTab: (t: Tab) => void;
  startTour?: () => void;
}
