-- Private leagues: friends join with an invite code and see a shared leaderboard.
-- Points come from fantasy_teams.total_points, which only the scoring engine writes.

alter table public.fantasy_teams add column if not exists total_points numeric(7,1) not null default 0;

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  tournament_id text not null references public.tournaments (id),
  name text not null check (char_length(btrim(name)) between 3 and 40),
  invite_code text not null unique,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  max_members int not null default 100 check (max_members between 2 and 500),
  created_at timestamptz not null default now()
);

create table public.league_members (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index league_members_user on public.league_members (user_id);

alter table public.leagues enable row level security;
alter table public.league_members enable row level security;

-- Security definer so policies can check membership without recursing into RLS.
create or replace function public.is_league_member(p_league_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.league_members where league_id = p_league_id and user_id = auth.uid())
$$;
revoke execute on function public.is_league_member(uuid) from public, anon;
grant execute on function public.is_league_member(uuid) to authenticated;

create policy "members read league" on public.leagues for select to authenticated
  using (public.is_league_member(id) or public.is_admin());
create policy "owner renames or deletes" on public.leagues for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner deletes" on public.leagues for delete to authenticated using (owner_id = auth.uid());
create policy "members read members" on public.league_members for select to authenticated
  using (public.is_league_member(league_id) or public.is_admin());
create policy "leave league" on public.league_members for delete to authenticated
  using (user_id = auth.uid() and not exists (
    select 1 from public.leagues l where l.id = league_id and l.owner_id = auth.uid()));
-- No insert policies: creating and joining go through the functions below.

-- Unambiguous code alphabet: no 0/O, 1/I/L.
create or replace function public.new_invite_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.leagues where invite_code = code);
  end loop;
  return code;
end $$;
revoke execute on function public.new_invite_code() from public, anon, authenticated;

create or replace function public.create_league(p_tournament_id text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  lid uuid;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.tournaments where id = p_tournament_id) then
    raise exception 'Unknown tournament';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 3 and 40 then
    raise exception 'League name must be 3 to 40 characters';
  end if;
  if (select count(*) from public.leagues where owner_id = uid) >= 10 then
    raise exception 'You can own up to 10 leagues';
  end if;
  insert into public.leagues (tournament_id, name, invite_code, owner_id)
  values (p_tournament_id, btrim(p_name), public.new_invite_code(), uid) returning id into lid;
  insert into public.league_members (league_id, user_id) values (lid, uid);
  return lid;
end $$;

create or replace function public.join_league(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  l public.leagues;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select * into l from public.leagues where invite_code = upper(btrim(coalesce(p_code, '')));
  if not found then raise exception 'No league has that code'; end if;
  if exists (select 1 from public.league_members where league_id = l.id and user_id = uid) then
    return l.id;
  end if;
  if (select count(*) from public.league_members where league_id = l.id) >= l.max_members then
    raise exception 'This league is full';
  end if;
  insert into public.league_members (league_id, user_id) values (l.id, uid);
  return l.id;
end $$;

-- Shown on the invite page before joining: name and size only.
create or replace function public.preview_league(p_code text)
returns table (id uuid, name text, tournament_name text, member_count bigint)
language sql stable security definer set search_path = public as $$
  select l.id, l.name, t.name, (select count(*) from public.league_members m where m.league_id = l.id)
  from public.leagues l join public.tournaments t on t.id = l.tournament_id
  where l.invite_code = upper(btrim(coalesce(p_code, ''))) and auth.uid() is not null
$$;

create or replace function public.league_standings(p_league_id uuid)
returns table (user_id uuid, display_name text, avatar_url text, total_points numeric,
               matches_played bigint, rank bigint)
language sql stable security definer set search_path = public as $$
  with pts as (
    select m.user_id, p.display_name, p.avatar_url,
           coalesce(sum(ft.total_points), 0) as total_points,
           count(ft.id) filter (where mt.status in ('live', 'completed')) as matches_played
    from public.league_members m
    join public.leagues l on l.id = m.league_id
    join public.profiles p on p.id = m.user_id
    left join public.matches mt on mt.tournament_id = l.tournament_id
    left join public.fantasy_teams ft on ft.match_id = mt.id and ft.user_id = m.user_id
    where m.league_id = p_league_id and public.is_league_member(p_league_id)
    group by m.user_id, p.display_name, p.avatar_url
  )
  select user_id, display_name, avatar_url, total_points, matches_played,
         rank() over (order by total_points desc) as rank
  from pts order by rank, display_name
$$;

revoke execute on function public.create_league(text, text) from public, anon;
revoke execute on function public.join_league(text) from public, anon;
revoke execute on function public.preview_league(text) from public, anon;
revoke execute on function public.league_standings(uuid) from public, anon;
grant execute on function public.create_league(text, text) to authenticated;
grant execute on function public.join_league(text) to authenticated;
grant execute on function public.preview_league(text) to authenticated;
grant execute on function public.league_standings(uuid) to authenticated;
