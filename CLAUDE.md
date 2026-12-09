# Turnip Crew

App name: **Turnip Crew** (renamed from UnitTurn on 2026-12-09; originally the internal Modera Maintenance app). All user-facing branding is "Turnip Crew"; never reintroduce Modera or UnitTurn branding in the UI.
Technical identifiers keep the old name on purpose (changing them breaks builds, store records or logins): repo `unitturn`, Expo account/slug `unitturn`, bundle/package `com.unitturn.app`, Supabase org/project `UnitTurn`/`unitturn`, demo emails `@unitturn.test`, storage keys `unitturn.*`, site URL unitturn.expo.app.

Internal Expo (React Native, TypeScript) app for property staff: move-in / move-out turns only, with proof (photo/video), per-unit thread, per-unit audit trail, role-based logins.

## Run
npm install && npx expo start   (scan with Expo Go; `npx expo start --web` for browser)
Type-check: npx tsc --noEmit

## Layout
- src/types.ts: Role (maintenance, leasing, manager, assistant), Turn, Item, Issue, Message, AuditEntry
- src/workflow.ts: STAGES, TEMPLATES, permission helpers, lock rules (source of truth for the workflow)
- src/store.tsx: state, auth, audit stamping. Two modes: backend (Supabase, when EXPO_PUBLIC_SUPABASE_* are set) or local demo (AsyncStorage, device-only)
- src/backend.ts: Supabase client, load/save, optimistic-concurrency turn updates, append-only audit, private proof storage, live updates
- supabase/migrations/0001_init.sql: schema + row-level security. supabase/SETUP.md: how to provision. scripts/make-demo-sql.ts: demo data loader (`npm run demo-sql`)
- src/seed.ts: demo data (Ariff McLaren, Property Manager, plus 4 teammates and 5 units). Demo credentials are NOT shown in the app; never print them in UI, README or commits.
- src/screens/: Home (Simple/Detailed toggle), Turns, NewTurn (bed/bath dropdowns, date picker), Turn (Tasks/Issues/Proof/Thread/Audit), Inbox, More, Team, Login
- src/ui.tsx: shared components (Dropdown, DatePickerSheet, Sheet, Segmented...)
- src/Tour.tsx: guided walkthrough for the demo account
- src/Intro.tsx: opening animation (chaos → one checklist → wordmark), skippable, plays on every launch
- Login page has no demo shortcut. Tabs: Sign in / Join with invite / Start a team. Teams are invite-only: the Property Manager invites a person (name, email, role, designation) and shares the one-time code; the person joins with email + code + a password. "Start a team" makes the person its Property Manager. Anyone can reset their own password: "Forgot password?" emails a 6-digit code (Supabase recovery OTP; needs custom SMTP + the template in supabase/templates/recovery.html, see supabase/SETUP.md). Managers can still set passwords as a fallback.
- From the 12-8-26 update (merged 2026-12-09): tasks in any order (gate stages can wait on verified issues), PM-set proof rules per task and sign-off rules (Settings), completion PDF reports with email/share, chat ticks/likes/replies/comments, auto-lock and 12-hour session, name masking. Settings live in `teams.settings`; reports in the turn doc.

