-- Keep the original Commons image when a background-removed cut-out replaces it.
alter table public.players add column if not exists image_original_url text;
update public.players set image_original_url = image_path
where image_original_url is null and image_source_url like 'https://commons.wikimedia.org/%';
