# Backend setup (Supabase) — kept separate from all other projects

1. In Supabase, create a NEW organization named `UnitTurn` (do not reuse another app's org),
   then a project `unitturn` in it (region: US East, free plan is fine to start).
2. Apply `supabase/migrations/0001_init.sql` (tables, security rules, storage bucket, live updates).
3. Load the demo property with Ariff McLaren as Property Manager:
   - Generate a strong password for Ariff (never commit it; give it to the owner in chat only).
   - `DEMO_PW='<password>' npm run -s demo-sql > <private path>/demo.sql`, then run that SQL.
4. Auth settings: Site URL `https://unitturn.expo.app` (the store info site); add redirect URL `https://unitturn--app.expo.app/**` (the web app).
   Keep "Confirm email" ON.
5. Put the project URL and anon (publishable) key in `.env` at the repo root (both are public by design;
   the security rules are what protect data):
       EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
       EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   Commit `.env`. EAS builds and `expo export` pick it up automatically.
6. Rebuild + deploy the website, then sign in as Ariff to check units, photos and the audit trail load.

Verified locally against Postgres 16 with Supabase stand-ins: migration + demo data load, and the
security rules hold (team isolation, crew can't start turns or self-promote, audit is append-only,
unapproved sign-ups see nothing, storage limited to the team's folder).

## Self-serve password reset (email code)
"Forgot password?" on the sign-in screen emails a 6-digit code, then the person sets a new password.
1. Authentication → Emails → SMTP settings: turn on custom SMTP (e.g. Resend, Postmark, SendGrid, or a Gmail
   app password). Supabase's built-in mailer only delivers to the project's own team members and is limited
   to a few emails an hour, so staff would not get their codes without this.
2. Authentication → Emails → "Reset password" template: paste supabase/templates/recovery.html
   (subject "Your Turnip Crew reset code"). The template must include {{ .Token }}.
3. Authentication → URL Configuration: Site URL = https://unitturn.expo.app. Email OTP length = 6 (the app says "6-digit").
   Template changes can take a few minutes to reach outgoing mail.
4. Authentication → Rate limits: keep the default email limit or raise it to suit the team size.
Managers can still set a password for anyone on their team (team-admin `set_password`) as a fallback.
