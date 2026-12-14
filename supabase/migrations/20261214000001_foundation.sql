-- CRICSTAR 11 — Phase 1 foundation
-- Accounts, tournaments, franchises, players, fixtures, fantasy teams,
-- versioned squad rules, server-side validation and Row Level Security.

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text not null default 'Player',
  avatar_url text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1), 'Player'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- Users may change their own name/photo, never their admin flag.
create or replace function public.protect_admin_flag() returns trigger
language plpgsql as $$
begin
  if new.is_admin is distinct from old.is_admin and current_user in ('authenticated', 'anon') then
    raise exception 'Not allowed to change admin status';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_protect_admin before update on public.profiles
  for each row execute function public.protect_admin_flag();

-- ------------------------------------------------------------- tournaments
create table public.tournaments (
  id text primary key,                         -- e.g. 'ipl-2027'
  name text not null,
  short_name text not null,
  format text not null check (format in ('T20', 'ODI')),
  season text not null,
  status text not null default 'coming_soon'
    check (status in ('coming_soon', 'upcoming', 'active', 'completed')),
  starts_on date,
  ends_on date,
  sort_order int not null default 0
);

-- Versioned rules. Exactly one active version per tournament.
create table public.tournament_rule_versions (
  tournament_id text not null references public.tournaments (id),
  version int not null,
  rules jsonb not null,
  is_active boolean not null default false,
  approved_note text,
  created_at timestamptz not null default now(),
  primary key (tournament_id, version)
);
create unique index one_active_rule_version
  on public.tournament_rule_versions (tournament_id) where is_active;

-- -------------------------------------------------------------- franchises
create table public.franchises (
  id text primary key,                         -- e.g. 'ipl-2027-csk'
  tournament_id text not null references public.tournaments (id),
  code text not null,
  name text not null,
  primary_color text,
  unique (tournament_id, code)
);

-- ----------------------------------------------------------------- players
-- One permanent identity per real cricketer, across tournaments and trades.
create table public.players (
  id text primary key,                         -- e.g. 'PLR-0001', never reused
  full_name text not null,
  display_name text not null,
  country text,
  is_overseas boolean not null,                -- for IPL purposes
  primary_role text not null check (primary_role in ('WK', 'BAT', 'AR', 'BOWL')),
  role_verified boolean not null default false,
  batting_style text,
  bowling_style text,
  image_path text,
  image_verified boolean not null default false,
  data_source text,
  last_verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- A player's place in one tournament's pool.
create table public.tournament_players (
  tournament_id text not null references public.tournaments (id),
  player_id text not null references public.players (id),
  franchise_id text references public.franchises (id),
  credits numeric(3, 1) not null check (credits between 4 and 15 and credits * 2 = trunc(credits * 2)),
  credit_basis text,
  acquisition text not null
    check (acquisition in ('retained', 'traded', 'auction', 'replacement', 'released', 'unsold')),
  is_available boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);
create index on public.tournament_players (franchise_id);

create table public.player_franchise_history (
  id bigint generated always as identity primary key,
  player_id text not null references public.players (id),
  tournament_id text not null references public.tournaments (id),
  from_franchise_id text references public.franchises (id),
  to_franchise_id text references public.franchises (id),
  change_type text not null
    check (change_type in ('retained', 'traded', 'auction', 'replacement', 'released', 'correction')),
  note text,
  changed_by uuid references public.profiles (id),
  changed_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- matches
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id text not null references public.tournaments (id),
  match_number int,
  team1_id text not null references public.franchises (id),
  team2_id text not null references public.franchises (id),
  venue text,
  scheduled_start timestamptz not null,
  status text not null default 'upcoming'
    check (status in ('upcoming', 'live', 'completed', 'abandoned')),
  created_at timestamptz not null default now(),
  check (team1_id <> team2_id),
  unique (tournament_id, match_number)
);
create index on public.matches (tournament_id, scheduled_start);

-- ----------------------------------------------------------- fantasy teams
create table public.fantasy_teams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  match_id uuid not null references public.matches (id) on delete cascade,
  captain_id text not null references public.players (id),
  vice_captain_id text not null references public.players (id),
  rule_version int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, match_id),
  check (captain_id <> vice_captain_id)
);

create table public.fantasy_team_players (
  team_id uuid not null references public.fantasy_teams (id) on delete cascade,
  player_id text not null references public.players (id),
  primary key (team_id, player_id)
);

-- --------------------------------------------------------------- audit log
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

