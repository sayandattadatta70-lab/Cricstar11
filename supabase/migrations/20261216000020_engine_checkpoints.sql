-- Free-plan scheduling: track overs bowled, the overs at the last full scorecard, and when to check next.
alter table public.matches
  add column if not exists progress numeric(5,2),
  add column if not exists carded_progress numeric(5,2) not null default 0,
  add column if not exists next_check_at timestamptz;
