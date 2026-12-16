-- Owner's rules (16 Dec 2026): the email (from Google sign-in) can never be changed by a user,
-- and the display name can be changed once per season (the current open or live tournament).
alter table public.profiles add column if not exists name_changed_season text;

-- Not security definer: it must see who is really making the change (current_user).
create or replace function public.profiles_guard_identity() returns trigger
language plpgsql set search_path = public as $$
declare v_season text; v_name text;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;   -- admins via service tools, sign-up trigger
  if new.email is distinct from old.email then
    raise exception 'Your email comes from your Google sign-in and can''t be changed.';
  end if;
  if new.display_name is distinct from old.display_name then
    select id, name into v_season, v_name from public.tournaments
     where status in ('active', 'upcoming') order by (status = 'active') desc, sort_order limit 1;
    v_season := coalesce(v_season, 'off-season');
    if old.name_changed_season = v_season then
      raise exception 'You can change your display name once per season, and you''ve already changed it for %.', coalesce(v_name, 'this season');
    end if;
    if length(trim(new.display_name)) < 2 then raise exception 'Display name must be at least 2 characters.'; end if;
    new.name_changed_season := v_season;
  elsif new.name_changed_season is distinct from old.name_changed_season then
    new.name_changed_season := old.name_changed_season;                      -- can't reset the counter yourself
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_identity on public.profiles;
create trigger profiles_guard_identity before update on public.profiles
  for each row execute function public.profiles_guard_identity();
