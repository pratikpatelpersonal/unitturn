-- History is permanent: a unit, team or person can never take its audit trail with it.
-- (Nothing in the app deletes rows; this guards against an accidental delete in the dashboard.)
alter table public.audit drop constraint if exists audit_turn_id_fkey;
alter table public.audit add constraint audit_turn_id_fkey
  foreign key (turn_id) references public.turns(id) on delete restrict;
alter table public.audit drop constraint if exists audit_team_id_fkey;
alter table public.audit add constraint audit_team_id_fkey
  foreign key (team_id) references public.teams(id) on delete restrict;
alter table public.turns drop constraint if exists turns_team_id_fkey;
alter table public.turns add constraint turns_team_id_fkey
  foreign key (team_id) references public.teams(id) on delete restrict;

-- Audit entries and read markers can only be attached to units on the writer's own team.
drop policy if exists "audit: append own" on public.audit;
create policy "audit: append own" on public.audit for insert
  with check (
    team_id = public.my_team() and by = auth.uid()
    and exists (select 1 from public.turns t where t.id = audit.turn_id and t.team_id = public.my_team())
  );
drop policy if exists "reads: own" on public.reads;
create policy "reads: own" on public.reads for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.turns t where t.id = reads.turn_id and t.team_id = public.my_team())
  );

-- The team-wide receipts policy looks up reads by unit.
create index if not exists reads_turn_id_idx on public.reads(turn_id);
