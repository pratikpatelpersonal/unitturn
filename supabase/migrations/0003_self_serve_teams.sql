-- Self-serve: a sign-up can either join a team with its code (waits for approval)
-- or start a brand-new team (becomes its approved Property Manager immediately).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t uuid;
  r text := coalesce(new.raw_user_meta_data->>'role', 'maintenance');
  new_team text := nullif(trim(coalesce(new.raw_user_meta_data->>'new_team', '')), '');
  ok boolean := false;
begin
  if r not in ('maintenance','leasing','manager','assistant') then r := 'maintenance'; end if;
  if new_team is not null then
    insert into teams (name) values (left(new_team, 80)) returning id into t;
    r := 'manager';
    ok := true;
  else
    select id into t from teams where join_code = upper(trim(coalesce(new.raw_user_meta_data->>'team_code', '')));
  end if;
  insert into profiles (id, team_id, name, email, role, title, approved)
  values (
    new.id, t,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)),
    lower(new.email), r,
    case when ok then 'Property Manager' else coalesce(new.raw_user_meta_data->>'title', '') end,
    ok
  );
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Managers can rename their own team.
create policy "team: manager renames" on public.teams for update
  using (id = public.my_team() and public.my_role() = 'manager')
  with check (id = public.my_team());
