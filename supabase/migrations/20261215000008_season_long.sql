-- Season-long format (owner-confirmed 15 Dec 2026), replacing the per-match teams.
--  * One team per player for the whole season. Only players in that day's match score.
--  * Substitutions: unlimited before Match 1; 120 in the league stage; then a reset to 10
--    for the playoffs (unused league subs are lost). Only the net change at each match
--    deadline counts. Late joiners get the full allowance.
--  * Boosters (for now Foreign 2X, Indian 2X, 12TH MAN): once each, one per match,
--    league and playoffs. Abandoned matches refund nothing.
--  * Max 6 from one real team; min 1 WK, 3 BAT, 1 AR, 3 BOWL; 4 overseas; 100 credits.
--
-- How it works: each save writes the team for the current "window" (the time up to the
-- next match's scheduled start). The team a player has for a match is the last version
-- saved before that match's start. A booster only applies to the match it was saved for.

drop function if exists public.save_fantasy_team(uuid, text[], text, text, text, text);
drop function if exists public.my_powers(text);
drop function if exists public.twelfth_man_reveals(uuid);
drop function if exists public.league_standings(uuid);
drop table if exists public.fantasy_team_twelfth_man;
drop table if exists public.fantasy_team_players;
drop table if exists public.fantasy_teams;

update public.tournament_rule_versions set is_active = false where tournament_id = 'ipl-2027' and is_active;
insert into public.tournament_rule_versions (tournament_id, version, rules, is_active, approved_note) values
  ('ipl-2027', 3, '{
    "format": "season_long",
    "squadSize": 11, "creditBudget": 100, "maxOverseas": 4, "minIndian": 7, "maxFromOneTeam": 6,
    "minByRole": {"WK": 1, "BAT": 3, "AR": 1, "BOWL": 3}, "lock": "scheduled_start",
    "subs": {"league": 120, "playoff": 10, "preSeasonUnlimited": true, "carryOverToPlayoffs": false, "lateJoinersFullAllowance": true},
    "multipliers": {"captain": 2, "viceCaptain": 1.5, "foreign_2x": 2, "indian_2x": 2, "twelfth_man": 2, "stacking": "multiply"},
    "boosters": {"usesPerSeason": {"foreign_2x": 1, "indian_2x": 1, "twelfth_man": 1}, "maxPerMatch": 1,
                 "allowedStages": ["league", "qualifier_1", "eliminator", "qualifier_2", "final"], "refundIfAbandoned": false},
    "winningTeamBonus": {"points": 6, "multiplied": false}
  }'::jsonb, true, 'Owner-confirmed 15 Dec 2026: season-long team, 120 + 10 subs');

create table public.team_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  tournament_id text not null references public.tournaments (id),
  window_key text not null,                        -- next match id, or 'pre' before any fixture exists
  applies_to_match uuid references public.matches (id) on delete set null,
  phase text not null check (phase in ('pre', 'league', 'playoff')),
  player_ids text[] not null,
  captain_id text not null references public.players (id),
  vice_captain_id text not null references public.players (id),
  booster text check (booster in ('foreign_2x', 'indian_2x', 'twelfth_man')),
  subs_used int not null default 0,
  rule_version int not null,
  saved_at timestamptz not null default now(),
  unique (user_id, tournament_id, window_key),
  check (captain_id <> vice_captain_id)
);
create index team_versions_lookup on public.team_versions (user_id, tournament_id, saved_at desc);
alter table public.team_versions enable row level security;
create policy "own team versions" on public.team_versions for select to authenticated using (user_id = auth.uid());

create table public.team_version_twelfth_man (
  version_id uuid primary key references public.team_versions (id) on delete cascade,
  player_id text not null references public.players (id)
);
alter table public.team_version_twelfth_man enable row level security;
create policy "own 12th man" on public.team_version_twelfth_man for select to authenticated
  using (exists (select 1 from public.team_versions v where v.id = version_id and v.user_id = auth.uid()));

-- Points per player per match, written only by the scoring engine (service role).
create table public.match_points (
  user_id uuid not null references public.profiles (id) on delete cascade,
  match_id uuid not null references public.matches (id) on delete cascade,
  points numeric(8,1) not null default 0,
  breakdown jsonb,
  is_final boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, match_id)
);
alter table public.match_points enable row level security;
create policy "own points" on public.match_points for select to authenticated using (user_id = auth.uid());

