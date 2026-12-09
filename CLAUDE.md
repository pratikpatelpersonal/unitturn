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
- Supabase org `UnitTurn`, project `unitturn` (ref dzxmdlcnwsbzzmolwhzt, us-east-1). Migrations 0001–0005 applied (0004 on 2026-12-09: invites, team settings, shared read receipts, audit readable by the whole team). Edge functions: `sign-up` (public; start a team, or accept an invite code) and `team-admin` (manager-only: invite, resend_invite, cancel_invite, create_member, set_password); v3 deployed 2026-12-09 (invite codes look like ABCD-1234; dash and case optional when joining; codes expire after 14 days; deactivated logins can be re-invited); source in supabase/functions/. Demo team "Demo Property" loaded. Verified live 2026-12-09: Ariff signs in, invite → join with code, Audit visible to Leasing, settings save to teams.settings, report generates. Test account invite.test235213@unitturn.test was deactivated after testing. Password reset emails live 2026-12-09: custom SMTP via the owner's Gmail (app password), recovery template with {{ .Token }}, 6-digit codes, Site URL https://unitturn.expo.app; verified end to end (code → new password → sign in). Template changes took ~3 minutes to reach outgoing mail. Test account pkp2786@gmail.com on Demo Property was deactivated after testing.
- .env holds the public URL + publishable key (safe to commit). Never commit the demo password.
- Verified end-to-end: Ariff signs in, units load, messages save, audit appends, photo uploads to private storage and displays.

## QA pass (2026-12-09, before the first test group)
Three code reviews (logic, backend/RLS, screens/platform) plus a scripted browser walkthrough of every flow at phone and desktop size (`scratchpad/webv/qa.js` in the session; local demo mode). Fixed: phone uploads (`Response.blob().arrayBuffer()` doesn't exist in React Native, now `arrayBuffer()` straight from fetch), demo "Sample photo/video" placeholders hidden in backend mode and never counted as proof there, settings saved from a live ref (several toggles in a row no longer overwrite each other; one save per burst), `loadTeam` throws on query errors instead of looking like an empty team, media URL swap after upload is always written, failed saves/uploads are kept and retried (banner with Retry; also on app foreground), realtime reloads are targeted (reads/people/team) and skip units with a save in flight, deactivation/`SIGNED_OUT` mid-session locks the app, code-based password reset no longer hijacked by `PASSWORD_RECOVERY`, 12-hour expiry checked while open, issue/task transitions re-validated on the server copy, send-back requires a new "after" photo, cancelled report emails aren't logged as sent, report recipients exclude pending invites, iOS keyboard insets on scrolling screens, light status bar on navy screens, thread opens at the newest message (Enter sends on web), name masking follows the previewed role, invite flow has a fallback when the phone has no mail app, invite codes normalised client-side, browser Back/Forward track depth, tour offered once per device (replay from More), intro skipped on web refresh with a live session, friendlier error text throughout.
Server: migration 0005 (audit/turn FKs `on delete restrict`, audit/reads writes scoped to own team, reads index) applied live; edge functions v3 (invite codes expire after 14 days; a deactivated or team-less login can be re-invited and joins with its existing password).
Owner to-do in the Supabase dashboard: turn off "Allow new users to sign up" under Auth (the app's functions create users themselves), enable leaked-password protection, and move to Pro before relying on the data.
Sandbox note: Metro's file watcher is unreliable here; after editing `src/`, restart `expo start --web --clear` before browser testing or the old bundle is served.

## Data retention
Nothing in the app deletes data: no DELETE policies on turns/audit, audit is insert-only (server-stamped), no cron/cleanup jobs; since 0005 a turn/team row can't be deleted while audit rows reference it (checked 2026-12-09). Supabase org is on the Free plan: no backups, project pauses after ~1 week with no activity (data kept). Recommend Pro before relying on it for pre/post metrics.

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
- iOS: bundle com.unitturn.app, App Store Connect app "Turnip Crew" (was "UnitTurn: Move-In & Move-Out") (ascAppId 6841929611, team 3SMLNXBHLC). Build 1.0.0 (7) (2026-12-09, after the QA pass; 6 was a cancelled attempt) on TestFlight, in the external group (Ariff, Beatriz) and submitted to beta review. Build 5 was the previous external build.
- Submit: `eas submit -p ios --latest` with EXPO_ASC_API_KEY_PATH pointing at the .p8 (never commit the key).
- Android: team testing via EAS preview APK (internal distribution; same live backend). Latest 2026-12-09 (post-QA) APK: https://expo.dev/artifacts/eas/PKaeJzC0AIdBauchOFx-9DrIOuZD4S2MLUsOrwC99O8.apk (the earlier LrDdTjBy… link is the pre-QA build; don't send it). Play Console: owner signing up as a personal account (developer name "Turnip Crew"); next is internal testing there. Post-QA production AAB: https://expo.dev/artifacts/eas/5clX1MIngkM351MFPSwIHLedP0ZPsDCon-hSBC5CsGk.aab

## Working from anywhere
- Source of truth: GitHub repo pratikpatelpersonal/unitturn (private). Builds run on EAS; nothing depends on a local computer.
