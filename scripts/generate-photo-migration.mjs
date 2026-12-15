// Builds the player-photo migration from data/player_photos.psv
// Row: number|image url|commons file|author|licence  (number = IPL27-xxx = PLR-xxxx)
import { readFileSync, writeFileSync } from "node:fs";
const REVIEW = new Set([24, 67, 148, 159]); // event crop, unclear source, cropped from a two-person photo, phone upload
const rows = readFileSync("data/player_photos.psv", "utf8").trim().split("\n").map((l) => l.split("|"));
const q = (s) => `'${s.replace(/'/g, "''")}'`;
const values = rows.map(([n, url, file, author, lic]) => {
  const id = `PLR-${String(n).padStart(4, "0")}`;
  const page = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}`;
  return `  (${q(id)}, ${q(url)}, ${q(author)}, ${q(lic)}, ${q(page)}, ${REVIEW.has(+n) ? "false" : "true"})`;
});
const sql = `-- Player face photos: free-licensed Wikimedia Commons images (CC, public domain, GODL-India)
-- plus an admin-only Storage bucket for uploads that replace or fill gaps.
alter table public.players
  add column if not exists image_credit text,
  add column if not exists image_license text,
  add column if not exists image_source_url text;

update public.players p set
  image_path = v.url, image_credit = v.author, image_license = v.lic,
  image_source_url = v.page, image_verified = v.ok
from (values
${values.join(",\n")}
) as v(id, url, author, lic, page, ok)
where p.id = v.id;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "player photos: admins upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'player-photos' and public.is_admin());
create policy "player photos: admins update" on storage.objects for update to authenticated
  using (bucket_id = 'player-photos' and public.is_admin());
create policy "player photos: admins delete" on storage.objects for delete to authenticated
  using (bucket_id = 'player-photos' and public.is_admin());
`;
writeFileSync("supabase/migrations/20261215000002_player_photos.sql", sql);
console.log(rows.length, "photos");
