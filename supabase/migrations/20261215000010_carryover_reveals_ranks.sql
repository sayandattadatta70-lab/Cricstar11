-- 15 Dec 2026, owner requests:
--  * Unused league-stage substitutions carry forward into the playoffs (10 + whatever is left of 120).
--  * Confirmed points so far: +4 in the announced Playing XI, +4 for each of your players in the
--    winning team (never multiplied), +20 for the Player of the Match. Rest of the table to be approved.
--  * After a match locks, league-mates can see each other's teams and boosters (the 12TH MAN stays
--    hidden until the match is completed).
--  * Leaderboard snapshots after the 1st innings and at the end of each match, for rank up/down arrows.

update public.tournament_rule_versions set is_active = false where tournament_id = 'ipl-2027' and is_active;
insert into public.tournament_rule_versions (tournament_id, version, rules, is_active, approved_note)
select 'ipl-2027', 4,
  jsonb_set(jsonb_set(jsonb_set(rules, '{subs,carryOverToPlayoffs}', 'true'),
    '{winningTeamBonus}', '{"pointsPerPlayer": 4, "multiplied": false}'),
    '{points}', '{"playingXI": 4, "playerOfTheMatch": 20, "winningTeamPerPlayer": 4, "status": "partial: runs, wickets, catches etc. to be approved"}'),
  true, 'Owner 15 Dec 2026: carry-over subs; Playing XI +4, winning team +4 each, Player of the Match +20'
