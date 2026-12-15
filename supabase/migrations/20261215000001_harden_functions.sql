-- Security advisor fixes (15 Dec 2026).
-- Trigger-only functions must not be callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.audit_match_change() from public, anon, authenticated;
-- is_admin() is needed by RLS policies for signed-in users only.
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
-- Pin the search path.
alter function public.protect_admin_flag() set search_path = public;