-- ------------------------------------------------------------------ saving
create or replace function public.save_season_team(
  p_tournament_id text,
  p_player_ids text[],
  p_captain_id text,
  p_vice_captain_id text,
  p_booster text default null,
  p_twelfth_man_id text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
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
  v_next public.matches%rowtype;
  v_last_lock timestamptz;
  v_window text;
  v_phase text;
  v_prev text[];
  v_subs int := 0;
  v_used int;
  v_limit int;
  v_id uuid;
begin
  if v_uid is null then raise exception 'Please sign in first.' using errcode = '28000'; end if;

  select rules, version into v_rules, v_version
  from public.tournament_rule_versions where tournament_id = p_tournament_id and is_active;
  if v_rules is null then raise exception 'No active rules for this tournament.'; end if;

  -- Squad rules ---------------------------------------------------------------
  v_size := (v_rules ->> 'squadSize')::int;
  if coalesce(array_length(p_player_ids, 1), 0) <> v_size
     or (select count(distinct x) from unnest(p_player_ids) x) <> v_size then
    raise exception 'You must select exactly % different players.', v_size;
  end if;
  select count(*), coalesce(sum(tp.credits), 0), count(*) filter (where p.is_overseas)
    into v_found, v_credits, v_overseas
  from public.tournament_players tp join public.players p on p.id = tp.player_id
  where tp.tournament_id = p_tournament_id and tp.player_id = any (p_player_ids)
    and tp.is_available and tp.acquisition not in ('released', 'unsold');
  if v_found <> v_size then raise exception 'Some selected players are not available.'; end if;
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
    select count(*) into v_role_count from public.players where id = any (p_player_ids) and primary_role = v_role;
    if v_role_count < (v_rules -> 'minByRole' ->> v_role)::int then
      raise exception 'You need at least % players in role %.', v_rules -> 'minByRole' ->> v_role, v_role;
    end if;
  end loop;
  select f.code, count(*) into v_franchise, v_fr_count
  from public.tournament_players tp join public.franchises f on f.id = tp.franchise_id
  where tp.tournament_id = p_tournament_id and tp.player_id = any (p_player_ids)
  group by f.code order by count(*) desc limit 1;
  if v_fr_count > (v_rules ->> 'maxFromOneTeam')::int then
    raise exception 'You can pick at most % players from %.', v_rules ->> 'maxFromOneTeam', v_franchise;
  end if;
  if p_captain_id is null or p_vice_captain_id is null then raise exception 'Choose a captain and a vice-captain.'; end if;
  if not (p_captain_id = any (p_player_ids)) or not (p_vice_captain_id = any (p_player_ids)) then
    raise exception 'Captain and vice-captain must be in your XI.';
  end if;
  if p_captain_id = p_vice_captain_id then raise exception 'Captain and vice-captain must be different players.'; end if;

  -- Which window is this save for? ---------------------------------------------
  select * into v_next from public.matches
  where tournament_id = p_tournament_id and status = 'upcoming' and scheduled_start > now()
  order by scheduled_start limit 1;
  select max(scheduled_start) into v_last_lock from public.matches
  where tournament_id = p_tournament_id and scheduled_start <= now();
  if v_next.id is null and v_last_lock is not null then
    raise exception 'There are no more matches to pick a team for.';
  end if;
  v_window := coalesce(v_next.id::text, 'pre');
  v_phase := case when v_next.id is null then 'pre' when v_next.stage = 'league' then 'league' else 'playoff' end;

  -- Substitutions: net change against the team that was locked at the last deadline.
  if v_last_lock is not null then
    select player_ids into v_prev from public.team_versions
    where user_id = v_uid and tournament_id = p_tournament_id and saved_at < v_last_lock
    order by saved_at desc limit 1;
  end if;
  if v_prev is not null then
    select count(*) into v_subs from unnest(p_player_ids) x where not (x = any (v_prev));
  end if;
  if v_phase in ('league', 'playoff') and v_subs > 0 then
    v_limit := (v_rules -> 'subs' ->> v_phase)::int;
    select coalesce(sum(subs_used), 0) into v_used from public.team_versions
    where user_id = v_uid and tournament_id = p_tournament_id and phase = v_phase and window_key <> v_window;
    if v_used + v_subs > v_limit then
      raise exception 'Not enough substitutions: this change needs %, you have % left.', v_subs, greatest(v_limit - v_used, 0);
    end if;
  end if;

  -- Booster ---------------------------------------------------------------------
  if p_booster is not null then
    if v_next.id is null then raise exception 'Boosters can be used once the fixtures are out.'; end if;
    if not (v_rules -> 'boosters' -> 'usesPerSeason' ? p_booster) then raise exception 'Unknown booster.'; end if;
    if not (v_rules -> 'boosters' -> 'allowedStages' ? v_next.stage) then
      raise exception 'This booster cannot be used in this stage.';
    end if;
    select count(*) into v_used from public.team_versions
    where user_id = v_uid and tournament_id = p_tournament_id and booster = p_booster and window_key <> v_window;
    if v_used >= (v_rules -> 'boosters' -> 'usesPerSeason' ->> p_booster)::int then
      raise exception 'You have already used this booster this season.';
    end if;
  end if;
  if p_booster = 'twelfth_man' then
    if p_twelfth_man_id is null then raise exception 'Choose your 12TH MAN.'; end if;
    if p_twelfth_man_id = any (p_player_ids) then raise exception 'Your 12TH MAN must be someone outside your XI.'; end if;
    if not exists (select 1 from public.tournament_players tp
      where tp.tournament_id = p_tournament_id and tp.player_id = p_twelfth_man_id and tp.is_available
        and tp.acquisition not in ('released', 'unsold') and tp.franchise_id in (v_next.team1_id, v_next.team2_id)) then
      raise exception 'Your 12TH MAN must be playing in the next match.';
    end if;
  elsif p_twelfth_man_id is not null then
    raise exception 'Turn on the 12TH MAN booster to pick a 12TH MAN.';
  end if;

  insert into public.team_versions (user_id, tournament_id, window_key, applies_to_match, phase, player_ids,
    captain_id, vice_captain_id, booster, subs_used, rule_version, saved_at)
  values (v_uid, p_tournament_id, v_window, v_next.id, v_phase, p_player_ids,
    p_captain_id, p_vice_captain_id, p_booster, v_subs, v_version, now())
  on conflict (user_id, tournament_id, window_key) do update set
    player_ids = excluded.player_ids, captain_id = excluded.captain_id, vice_captain_id = excluded.vice_captain_id,
    booster = excluded.booster, subs_used = excluded.subs_used, rule_version = excluded.rule_version,
    applies_to_match = excluded.applies_to_match, phase = excluded.phase, saved_at = now()
  returning id into v_id;

  delete from public.team_version_twelfth_man where version_id = v_id;
  if p_booster = 'twelfth_man' then
    insert into public.team_version_twelfth_man values (v_id, p_twelfth_man_id);
  end if;

  -- Admins can read the audit log, so the 12TH MAN never goes in it.
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (v_uid, 'save_team', 'team_version', v_id::text,
          jsonb_build_object('tournament', p_tournament_id, 'window', v_window, 'players', p_player_ids,
                             'captain', p_captain_id, 'vice_captain', p_vice_captain_id, 'subs', v_subs,
                             'booster', case when p_booster = 'twelfth_man' then null else p_booster end,
                             'rule_version', v_version));
  return v_id;
end $$;

-- ------------------------------------------------------------------ status
-- Everything the team page needs: next match, the locked baseline (to count subs live),
-- subs left per phase and boosters left.
create or replace function public.my_season(p_tournament_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_rules jsonb;
  v_next public.matches%rowtype;
  v_last_lock timestamptz;
  v_window text;
  v_baseline text[];
  v_current public.team_versions%rowtype;
begin
  if v_uid is null then return null; end if;
  select rules into v_rules from public.tournament_rule_versions where tournament_id = p_tournament_id and is_active;
  select * into v_next from public.matches
  where tournament_id = p_tournament_id and status = 'upcoming' and scheduled_start > now()
  order by scheduled_start limit 1;
  select max(scheduled_start) into v_last_lock from public.matches
  where tournament_id = p_tournament_id and scheduled_start <= now();
  v_window := coalesce(v_next.id::text, 'pre');
  if v_last_lock is not null then
    select player_ids into v_baseline from public.team_versions
    where user_id = v_uid and tournament_id = p_tournament_id and saved_at < v_last_lock
    order by saved_at desc limit 1;
  end if;
  select * into v_current from public.team_versions
  where user_id = v_uid and tournament_id = p_tournament_id order by saved_at desc limit 1;

  return jsonb_build_object(
    'next_match', case when v_next.id is null then null else jsonb_build_object(
      'id', v_next.id, 'scheduled_start', v_next.scheduled_start, 'stage', v_next.stage,
      'team1_id', v_next.team1_id, 'team2_id', v_next.team2_id, 'match_number', v_next.match_number) end,
    'season_over', v_next.id is null and v_last_lock is not null,
    'phase', case when v_next.id is null then 'pre' when v_next.stage = 'league' then 'league' else 'playoff' end,
    'baseline', to_jsonb(v_baseline),
    'subs', jsonb_build_object(
      'league', jsonb_build_object('limit', (v_rules -> 'subs' ->> 'league')::int,
        'used', (select coalesce(sum(subs_used), 0) from public.team_versions
                 where user_id = v_uid and tournament_id = p_tournament_id and phase = 'league' and window_key <> v_window)),
      'playoff', jsonb_build_object('limit', (v_rules -> 'subs' ->> 'playoff')::int,
        'used', (select coalesce(sum(subs_used), 0) from public.team_versions
                 where user_id = v_uid and tournament_id = p_tournament_id and phase = 'playoff' and window_key <> v_window))),
    'boosters', (select coalesce(jsonb_agg(jsonb_build_object('key', k.key, 'allowed', k.value::int,
        'used', (select count(*) from public.team_versions
                 where user_id = v_uid and tournament_id = p_tournament_id and booster = k.key and window_key <> v_window))), '[]'::jsonb)
      from jsonb_each_text(v_rules -> 'boosters' -> 'usesPerSeason') k),
    'current', case when v_current.id is null then null else jsonb_build_object(
      'player_ids', v_current.player_ids, 'captain_id', v_current.captain_id, 'vice_captain_id', v_current.vice_captain_id,
      'booster', case when v_current.window_key = v_window then v_current.booster end,
      'twelfth_man_id', case when v_current.window_key = v_window and v_current.booster = 'twelfth_man'
        then (select player_id from public.team_version_twelfth_man where version_id = v_current.id) end,
      'saved_at', v_current.saved_at) end
  );
end $$;

-- ------------------------------------------------------------------ reveals and standings
create or replace function public.twelfth_man_reveals(p_match_id uuid)
returns table (user_id uuid, display_name text, player_id text, player_name text, franchise_code text)
language sql stable security definer set search_path = public as $$
  select v.user_id, pr.display_name, tw.player_id, pl.display_name, f.code
  from public.team_versions v
  join public.matches m on m.id = v.applies_to_match
  join public.team_version_twelfth_man tw on tw.version_id = v.id
  join public.profiles pr on pr.id = v.user_id
  join public.players pl on pl.id = tw.player_id
  join public.tournament_players tp on tp.player_id = tw.player_id and tp.tournament_id = m.tournament_id
  join public.franchises f on f.id = tp.franchise_id
  where v.applies_to_match = p_match_id and v.booster = 'twelfth_man' and v.saved_at < m.scheduled_start
    and m.status = 'completed' and auth.uid() is not null
    and (v.user_id = auth.uid() or exists (
      select 1 from public.league_members a join public.league_members b on a.league_id = b.league_id
      where a.user_id = auth.uid() and b.user_id = v.user_id))
  order by pr.display_name
$$;

create or replace function public.league_standings(p_league_id uuid)
returns table (user_id uuid, display_name text, avatar_url text, total_points numeric,
               matches_played bigint, rank bigint)
language sql stable security definer set search_path = public as $$
  with pts as (
    select m.user_id, p.display_name, p.avatar_url,
           coalesce(sum(mp.points), 0) as total_points,
           count(mp.match_id) as matches_played
    from public.league_members m
    join public.leagues l on l.id = m.league_id
    join public.profiles p on p.id = m.user_id
    left join public.matches mt on mt.tournament_id = l.tournament_id
    left join public.match_points mp on mp.match_id = mt.id and mp.user_id = m.user_id
    where m.league_id = p_league_id and public.is_league_member(p_league_id)
    group by m.user_id, p.display_name, p.avatar_url
  )
  select user_id, display_name, avatar_url, total_points, matches_played,
         rank() over (order by total_points desc) as rank
  from pts order by rank, display_name
$$;

revoke all on function public.save_season_team(text, text[], text, text, text, text) from public, anon;
revoke all on function public.my_season(text) from public, anon;
revoke execute on function public.twelfth_man_reveals(uuid) from public, anon;
revoke execute on function public.league_standings(uuid) from public, anon;
grant execute on function public.save_season_team(text, text[], text, text, text, text) to authenticated;
grant execute on function public.my_season(text) to authenticated;
grant execute on function public.twelfth_man_reveals(uuid) to authenticated;
grant execute on function public.league_standings(uuid) to authenticated;
