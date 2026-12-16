-- Lineups after the toss: Playing XI (already matches.playing_xi) plus impact/concussion subs.
alter table public.matches
  add column if not exists impact_subs text[],
  add column if not exists lineup_at timestamptz;      -- when the lineups were announced
