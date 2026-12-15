-- Scoring engine support. The engine is a Supabase Edge Function run every minute by pg_cron
-- (scheduling, the CricketData key and the cron secret are set up outside migrations: see docs/SCORING_ENGINE.md).

alter table public.matches
  add column if not exists external_id text unique,                 -- CricketData match id
  add column if not exists potm_player_id text references public.players (id),
  add column if not exists playing_xi text[],                        -- our player ids, from the scorecard or set by an admin
  add column if not exists last_polled_at timestamptz,
  add column if not exists innings1_snap boolean not null default false,
  add column if not exists ended_at timestamptz,
  add column if not exists settled boolean not null default false,  -- final scorecard re-checked after the end
  add column if not exists winner_code text,                        -- franchise code of the winner, once the match ends
  add column if not exists finalised_at timestamptz;                -- points final (after Player of the Match)

-- CricketData player id → our player, learned automatically by name, correctable by an admin.
create table public.player_external_ids (
  provider text not null default 'cricketdata',
  external_id text not null,
  player_id text not null references public.players (id),
  primary key (provider, external_id)
);
alter table public.player_external_ids enable row level security;
create policy "admin" on public.player_external_ids for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- What the engine did, for the admin page (API hits used today, unmatched names, errors).
create table public.engine_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  match_id uuid references public.matches (id) on delete cascade,
  action text not null,
  hits_today int,
  hits_limit int,
  ok boolean not null default true,
  note text
);
create index engine_runs_at on public.engine_runs (at desc);
alter table public.engine_runs enable row level security;
create policy "admin read" on public.engine_runs for select to authenticated using (public.is_admin());

-- Every user's team for one match (the version locked at its start), for the engine only.
create or replace function public.engine_teams(p_match_id uuid)
returns table (user_id uuid, player_ids text[], captain_id text, vice_captain_id text, booster text, twelfth_man_id text)
language sql stable security definer set search_path = public as $$
  with m as (select * from public.matches where id = p_match_id),
  eff as (
    select distinct on (v.user_id) v.*
    from public.team_versions v, m
    where v.tournament_id = m.tournament_id and v.saved_at < m.scheduled_start
      and (v.booster is distinct from 'free_hit' or v.applies_to_match = m.id)
    order by v.user_id, v.saved_at desc
  )
  select e.user_id, e.player_ids, e.captain_id, e.vice_captain_id,
    case when e.applies_to_match = p_match_id then e.booster end,
    case when e.applies_to_match = p_match_id and e.booster = 'twelfth_man'
         then (select tw.player_id from public.team_version_twelfth_man tw where tw.version_id = e.id) end
  from eff e;
$$;

-- Rank snapshot taken by the engine (after the 1st innings and when points are final).
create or replace function public.engine_snapshot(p_match_id uuid, p_checkpoint text) returns int
language plpgsql security definer set search_path = public as $$
declare m public.matches%rowtype; n int;
begin
  select * into m from public.matches where id = p_match_id;
  if not found then raise exception 'Match not found.'; end if;
  insert into public.leaderboard_snapshots (tournament_id, match_id, checkpoint, user_id, total_points, taken_at)
  select m.tournament_id, m.id, p_checkpoint, u.user_id,
    coalesce((select sum(mp.points) from public.match_points mp join public.matches x on x.id = mp.match_id
              where mp.user_id = u.user_id and x.tournament_id = m.tournament_id), 0), now()
  from (select distinct lm.user_id from public.league_members lm) u
  on conflict (match_id, checkpoint, user_id) do update set total_points = excluded.total_points, taken_at = excluded.taken_at;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.engine_teams(uuid) from public, anon, authenticated;
revoke all on function public.engine_snapshot(uuid, text) from public, anon, authenticated;
grant execute on function public.engine_teams(uuid) to service_role;
grant execute on function public.engine_snapshot(uuid, text) to service_role;
