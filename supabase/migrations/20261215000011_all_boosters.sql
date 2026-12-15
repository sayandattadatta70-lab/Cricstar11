-- All boosters (owner, 15 Dec 2026): each once per season, one per match, league and playoffs,
-- no refund if abandoned.
--   double_power   every player in the XI 2x        triple_captain  captain 3x instead of 2x
--   wk_2x / batter_2x / bowler_2x  that role 2x      foreign_2x / indian_2x  overseas / Indian 2x
--   wild_card      unlimited free changes for one deadline; the new team stays
--   free_hit       unlimited free changes for one match; the previous team returns afterwards
--   twelfth_man    one extra secret player outside the XI, 2x
alter table public.team_versions drop constraint if exists team_versions_booster_check;
alter table public.team_versions add constraint team_versions_booster_check check (booster in (
  'double_power', 'triple_captain', 'wk_2x', 'batter_2x', 'bowler_2x', 'foreign_2x', 'indian_2x',
  'wild_card', 'free_hit', 'twelfth_man'));

update public.tournament_rule_versions set is_active = false where tournament_id = 'ipl-2027' and is_active;
insert into public.tournament_rule_versions (tournament_id, version, rules, is_active, approved_note)
select 'ipl-2027', 5,
  jsonb_set(jsonb_set(rules,
    '{boosters,usesPerSeason}', '{"double_power": 1, "triple_captain": 1, "wk_2x": 1, "batter_2x": 1, "bowler_2x": 1, "foreign_2x": 1, "indian_2x": 1, "wild_card": 1, "free_hit": 1, "twelfth_man": 1}'),
    '{multipliers}', (rules -> 'multipliers') || '{"double_power": 2, "triple_captain_captain": 3, "wk_2x": 2, "batter_2x": 2, "bowler_2x": 2}'),
  true, 'Owner 15 Dec 2026: all ten boosters, once each'
from public.tournament_rule_versions where tournament_id = 'ipl-2027' and version = 4;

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
    -- A Free Hit team only lived for its own match; the team before it is the baseline.
    select player_ids into v_prev from public.team_versions
    where user_id = v_uid and tournament_id = p_tournament_id and saved_at < v_last_lock
      and booster is distinct from 'free_hit'
    order by saved_at desc limit 1;
  end if;
  if v_prev is not null then
    select count(*) into v_subs from unnest(p_player_ids) x where not (x = any (v_prev));
  end if;
  -- Wild Card and Free Hit: unlimited changes for this deadline, none charged.
  if p_booster in ('wild_card', 'free_hit') then
    v_subs := 0;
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
    if p_booster in ('wild_card', 'free_hit') and v_last_lock is null then
      raise exception 'Changes are already unlimited before Match 1, so save this booster for later.';
    end if;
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
      and booster is distinct from 'free_hit'
    order by saved_at desc limit 1;
  end if;
  select * into v_current from public.team_versions
  where user_id = v_uid and tournament_id = p_tournament_id
    and (booster is distinct from 'free_hit' or window_key = v_window)
  order by saved_at desc limit 1;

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
      and (v.booster is distinct from 'free_hit' or v.applies_to_match = m.id)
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
