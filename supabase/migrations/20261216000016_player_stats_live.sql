-- Real per-player match stats and fantasy points, written by the scoring engine (or an admin),
-- plus a live score summary on each match. These are public cricket facts: any signed-in user can read them.

create table public.player_match_stats (
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id text not null references public.players (id),
  in_xi boolean not null default true,
  -- Real numbers for the normal match only (no Super Over):
  -- { runs, balls, fours, sixes, out, ballsBowled, runsConceded, dots, maidens, wickets,
  --   lbwBowledWickets, hatTricks, catches, stumpings, runOutsDirect, runOutsShared, playerOfMatch, impactSub }
  stats jsonb not null default '{}',
  points numeric(7,1) not null default 0,       -- fantasy points before captain/VC/boosters
  win_bonus int not null default 0,             -- +4 if his team won; never multiplied
  updated_at timestamptz not null default now(),
  primary key (match_id, player_id)
);
create index player_match_stats_player on public.player_match_stats (player_id);
alter table public.player_match_stats enable row level security;
create policy "read" on public.player_match_stats for select to authenticated using (true);
create policy "admin write" on public.player_match_stats for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Season totals per player, for sorting and filtering in the team builder.
create view public.player_season_totals with (security_invoker = true) as
select m.tournament_id, s.player_id,
  count(*) filter (where s.in_xi)::int as matches,
  sum(s.points + s.win_bonus)::numeric(8,1) as points,
  coalesce(sum((s.stats ->> 'runs')::int), 0)::int as runs,
  coalesce(sum((s.stats ->> 'wickets')::int), 0)::int as wickets,
  max(m.scheduled_start) as last_played
from public.player_match_stats s join public.matches m on m.id = s.match_id
group by m.tournament_id, s.player_id;
grant select on public.player_season_totals to authenticated;

-- Live score summary for the match page, e.g.
-- { "innings": [{ "team": "CSK", "runs": 182, "wickets": 6, "overs": "20.0" }, ...],
--   "status": "MI need 43 runs from 24 balls", "updated_at": "..." }
alter table public.matches add column if not exists live jsonb;
