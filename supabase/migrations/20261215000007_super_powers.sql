-- Super Powers (Foreign 2X, Indian 2X) and the secret 12TH MAN.
-- Owner-confirmed 15 Dec 2026:
--   * each power once per season, league stage only (not Qualifiers, Eliminator or Final)
--   * 12TH MAN is a power too: once per season, exactly 2x, no extra credits, outside the XI
--   * captain 2x, vice-captain 1.5x; boosts multiply (overseas captain + Foreign 2X = 4x)
-- Defaults chosen by Claude, changeable in the rules: one power per match; an abandoned
-- match gives the power back.

alter table public.matches add column if not exists stage text not null default 'league'
  check (stage in ('league', 'qualifier_1', 'eliminator', 'qualifier_2', 'final'));

alter table public.fantasy_teams add column if not exists power text
  check (power in ('foreign_2x', 'indian_2x', 'twelfth_man'));

update public.tournament_rule_versions set is_active = false where tournament_id = 'ipl-2027' and is_active;
insert into public.tournament_rule_versions (tournament_id, version, rules, is_active, approved_note) values
  ('ipl-2027', 2, '{
    "squadSize": 11, "creditBudget": 100, "maxOverseas": 4, "minIndian": 7, "maxFromOneTeam": 6,
    "minByRole": {"WK": 1, "BAT": 3, "AR": 1, "BOWL": 3}, "lock": "scheduled_start",
    "multipliers": {"captain": 2, "viceCaptain": 1.5, "foreign_2x": 2, "indian_2x": 2, "twelfth_man": 2, "stacking": "multiply"},
    "powers": {"usesPerSeason": {"foreign_2x": 1, "indian_2x": 1, "twelfth_man": 1},
               "maxPerMatch": 1, "allowedStages": ["league"], "refundIfAbandoned": true},
    "winningTeamBonus": {"points": 6, "multiplied": false}
  }'::jsonb, true, 'Owner-confirmed 15 Dec 2026: powers and multipliers');

-- The 12TH MAN lives in its own table so nothing else (leaderboards, admin pages,
-- audit log) can see it. Only the owner can read it until the match is completed.
create table public.fantasy_team_twelfth_man (
  team_id uuid primary key references public.fantasy_teams (id) on delete cascade,
  player_id text not null references public.players (id)
);
alter table public.fantasy_team_twelfth_man enable row level security;
create policy "own 12th man" on public.fantasy_team_twelfth_man for select to authenticated
  using (exists (select 1 from public.fantasy_teams t where t.id = team_id and t.user_id = auth.uid()));
-- No admin policy, no insert/update policy: writes only through save_fantasy_team.

drop function if exists public.save_fantasy_team(uuid, text[], text, text);

