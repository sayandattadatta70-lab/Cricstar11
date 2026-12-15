-- Two more free photos found via Openverse (both on Wikimedia Commons, checked by eye).
update public.players p set
  image_path = v.url, image_original_url = v.url, image_credit = v.author, image_license = v.lic,
  image_source_url = v.page, image_verified = true
from (values
  ('PLR-0051', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/Sai_Kishore.jpg/500px-Sai_Kishore.jpg', 'Dee03', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Sai_Kishore.jpg'),
  ('PLR-0070', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Saurabh_Dubey.jpg/500px-Saurabh_Dubey.jpg', 'Kannika s', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Saurabh_Dubey.jpg')
) as v(id, url, author, lic, page)
where p.id = v.id and p.image_path is null;
