# UnitTurn

Public/hosted name for the internal Modera Maintenance app. All branding in this codebase is "UnitTurn"; never reintroduce Modera branding here.

Internal Expo (React Native, TypeScript) app for property staff: move-in / move-out turns only, with proof (photo/video), per-unit thread, per-unit audit trail, role-based logins.

## Run
npm install && npx expo start   (scan with Expo Go; `npx expo start --web` for browser)
Type-check: npx tsc --noEmit

## Layout
- src/types.ts: Role (maintenance, leasing, manager, assistant), Turn, Item, Issue, Message, AuditEntry
- src/workflow.ts: STAGES, TEMPLATES, permission helpers, lock rules (source of truth for the workflow)
- src/store.tsx: state, auth, audit stamping, AsyncStorage persistence (device-local, demo-grade)
- src/seed.ts: demo data. Demo login: ariff.mclaren@unitturn.test / UnitTurn2026! (Property Manager)
- src/screens/: Home (Simple/Detailed toggle), Turns, NewTurn (bed/bath dropdowns, date picker), Turn (Tasks/Issues/Proof/Thread/Audit), Inbox, More, Team, Login
- src/ui.tsx: shared components (Dropdown, DatePickerSheet, Sheet, Segmented...)
- src/Tour.tsx: guided walkthrough for the demo account
- src/Intro.tsx: opening animation (chaos → one checklist → wordmark), skippable, plays on every launch
- Login page is kept for illustration; demo card at the bottom signs in as Ariff McLaren (u_demo, Property Manager) in one tap

## Decisions
- Palette: navy #17324D, teal #3E8795, white surfaces.
- Audit tab visible to Property Manager and Assistant PM only.
- Hosted/shared demos must use the placeholder name "UnitTurn", not Modera branding.

## ON HOLD (do not change until the user confirms)
Remove "Move-in welcome" stage (internal app, no resident messaging) and replace "Leasing walkthrough" with just the pre-move-in check. Open: does 72-hour follow-up stay? does move-out key-return stay with Assistant PM?

## Production gaps
Needs a backend (Supabase/Firebase) for shared data, tamper-resistant audit, media storage, push, and approval for manager/assistant sign-ups. Not tested on a physical phone (native camera/video).

## Hosting (kept separate from other apps)
- Netlify project `unitturn` in the Rygim team. Config: netlify.toml (build: expo web export → dist).
- Its own env vars live on that project only; nothing shared with rygmi.com or other sites.

## iOS / TestFlight
- Bundle ID: com.unitturn.app (own app, separate from the owner's other apps on the same personal Apple Developer account).
- Builds run in the cloud with EAS (eas.json: development / preview / production profiles, EXPO_PUBLIC_APP_ENV set per profile). No Mac needed.
- Ship to TestFlight: `npx eas-cli build -p ios --profile production --auto-submit` (needs EXPO_TOKEN and an App Store Connect API key stored on expo.dev).
- Icons: assets/icon.png, adaptive-icon.png, splash-icon.png, favicon.png.

## Working from anywhere
- Source of truth is the GitHub repo; Netlify deploys the web build from it. Nothing depends on a local computer.
