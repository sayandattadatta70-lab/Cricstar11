-- Overwriting a file (upsert) also needs read access to the existing object.
create policy "player photos: admins list" on storage.objects for select to authenticated
  using (bucket_id = 'player-photos' and public.is_admin());