## Decisions
- Palette: navy #17324D, teal #3E8795, white surfaces.
- Leasing Agent and Assistant PM have identical capabilities (either can do the other's tasks, start turns, verify, reopen).
- Audit tab is visible to everyone on the team, Maintenance included.
- Reopen: PM, Assistant PM and Leasing can reopen a done task, a verified issue, or a completed unit (reopens its final sign-off stage), with an optional reason posted to the thread and audit.
- Hosted/shared demos use the name "Turnip Crew", not Modera branding.

## ON HOLD (do not change until the user confirms)
Remove "Move-in welcome" stage (internal app, no resident messaging) and replace "Leasing walkthrough" with just the pre-move-in check. Open: does 72-hour follow-up stay? does move-out key-return stay with Assistant PM?

## Backend (live)
- Supabase org `UnitTurn`, project `unitturn` (ref dzxmdlcnwsbzzmolwhzt, us-east-1). Migrations 0001–0004 applied (0004 on 2026-12-09: invites, team settings, shared read receipts, audit readable by the whole team). Edge functions: `sign-up` (public; start a team, or accept an invite code) and `team-admin` (manager-only: invite, resend_invite, cancel_invite, create_member, set_password); invite versions deployed 2026-12-09 (invite codes look like ABCD-1234; dash and case optional when joining); source in supabase/functions/. Demo team "Demo Property" loaded. Verified live 2026-12-09: Ariff signs in, invite → join with code, Audit visible to Leasing, settings save to teams.settings, report generates. Test account invite.test235213@unitturn.test was deactivated after testing. Password reset emails live 2026-12-09: custom SMTP via the owner's Gmail (app password), recovery template with {{ .Token }}, 6-digit codes, Site URL https://unitturn.expo.app; verified end to end (code → new password → sign in). Template changes took ~3 minutes to reach outgoing mail. Test account pkp2786@gmail.com on Demo Property was deactivated after testing.
- .env holds the public URL + publishable key (safe to commit). Never commit the demo password.
- Verified end-to-end: Ariff signs in, units load, messages save, audit appends, photo uploads to private storage and displays.

## Data retention
Nothing in the app deletes data: no DELETE policies on turns/audit, audit is insert-only (server-stamped), no cron/cleanup jobs (checked 2026-12-09). Supabase org is on the Free plan: no backups, project pauses after ~1 week with no activity (data kept). Recommend Pro before relying on it for pre/post metrics.

## Production gaps
Push notifications not built yet. Not tested on a physical phone (native camera/video).

## Hosting
- Web version (desktop): https://unitturn--app.expo.app (EAS Hosting alias `app`, same live Supabase backend as the phones). Deploy: `npx expo export --platform web && eas deploy --export-dir dist --alias app` (no --prod; --prod is the store info site). In a computer browser (web, width >= 900) screens switch to desktop layouts via `useDesktop()` in src/ui.tsx: sidebar nav, Units table, dashboard grid, unit page with the thread docked on the right, two-pane Inbox, dialogs instead of sheets, forms centered at 760px. Phones and narrow windows keep the phone layout unchanged. Web: invites and reports open mailto (report = print-to-PDF then email; browsers can't attach files), mouse/keyboard count as activity for auto-lock, browser Back follows in-app navigation.
- Phone apps: iOS + Android via EAS. Do NOT deploy to the Netlify "Rygim" team or any Rygmi account; the old unitturn site there is to be deleted by the owner.
- Store info pages (landing, privacy, support) live in site/ and are hosted on EAS Hosting under the `unitturn` Expo account: https://unitturn.expo.app (`eas deploy --export-dir site --alias unitturn --prod`). Support email: pkp2786@gmail.com.
- Never use Rygmi accounts (Netlify Rygim team, rygmi.com, Rygmi Microsoft 365) for Turnip Crew.

## iOS / TestFlight
- Bundle ID: com.unitturn.app (own app, separate from the owner's other apps on the same personal Apple Developer account).
- Builds run in the cloud with EAS (eas.json: development / preview / production profiles, EXPO_PUBLIC_APP_ENV set per profile). No Mac needed.
- Ship to TestFlight: `npx eas-cli build -p ios --profile production --auto-submit` (needs EXPO_TOKEN and the App Store Connect API key via EXPO_ASC_API_KEY_PATH / EXPO_ASC_KEY_ID / EXPO_ASC_ISSUER_ID).
- Icons: assets/icon.png, adaptive-icon.png, splash-icon.png, favicon.png.

## Builds & stores (Expo account `unitturn`, robot `unitturn-builds`)
- iOS: bundle com.unitturn.app, App Store Connect app "Turnip Crew" (was "UnitTurn: Move-In & Move-Out") (ascAppId 6841929611, team 3SMLNXBHLC). Build 1.0.0 (5) (2026-12-09: invites, reports, PM rules, reopen, password reset, tour fix) on TestFlight internal + submitted to beta review for the external group (Ariff, Beatriz).
- Submit: `eas submit -p ios --latest` with EXPO_ASC_API_KEY_PATH pointing at the .p8 (never commit the key).
- Android: team testing via EAS preview APK (internal distribution; same live backend). Latest 2026-12-09 build ea7f91ba. Play Console: owner signing up as a personal account (developer name "Turnip Crew"); next is internal testing there.

## Working from anywhere
- Source of truth: GitHub repo pratikpatelpersonal/unitturn (private). Builds run on EAS; nothing depends on a local computer.
