# Backend setup (Supabase) — kept separate from all other projects

1. In Supabase, create a NEW organization named `UnitTurn` (do not reuse another app's org),
   then a project `unitturn` in it (region: US East, free plan is fine to start).
2. Apply `supabase/migrations/0001_init.sql` (tables, security rules, storage bucket, live updates).
3. Load the demo property with Ariff McLaren as Property Manager:
   - Generate a strong password for Ariff (never commit it; give it to the owner in chat only).
   - `DEMO_PW='<password>' npm run -s demo-sql > <private path>/demo.sql`, then run that SQL.
4. Auth settings: Site URL `https://unitturn.netlify.app`; add redirect URL `https://unitturn.netlify.app/**`.
   Keep "Confirm email" ON.
5. Put the project URL and anon (publishable) key in `.env` at the repo root (both are public by design;
   the security rules are what protect data):
       EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
       EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   Commit `.env`. Netlify and EAS builds pick it up automatically.
6. Rebuild + deploy the website, then sign in as Ariff to check units, photos and the audit trail load.

Verified locally against Postgres 16 with Supabase stand-ins: migration + demo data load, and the
security rules hold (team isolation, crew can't start turns or self-promote, audit is append-only,
unapproved sign-ups see nothing, storage limited to the team's folder).
