-- match_teams now also says which of my private leagues each team belongs to,
-- so the match page can show picks, captains and vice-captains league by league.
-- Privacy is unchanged: other people's teams only after the scheduled start, and only
-- the version locked for this match (never changes made afterwards for later matches).
drop function if exists public.match_teams(uuid);
create function public.match_teams(p_match_id uuid)
returns table (user_id uuid, display_name text, is_me boolean, player_ids text[], captain_id text,
               vice_captain_id text, booster text, twelfth_man_id text, league_ids uuid[])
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
         then (select tw.player_id from public.team_version_twelfth_man tw where tw.version_id = e.id) end,
    coalesce((select array_agg(b.league_id order by b.league_id)
              from public.league_members a join public.league_members b on a.league_id = b.league_id
              where a.user_id = v_uid and b.user_id = e.user_id), '{}')
  from eff e join public.profiles pr on pr.id = e.user_id
  order by (e.user_id = v_uid) desc, pr.display_name;
end $$;

revoke all on function public.match_teams(uuid) from public, anon;
grant execute on function public.match_teams(uuid) to authenticated;
