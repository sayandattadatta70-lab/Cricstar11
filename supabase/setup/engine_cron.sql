-- Live-only setup for the scoring engine (not run by the tests: needs pg_cron, pg_net and Vault).
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- A random secret generated inside the database. It never leaves Postgres: the cron job reads it from Vault,
-- and the Edge Function asks engine_verify() whether the header it received matches.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'engine_cron_secret', 'Scoring engine cron secret')
where not exists (select 1 from vault.secrets where name = 'engine_cron_secret');

create or replace function public.engine_verify(p_token text) returns boolean
language sql stable security definer set search_path = public, vault as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'engine_cron_secret' and decrypted_secret = p_token);
$$;
revoke all on function public.engine_verify(text) from public, anon, authenticated;
grant execute on function public.engine_verify(text) to service_role;

-- Every minute: the function decides whether any match is due (3 or 5 minute rhythm) before calling CricketData.
select cron.unschedule('cricstar-score-tick') where exists (select 1 from cron.job where jobname = 'cricstar-score-tick');
select cron.schedule('cricstar-score-tick', '* * * * *', $job$
  select net.http_post(
    url := 'https://mvibzclvbhjbsogfjmtt.supabase.co/functions/v1/score-tick',
    headers := jsonb_build_object('content-type', 'application/json',
      'x-engine-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'engine_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000);
$job$);

-- Keep the engine log small: drop entries older than 30 days, nightly.
select cron.unschedule('cricstar-engine-log-trim') where exists (select 1 from cron.job where jobname = 'cricstar-engine-log-trim');
select cron.schedule('cricstar-engine-log-trim', '17 3 * * *', $job$ delete from public.engine_runs where at < now() - interval '30 days'; $job$);
