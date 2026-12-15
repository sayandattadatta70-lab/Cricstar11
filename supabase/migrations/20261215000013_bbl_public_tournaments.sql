-- The public front page lists every tournament before sign-in; the list holds nothing private.
create policy "public read" on public.tournaments for select to anon using (true);

-- Big Bash League joins the line-up (dates and season to be confirmed).
insert into public.tournaments (id, name, short_name, format, season, status, sort_order)
values ('bbl', 'Big Bash League', 'BBL', 'T20', 'TBA', 'coming_soon', 5)
on conflict (id) do nothing;
