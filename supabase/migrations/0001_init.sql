-- UnitTurn backend schema (Supabase / Postgres).
-- Every row belongs to a team; members only ever see their own team's data.
-- The audit trail is append-only: no update or delete is allowed for anyone using the app.

create extension if not exists pgcrypto;

-- ── Teams ───────────────────────────────────────────────────────────────
create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  join_code   text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  created_at  timestamptz not null default now()
);

-- ── People ──────────────────────────────────────────────────────────────
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  team_id     uuid references public.teams(id) on delete set null,
  name        text not null,
  email       text not null,
  role        text not null check (role in ('maintenance','leasing','manager','assistant')),
  title       text not null default '',
  approved    boolean not null default false,  -- a manager must approve new sign-ups
  active      boolean not null default true,   -- a manager can deactivate someone
  created_at  timestamptz not null default now()
);
create index on public.profiles(team_id);

-- Helpers used by the security rules. security definer so they can read profiles
-- without tripping the profiles policies themselves.
create or replace function public.my_team() returns uuid
language sql stable security definer set search_path = public as $$
  select team_id from profiles where id = auth.uid() and approved and active
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and approved and active
$$;

-- New auth users get a profile automatically. They join a team with its join code
-- and wait for a manager to approve them.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t uuid;
  r text := coalesce(new.raw_user_meta_data->>'role', 'maintenance');
begin
  select id into t from teams where join_code = upper(trim(coalesce(new.raw_user_meta_data->>'team_code', '')));
  if r not in ('maintenance','leasing','manager','assistant') then r := 'maintenance'; end if;
  insert into profiles (id, team_id, name, email, role, title, approved)
  values (
    new.id, t,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)),
    lower(new.email), r,
    coalesce(new.raw_user_meta_data->>'title', ''),
    false
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Turns (one unit changing hands) ────────────────────────────────────
-- doc holds the checklist, issues and thread. version enables safe concurrent edits:
-- the app only writes if the version it read is still current, otherwise it re-applies.
create table public.turns (
  id          text primary key,
  team_id     uuid not null references public.teams(id) on delete cascade,
  doc         jsonb not null,
  version     integer not null default 1,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on public.turns(team_id);

-- ── Audit trail (append-only) ───────────────────────────────────────────
create table public.audit (
  id        text primary key,
  team_id   uuid not null references public.teams(id) on delete cascade,
  turn_id   text not null references public.turns(id) on delete cascade,
  at        timestamptz not null default now(),
  by        uuid not null references public.profiles(id),
  as_role   text not null,
  kind      text not null check (kind in ('view','update')),
  action    text not null,
  detail    text
);
create index on public.audit(turn_id, at);

-- ── Read receipts / unread counts ───────────────────────────────────────
create table public.reads (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  turn_id  text not null references public.turns(id) on delete cascade,
  at       timestamptz not null default now(),
  primary key (user_id, turn_id)
);

-- ── Security rules ──────────────────────────────────────────────────────
alter table public.teams    enable row level security;
alter table public.profiles enable row level security;
alter table public.turns    enable row level security;
alter table public.audit    enable row level security;
alter table public.reads    enable row level security;

create policy "team: members read" on public.teams for select using (id = public.my_team());

create policy "profiles: self or team" on public.profiles for select
  using (id = auth.uid() or team_id = public.my_team());
create policy "profiles: manager edits team" on public.profiles for update
  using (team_id = public.my_team() and public.my_role() = 'manager')
  with check (team_id = public.my_team());

create policy "turns: team read"   on public.turns for select using (team_id = public.my_team());
create policy "turns: team create" on public.turns for insert
  with check (team_id = public.my_team() and public.my_role() in ('leasing','manager','assistant'));
create policy "turns: team update" on public.turns for update
  using (team_id = public.my_team()) with check (team_id = public.my_team());

create policy "audit: read" on public.audit for select
  using (team_id = public.my_team() and (public.my_role() in ('manager','assistant') or by = auth.uid()));
create policy "audit: append own" on public.audit for insert
  with check (team_id = public.my_team() and by = auth.uid());
-- (no update / delete policies: entries can never be changed or removed from the app)

create policy "reads: own" on public.reads for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Stamp audit time and turn updates on the server so the clock can't be faked.
create or replace function public.stamp_now() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'audit' then new.at := now(); else new.updated_at := now(); end if;
  return new;
end $$;
create trigger audit_stamp before insert on public.audit for each row execute function public.stamp_now();
create trigger turns_stamp before update on public.turns for each row execute function public.stamp_now();

-- ── Live updates ────────────────────────────────────────────────────────
alter publication supabase_realtime add table public.turns, public.audit, public.profiles;

-- ── Photo / video proof storage (private) ──────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit)
values ('proof', 'proof', false, 104857600)  -- 100 MB per file
on conflict (id) do nothing;

create policy "proof: team read" on storage.objects for select
  using (bucket_id = 'proof' and (storage.foldername(name))[1] = public.my_team()::text);
create policy "proof: team upload" on storage.objects for insert
  with check (bucket_id = 'proof' and (storage.foldername(name))[1] = public.my_team()::text);