create or replace function public.save_fantasy_team(
  p_match_id uuid,
  p_player_ids text[],
  p_captain_id text,
  p_vice_captain_id text,
  p_power text default null,
  p_twelfth_man_id text default null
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
  v_used int;
begin
  if v_uid is null then
    raise exception 'Please sign in first.' using errcode = '28000';
  end if;

  select * into v_match from public.matches where id = p_match_id;
  if not found then
    raise exception 'Match not found.';
  end if;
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

  -- Powers ------------------------------------------------------------------
  if p_power is not null then
    if v_rules -> 'powers' is null or not (v_rules -> 'powers' -> 'usesPerSeason' ? p_power) then
      raise exception 'Unknown power.';
    end if;
    if not (v_rules -> 'powers' -> 'allowedStages' ? v_match.stage) then
      raise exception 'Powers can only be used in league matches, not the playoffs.';
    end if;
    select count(*) into v_used
    from public.fantasy_teams t join public.matches m on m.id = t.match_id
    where t.user_id = v_uid and t.power = p_power and t.match_id <> p_match_id
      and m.tournament_id = v_match.tournament_id
      and not (m.status = 'abandoned' and coalesce((v_rules -> 'powers' ->> 'refundIfAbandoned')::boolean, true));
    if v_used >= (v_rules -> 'powers' -> 'usesPerSeason' ->> p_power)::int then
      raise exception 'You have already used this power this season.';
    end if;
  end if;

  if p_power = 'twelfth_man' then
    if p_twelfth_man_id is null then
      raise exception 'Choose your 12TH MAN.';
    end if;
    if p_twelfth_man_id = any (p_player_ids) then
      raise exception 'Your 12TH MAN must be someone outside your XI.';
    end if;
    if not exists (
      select 1 from public.tournament_players tp
      where tp.tournament_id = v_match.tournament_id and tp.player_id = p_twelfth_man_id
        and tp.is_available and tp.acquisition not in ('released', 'unsold')
        and tp.franchise_id in (v_match.team1_id, v_match.team2_id)) then
      raise exception 'Your 12TH MAN must be available and playing in this match.';
    end if;
  elsif p_twelfth_man_id is not null then
    raise exception 'Turn on the 12TH MAN power to pick a 12TH MAN.';
  end if;

  insert into public.fantasy_teams (user_id, match_id, captain_id, vice_captain_id, rule_version, power)
  values (v_uid, p_match_id, p_captain_id, p_vice_captain_id, v_version, p_power)
  on conflict (user_id, match_id) do update
    set captain_id = excluded.captain_id,
        vice_captain_id = excluded.vice_captain_id,
        rule_version = excluded.rule_version,
        power = excluded.power,
        updated_at = now()
  returning id into v_team_id;

  delete from public.fantasy_team_players where team_id = v_team_id;
  insert into public.fantasy_team_players (team_id, player_id)
  select v_team_id, x from unnest(p_player_ids) x;

  delete from public.fantasy_team_twelfth_man where team_id = v_team_id;
  if p_power = 'twelfth_man' then
    insert into public.fantasy_team_twelfth_man (team_id, player_id) values (v_team_id, p_twelfth_man_id);
  end if;

  -- The audit log is readable by admins, so the 12TH MAN never goes in it.
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (v_uid, 'save_team', 'fantasy_team', v_team_id::text,
          jsonb_build_object('match_id', p_match_id, 'players', p_player_ids,
                             'captain', p_captain_id, 'vice_captain', p_vice_captain_id,
                             'power', case when p_power = 'twelfth_man' then null else p_power end,
                             'rule_version', v_version));
  return v_team_id;
end $$;
revoke all on function public.save_fantasy_team(uuid, text[], text, text, text, text) from public, anon;
grant execute on function public.save_fantasy_team(uuid, text[], text, text, text, text) to authenticated;

-- Which powers the caller has left this season.
create or replace function public.my_powers(p_tournament_id text)
returns table (power text, allowed int, used int)
language sql stable security definer set search_path = public as $$
  with r as (
    select rules from public.tournament_rule_versions where tournament_id = p_tournament_id and is_active
  )
  select k.key, k.value::int,
    (select count(*)::int from public.fantasy_teams t join public.matches m on m.id = t.match_id
     where t.user_id = auth.uid() and t.power = k.key and m.tournament_id = p_tournament_id
       and not (m.status = 'abandoned' and coalesce(((select rules from r) -> 'powers' ->> 'refundIfAbandoned')::boolean, true)))
  from r, jsonb_each_text(r.rules -> 'powers' -> 'usesPerSeason') k
  where auth.uid() is not null
$$;

-- After a match is completed: every 12TH MAN picked by the caller or by anyone in
-- one of the caller's leagues. Nothing is returned before completion.
create or replace function public.twelfth_man_reveals(p_match_id uuid)
returns table (user_id uuid, display_name text, player_id text, player_name text, franchise_code text)
language sql stable security definer set search_path = public as $$
  select t.user_id, pr.display_name, tw.player_id, pl.display_name, f.code
  from public.fantasy_teams t
  join public.matches m on m.id = t.match_id
  join public.fantasy_team_twelfth_man tw on tw.team_id = t.id
  join public.profiles pr on pr.id = t.user_id
  join public.players pl on pl.id = tw.player_id
  join public.tournament_players tp on tp.player_id = tw.player_id and tp.tournament_id = m.tournament_id
  join public.franchises f on f.id = tp.franchise_id
  where t.match_id = p_match_id and m.status = 'completed' and auth.uid() is not null
    and (t.user_id = auth.uid() or exists (
      select 1 from public.league_members a join public.league_members b on a.league_id = b.league_id
      where a.user_id = auth.uid() and b.user_id = t.user_id))
  order by pr.display_name
$$;

revoke execute on function public.my_powers(text) from public, anon;
revoke execute on function public.twelfth_man_reveals(uuid) from public, anon;
grant execute on function public.my_powers(text) to authenticated;
grant execute on function public.twelfth_man_reveals(uuid) to authenticated;
