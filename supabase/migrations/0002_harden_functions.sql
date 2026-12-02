-- The sign-up trigger is only ever run by the database itself.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- Security-rule helpers: needed by signed-in members only (they return nothing useful otherwise).
revoke execute on function public.my_team() from public, anon;
revoke execute on function public.my_role() from public, anon;
grant execute on function public.my_team() to authenticated;
grant execute on function public.my_role() to authenticated;
alter function public.stamp_now() set search_path = public;
