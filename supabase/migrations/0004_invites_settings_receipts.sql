-- Invite-only teams, Property Manager settings, and read receipts the whole team can see.

-- ── Team settings (proof rules, sign-off rule, report and security settings) ──
alter table public.teams add column if not exists settings jsonb not null default '{}'::jsonb;
-- (managers already update their own team row through "team: manager renames")

-- ── Invites ────────────────────────────────────────────────────────────
-- The Property Manager invites a person with a role and designation; they join with
-- their email and the one-time code. Written only by the server functions.
create table public.invites (
  id            uuid primary key default gen_random_uuid(),
  team_id       uuid not null references public.teams(id) on delete cascade,
  email         text not null,
  name          text not null,
  role          text not null check (role in ('maintenance','leasing','manager','assistant')),
  title         text not null default '',
  code          text not null,
  invited_by    uuid references public.profiles(id) on delete set null,
  invited_at    timestamptz not null default now(),
  accepted_at   timestamptz,
  cancelled_at  timestamptz
);
create index on public.invites(team_id);
create unique index invites_one_open_per_email on public.invites(team_id, lower(email))
  where accepted_at is null and cancelled_at is null;

alter table public.invites enable row level security;
create policy "invites: manager reads" on public.invites for select
  using (team_id = public.my_team() and public.my_role() = 'manager');
-- no insert/update/delete policies: only the team-admin and sign-up functions write invites

-- ── Read receipts visible to the team (WhatsApp-style ticks) ─────────────
create policy "reads: team sees receipts" on public.reads for select
  using (exists (select 1 from public.turns t where t.id = reads.turn_id and t.team_id = public.my_team()));

-- ── Live updates for settings, invites and receipts ─────────────────────
alter publication supabase_realtime add table public.teams, public.invites, public.reads;

-- ── Leasing Agents get the same access as the Assistant PM, including the audit trail ──
drop policy if exists "audit: read" on public.audit;
create policy "audit: read" on public.audit for select
  using (team_id = public.my_team() and (public.my_role() in ('manager','assistant','leasing') or by = auth.uid()));
