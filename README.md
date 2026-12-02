# UnitTurn

Internal move-in / move-out workflow app for the property team (maintenance crew, leasing agents, property manager, assistant property manager). Clickable Expo demo.

## Run it on your phone

1. Install **Expo Go** from the App Store / Google Play (use the latest version, this project is Expo SDK 58).
2. On a computer with Node 20+:
   ```bash
   cd unitturn
   npm install
   npx expo start
   ```
3. Scan the QR code with your phone camera (iOS) or the Expo Go app (Android). Phone and computer must be on the same Wi-Fi. If they aren't: `npx expo start --tunnel`.

Also works in a browser: `npx expo start --web`.

## Demo login

| Email | Password | Role |
|---|---|---|
| `beatriz.patel@unitturn.test` | `UnitTurn2026!` | Property Manager |

The login screen has a **Sign in as Beatriz** button (demo user Beatriz Patel). The demo account is a manager, so it can open **More → Preview the app as** and switch between Assistant PM, Maintenance Crew and Leasing to see exactly what each role sees and can do.

Other seeded team members (Marcus, Tom, Sofia, Jess) show as **Invite pending**. As the manager, open **More → Team & logins**, tap a person and set a password to activate their login, or **Add team member** to create new ones.

## Roles and profiles

New people create their own profile from the sign-in screen (**New to the team? Create your profile**) and pick one role:

| Role | Can do |
|---|---|
| Maintenance Crew | Repairs, make-ready work, move-in system checks; start and fix issues |
| Leasing Agent | Inspections, walkthroughs, final QA; verify fixes; start turns |
| Property Manager | Everything, plus team logins and the audit trail |
| Assistant Property Manager | Keys, parking and welcome tasks; start turns; verify fixes; audit trail |

Caveat: anyone can currently pick any role. In production, sign-ups for Property Manager / Assistant Property Manager should wait for approval.

## Audit trail

Every unit keeps its own audit trail (**Audit** tab, visible to Property Manager and Assistant Property Manager): when each person viewed the unit's thread, and who changed the record (tasks completed, proof attached, issues reported/started/fixed/verified, messages posted), each with name, role acted as, and time. Messages show "Seen by" receipts. The trail can be shared as text.

## The workflow

A **turn** is one unit changing hands. Two flavors, each a fixed series of stages with an owner per task and a proof rule per task:

**Move-out:** Notice & scheduling (Assistant PM) → Move-out inspection (Leasing) → Make-ready (Maintenance) → Final QA (Leasing)

**Move-in:** Pre-move-in check (Maintenance) → Leasing walkthrough (Leasing) → Move-in welcome (Assistant PM) → 72-hour follow-up (Leasing)

Rules the app enforces:
- **Proof:** photo/video tasks can't be completed without it. Person + timestamp are recorded automatically.
- **In order:** later stages are locked until the current one is done.
- **Issues:** anything wrong gets logged with a *before* photo/video → Maintenance starts work → attaches an *after* photo/video and marks it fixed → Leasing (or manager) verifies.
- **Gates:** Final QA (move-out) and Front office welcome (move-in) are locked until every issue is verified.
- **Thread:** one shared conversation per unit, with @role tags, system events, and attachments. **Proof** tab gathers every photo/video and exports a text proof report via the share sheet.

## What's real vs. demo

- Photos/videos: real camera/library capture on a phone. Seeded items use placeholder tiles ("Sample photo" button adds one for click-through demos).
- Data and accounts are stored **on the device** (AsyncStorage). Passwords are salted + hashed, but this is demo-grade: nothing is shared between phones.
- For production, swap `src/auth.ts` and `src/store.tsx` persistence for a backend (Supabase or Firebase give you auth, a database and file storage for photos/videos) so the whole team sees the same units, threads and proof, with push notifications for @mentions.

## Code map

- `src/workflow.ts` stages, task templates, proof and lock rules (edit checklists here)
- `src/seed.ts` demo data and the demo account
- `src/store.tsx` state, permissions, auth, persistence
- `src/screens/` every screen
- `src/theme.ts` UnitTurn palette (navy `#17324D`, teal `#3E8795`)