from public.tournament_rule_versions where tournament_id = 'ipl-2027' and version = 3;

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
    -- Unused league-stage substitutions carry forward into the playoffs.
    if v_phase = 'playoff' and coalesce((v_rules -> 'subs' ->> 'carryOverToPlayoffs')::boolean, false) then
      v_limit := v_limit + greatest((v_rules -> 'subs' ->> 'league')::int - (select coalesce(sum(subs_used), 0)
        from public.team_versions where user_id = v_uid and tournament_id = p_tournament_id and phase = 'league'), 0);
    end if;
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
      'playoff', jsonb_build_object('limit', (v_rules -> 'subs' ->> 'playoff')::int
          + case when coalesce((v_rules -> 'subs' ->> 'carryOverToPlayoffs')::boolean, false)
            then greatest((v_rules -> 'subs' ->> 'league')::int - (select coalesce(sum(subs_used), 0) from public.team_versions
              where user_id = v_uid and tournament_id = p_tournament_id and phase = 'league'), 0) else 0 end,
        'base', (v_rules -> 'subs' ->> 'playoff')::int,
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


-- ------------------------------------------------------------------ teams after lock
-- Every team in the caller's leagues for one match, once the match has locked.
-- Before the lock only the caller's own team is returned. A 12TH MAN (and the fact that
-- the booster was used) stays hidden from others until the match is completed.
create or replace function public.match_teams(p_match_id uuid)
returns table (user_id uuid, display_name text, is_me boolean, player_ids text[], captain_id text,
               vice_captain_id text, booster text, twelfth_man_id text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  m public.matches%rowtype;
begin
  if v_uid is null then return; end if;
  select * into m from public.matches where id = p_match_id;
  if not found then return; end if;
  return query
  with people as (
    select v_uid as uid
    union
    select b.user_id from public.league_members a join public.league_members b on a.league_id = b.league_id
    where a.user_id = v_uid and now() >= m.scheduled_start
  ),
  eff as (
    select distinct on (v.user_id) v.*
    from public.team_versions v join people on people.uid = v.user_id
    where v.tournament_id = m.tournament_id and v.saved_at < m.scheduled_start
    order by v.user_id, v.saved_at desc
  )
  select e.user_id, pr.display_name, e.user_id = v_uid, e.player_ids, e.captain_id, e.vice_captain_id,
    case when e.applies_to_match <> m.id or e.applies_to_match is null then null
         when e.booster = 'twelfth_man' and e.user_id <> v_uid and m.status <> 'completed' then null
         else e.booster end,
    case when e.applies_to_match = m.id and e.booster = 'twelfth_man' and (e.user_id = v_uid or m.status = 'completed')
         then (select tw.player_id from public.team_version_twelfth_man tw where tw.version_id = e.id) end
  from eff e join public.profiles pr on pr.id = e.user_id
  order by (e.user_id = v_uid) desc, pr.display_name;
end $$;

-- ------------------------------------------------------------------ rank movement
create table public.leaderboard_snapshots (
  tournament_id text not null references public.tournaments (id),
  match_id uuid not null references public.matches (id) on delete cascade,
  checkpoint text not null check (checkpoint in ('innings_1', 'final')),
  user_id uuid not null references public.profiles (id) on delete cascade,
  total_points numeric(9,1) not null,
  taken_at timestamptz not null default now(),
  primary key (match_id, checkpoint, user_id)
);
alter table public.leaderboard_snapshots enable row level security;
-- No policies: read only through league_standings.

-- Records everyone's season total at a checkpoint. Admin now; the scoring engine later.
create or replace function public.take_points_snapshot(p_match_id uuid, p_checkpoint text) returns int
language plpgsql security definer set search_path = public as $$
declare
  m public.matches%rowtype;
  n int;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into m from public.matches where id = p_match_id;
  if not found then raise exception 'Match not found.'; end if;
  insert into public.leaderboard_snapshots (tournament_id, match_id, checkpoint, user_id, total_points, taken_at)
  select m.tournament_id, m.id, p_checkpoint, u.user_id,
    coalesce((select sum(mp.points) from public.match_points mp join public.matches x on x.id = mp.match_id
              where mp.user_id = u.user_id and x.tournament_id = m.tournament_id), 0), now()
  from (select distinct user_id from public.team_versions where tournament_id = m.tournament_id) u
  on conflict (match_id, checkpoint, user_id) do update set total_points = excluded.total_points, taken_at = now();
  get diagnostics n = row_count;
  return n;
end $$;

drop function if exists public.league_standings(uuid);
create or replace function public.league_standings(p_league_id uuid)
returns table (user_id uuid, display_name text, avatar_url text, total_points numeric,
               matches_played bigint, rank bigint, movement int)
language sql stable security definer set search_path = public as $$
  with lg as (
    select tournament_id from public.leagues where id = p_league_id and public.is_league_member(p_league_id)
  ),
  mem as (select m.user_id from public.league_members m, lg where m.league_id = p_league_id),
  cps as (
    select s.match_id, s.checkpoint, max(s.taken_at) as t
    from public.leaderboard_snapshots s join lg on s.tournament_id = lg.tournament_id
    group by s.match_id, s.checkpoint order by t desc limit 2
  ),
  cpk as (select match_id, checkpoint, row_number() over (order by t desc) as k from cps),
  snap as (
    select c.k, mem.user_id, rank() over (partition by c.k order by coalesce(s.total_points, 0) desc) as r
    from cpk c cross join mem
    left join public.leaderboard_snapshots s on s.match_id = c.match_id and s.checkpoint = c.checkpoint and s.user_id = mem.user_id
  ),
  pts as (
    select mem.user_id, p.display_name, p.avatar_url,
           coalesce((select sum(mp.points) from public.match_points mp join public.matches x on x.id = mp.match_id
                     join lg on x.tournament_id = lg.tournament_id where mp.user_id = mem.user_id), 0) as total_points,
           (select count(*) from public.match_points mp join public.matches x on x.id = mp.match_id
            join lg on x.tournament_id = lg.tournament_id where mp.user_id = mem.user_id) as matches_played
    from mem join public.profiles p on p.id = mem.user_id
  )
  select p.user_id, p.display_name, p.avatar_url, p.total_points, p.matches_played,
         rank() over (order by p.total_points desc) as rank,
         ((select r from snap where k = 2 and snap.user_id = p.user_id)
          - (select r from snap where k = 1 and snap.user_id = p.user_id))::int as movement
  from pts p order by rank, display_name
$$;

revoke all on function public.match_teams(uuid) from public, anon;
revoke all on function public.take_points_snapshot(uuid, text) from public, anon;
revoke execute on function public.league_standings(uuid) from public, anon;
grant execute on function public.match_teams(uuid) to authenticated;
grant execute on function public.take_points_snapshot(uuid, text) to authenticated;
grant execute on function public.league_standings(uuid) to authenticated;