-- ------------------------------------------- server-side team validation
create or replace function public.save_fantasy_team(
  p_match_id uuid,
  p_player_ids text[],
  p_captain_id text,
  p_vice_captain_id text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_match public.matches%rowtype;
  v_rules jsonb;
  v_version int;
  v_size int;
  v_found int;
  v_credits numeric;
  v_overseas int;
  v_role text;
  v_role_count int;
  v_franchise text;
  v_fr_count int;
  v_team_id uuid;
begin
  if v_uid is null then
    raise exception 'Please sign in first.' using errcode = '28000';
  end if;

  select * into v_match from public.matches where id = p_match_id;
  if not found then
    raise exception 'Match not found.';
  end if;
  -- Lock: no changes from the scheduled start onwards.
  if v_match.status <> 'upcoming' or now() >= v_match.scheduled_start then
    raise exception 'This match is locked. Teams cannot be changed after the scheduled start.';
  end if;

  select rules, version into v_rules, v_version
  from public.tournament_rule_versions
  where tournament_id = v_match.tournament_id and is_active;
  if v_rules is null then
    raise exception 'No active rules for this tournament.';
  end if;

  v_size := (v_rules ->> 'squadSize')::int;
  if coalesce(array_length(p_player_ids, 1), 0) <> v_size
     or (select count(distinct x) from unnest(p_player_ids) x) <> v_size then
    raise exception 'You must select exactly % different players.', v_size;
  end if;

  -- Every player must be available and belong to one of the two teams playing.
  select count(*), coalesce(sum(tp.credits), 0), count(*) filter (where p.is_overseas)
    into v_found, v_credits, v_overseas
  from public.tournament_players tp
  join public.players p on p.id = tp.player_id
  where tp.tournament_id = v_match.tournament_id
    and tp.player_id = any (p_player_ids)
    and tp.is_available
    and tp.acquisition not in ('released', 'unsold')
    and tp.franchise_id in (v_match.team1_id, v_match.team2_id);
  if v_found <> v_size then
    raise exception 'Some selected players are not available for this match.';
  end if;

  if v_credits > (v_rules ->> 'creditBudget')::numeric then
    raise exception 'You have exceeded the credit budget (% of %).', v_credits, v_rules ->> 'creditBudget';
  end if;
  if v_overseas > (v_rules ->> 'maxOverseas')::int then
    raise exception 'You have exceeded the overseas player limit (max %).', v_rules ->> 'maxOverseas';
  end if;
  if v_size - v_overseas < (v_rules ->> 'minIndian')::int then
    raise exception 'You need at least % Indian players.', v_rules ->> 'minIndian';
  end if;

  for v_role in select jsonb_object_keys(v_rules -> 'minByRole') loop
    select count(*) into v_role_count from public.players
    where id = any (p_player_ids) and primary_role = v_role;
    if v_role_count < (v_rules -> 'minByRole' ->> v_role)::int then
      raise exception 'You need at least % players in role %.', v_rules -> 'minByRole' ->> v_role, v_role;
    end if;
  end loop;

  select f.code, count(*) into v_franchise, v_fr_count
  from public.tournament_players tp join public.franchises f on f.id = tp.franchise_id
  where tp.tournament_id = v_match.tournament_id and tp.player_id = any (p_player_ids)
  group by f.code order by count(*) desc limit 1;
  if v_fr_count > (v_rules ->> 'maxFromOneTeam')::int then
    raise exception 'You can pick at most % players from %.', v_rules ->> 'maxFromOneTeam', v_franchise;
  end if;

  if p_captain_id is null or p_vice_captain_id is null then
    raise exception 'Choose a captain and a vice-captain.';
  end if;
  if not (p_captain_id = any (p_player_ids)) or not (p_vice_captain_id = any (p_player_ids)) then
    raise exception 'Captain and vice-captain must be in your XI.';
  end if;
  if p_captain_id = p_vice_captain_id then
    raise exception 'Captain and vice-captain must be different players.';
  end if;

  insert into public.fantasy_teams (user_id, match_id, captain_id, vice_captain_id, rule_version)
  values (v_uid, p_match_id, p_captain_id, p_vice_captain_id, v_version)
  on conflict (user_id, match_id) do update
    set captain_id = excluded.captain_id,
        vice_captain_id = excluded.vice_captain_id,
        rule_version = excluded.rule_version,
        updated_at = now()
  returning id into v_team_id;

  delete from public.fantasy_team_players where team_id = v_team_id;
  insert into public.fantasy_team_players (team_id, player_id)
  select v_team_id, x from unnest(p_player_ids) x;

  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (v_uid, 'save_team', 'fantasy_team', v_team_id::text,
          jsonb_build_object('match_id', p_match_id, 'players', p_player_ids,
                             'captain', p_captain_id, 'vice_captain', p_vice_captain_id,
                             'rule_version', v_version));
  return v_team_id;
end $$;

revoke all on function public.save_fantasy_team(uuid, text[], text, text) from public, anon;
grant execute on function public.save_fantasy_team(uuid, text[], text, text) to authenticated;

-- Audit every match change made by an admin.
create or replace function public.audit_match_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (auth.uid(), lower(tg_op), 'match', coalesce(new.id, old.id)::text,
          jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)));
  return coalesce(new, old);
end $$;
create trigger matches_audit after insert or update or delete on public.matches
  for each row execute function public.audit_match_change();

-- ------------------------------------------------------ Row Level Security
alter table public.profiles enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_rule_versions enable row level security;
alter table public.franchises enable row level security;
alter table public.players enable row level security;
alter table public.tournament_players enable row level security;
alter table public.player_franchise_history enable row level security;
alter table public.matches enable row level security;
alter table public.fantasy_teams enable row level security;
alter table public.fantasy_team_players enable row level security;
alter table public.audit_logs enable row level security;

create policy "own profile: read" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "own profile: edit" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Public reference data: readable by signed-in users, writable by admins only.
create policy "read" on public.tournaments for select to authenticated using (true);
create policy "read" on public.tournament_rule_versions for select to authenticated using (true);
create policy "read" on public.franchises for select to authenticated using (true);
create policy "read" on public.players for select to authenticated using (true);
create policy "read" on public.tournament_players for select to authenticated using (true);
create policy "read" on public.player_franchise_history for select to authenticated using (true);
create policy "read" on public.matches for select to authenticated using (true);

create policy "admin write" on public.tournaments for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.tournament_rule_versions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.franchises for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.players for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.tournament_players for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.player_franchise_history for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.matches for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Fantasy teams: you see only your own. All writes go through save_fantasy_team().
create policy "own teams" on public.fantasy_teams for select to authenticated using (user_id = auth.uid());
create policy "own team players" on public.fantasy_team_players for select to authenticated
  using (exists (select 1 from public.fantasy_teams t where t.id = team_id and t.user_id = auth.uid()));

create policy "admin read" on public.audit_logs for select to authenticated using (public.is_admin());
