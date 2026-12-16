-- CricketData refuses connections from Supabase's Edge Function servers but accepts the database server,
-- so the engine asks Postgres to make the request. The API key lives in Vault and never leaves the database.
create extension if not exists http with schema extensions;

-- One-time: the Edge Function copies its CRICKETDATA_API_KEY secret into Vault (service role only).
create or replace function public.engine_set_api_key(p_key text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare v_id uuid; v_cur text;
begin
  if p_key is null or length(p_key) < 10 then raise exception 'empty key'; end if;
  select s.id, d.decrypted_secret into v_id, v_cur from vault.secrets s join vault.decrypted_secrets d on d.id = s.id where s.name = 'cricketdata_api_key';
  if v_id is null then
    perform vault.create_secret(p_key, 'cricketdata_api_key', 'CricketData API key (free plan)');
  elsif v_cur is distinct from p_key then
    perform vault.update_secret(v_id, p_key);          -- only when the Edge secret changed
  end if;
end $$;
revoke all on function public.engine_set_api_key(text) from public, anon, authenticated;
grant execute on function public.engine_set_api_key(text) to service_role;

-- Fetch one CricketData endpoint. Only these endpoints, only for the engine (service role).
create or replace function public.engine_api(p_endpoint text, p_query text default '') returns jsonb
language plpgsql security definer set search_path = public, extensions, vault as $$
declare v_key text; v_res extensions.http_response;
begin
  if p_endpoint not in ('currentMatches', 'match_scorecard', 'match_info', 'match_squad', 'series_info', 'series') then
    raise exception 'endpoint not allowed';
  end if;
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'cricketdata_api_key';
  if v_key is null then return jsonb_build_object('status', 'failure', 'reason', 'no key in vault'); end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '20');
  v_res := extensions.http_get('https://api.cricapi.com/v1/' || p_endpoint || '?apikey=' || v_key
                               || case when p_query <> '' then '&' || p_query else '' end);
  return coalesce(v_res.content::jsonb, jsonb_build_object('status', 'failure', 'reason', 'HTTP ' || v_res.status));
exception when others then
  return jsonb_build_object('status', 'failure', 'reason', left(sqlerrm, 200));
end $$;
revoke all on function public.engine_api(text, text) from public, anon, authenticated;
grant execute on function public.engine_api(text, text) to service_role;
