-- Matchday-by-matchday history of one user's season: the team used, captain/VC, booster,
-- substitutions used and left, and points per player.
-- You can see your own history, and a league-mate's, but only for matches that have started.
-- A 12TH MAN stays hidden from others until that match is completed.
-- match_points.breakdown (written by the scoring engine) is a jsonb object:
--   { "<player_id>": { "base": n, "mult": n, "bonus": n, "total": n }, ... }

create or replace function public.season_log(p_tournament_id text, p_user_id uuid)
returns table (
  match_id uuid, match_number int, stage text, scheduled_start timestamptz, status text,
  team1 text, team2 text,
  player_ids text[], captain_id text, vice_captain_id text, booster text, twelfth_man_id text,
  subs_used int, phase text, phase_used int, phase_limit int,
  points numeric, is_final boolean, breakdown jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_rules jsonb;
  v_league_limit int; v_playoff_base int; v_carry boolean; v_league_total int;
begin
  if v_uid is null then return; end if;
  if p_user_id <> v_uid and not exists (
    select 1 from public.league_members a join public.league_members b on a.league_id = b.league_id
    where a.user_id = v_uid and b.user_id = p_user_id) then
    raise exception 'You can only see the season of people in your leagues.';
  end if;
  select rules into v_rules from public.tournament_rule_versions where tournament_id = p_tournament_id and is_active;
  v_league_limit := (v_rules -> 'subs' ->> 'league')::int;
  v_playoff_base := (v_rules -> 'subs' ->> 'playoff')::int;
  v_carry := coalesce((v_rules -> 'subs' ->> 'carryOverToPlayoffs')::boolean, false);
  select coalesce(sum(v.subs_used), 0) into v_league_total from public.team_versions v
  join public.matches mm on mm.id::text = v.window_key
  where v.user_id = p_user_id and v.tournament_id = p_tournament_id and v.phase = 'league' and mm.scheduled_start <= now();

  return query
  with ms as (
    select m.* from public.matches m
    where m.tournament_id = p_tournament_id and m.scheduled_start <= now()
  ),
  win as (   -- the version saved for each match's deadline (holds that matchday's substitutions)
    select mm.id as mid, v.subs_used, v.phase from public.team_versions v
    join ms mm on mm.id::text = v.window_key
    where v.user_id = p_user_id and v.tournament_id = p_tournament_id
  ),
  eff as (   -- the team that actually played each match
    select distinct on (m.id) m.id as mid, v.*
    from ms m join public.team_versions v
      on v.user_id = p_user_id and v.tournament_id = p_tournament_id and v.saved_at < m.scheduled_start
     and (v.booster is distinct from 'free_hit' or v.applies_to_match = m.id)
    order by m.id, v.saved_at desc
  ),
  rows as (
    select m.id, m.match_number, m.stage, m.scheduled_start, m.status,
      t1.code as c1, t2.code as c2,
      e.player_ids, e.captain_id, e.vice_captain_id,
      case when e.applies_to_match = m.id then e.booster end as raw_booster,
      e.id as version_id,
      coalesce(w.subs_used, 0) as su,
      case when m.stage = 'league' then 'league' else 'playoff' end as ph
    from ms m
    left join eff e on e.mid = m.id
    left join win w on w.mid = m.id
    join public.franchises t1 on t1.id = m.team1_id
    join public.franchises t2 on t2.id = m.team2_id
  )
  select r.id, r.match_number, r.stage, r.scheduled_start, r.status, r.c1, r.c2,
    r.player_ids, r.captain_id, r.vice_captain_id,
    case when r.raw_booster = 'twelfth_man' and p_user_id <> v_uid and r.status <> 'completed' then null else r.raw_booster end,
    case when r.raw_booster = 'twelfth_man' and (p_user_id = v_uid or r.status = 'completed')
         then (select tw.player_id from public.team_version_twelfth_man tw where tw.version_id = r.version_id) end,
    r.su, r.ph,
    (sum(r.su) over (partition by r.ph order by r.scheduled_start, r.id))::int,
    case when r.ph = 'league' then v_league_limit
         else v_playoff_base + case when v_carry then greatest(v_league_limit - v_league_total, 0) else 0 end end,
    mp.points, coalesce(mp.is_final, false),
    case when mp.breakdown is null then null
         when r.raw_booster = 'twelfth_man' and p_user_id <> v_uid and r.status <> 'completed'
           then mp.breakdown - coalesce((select tw.player_id from public.team_version_twelfth_man tw where tw.version_id = r.version_id), '')
         else mp.breakdown end
  from rows r
  left join public.match_points mp on mp.user_id = p_user_id and mp.match_id = r.id
  order by r.scheduled_start, r.id;
end $$;

revoke all on function public.season_log(text, uuid) from public, anon;
grant execute on function public.season_log(text, uuid) to authenticated;
