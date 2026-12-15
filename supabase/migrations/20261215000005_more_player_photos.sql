-- Five more free-licensed Commons photos found by searching Commons directly (each checked by eye).
-- Krunal Pandya's is cropped from a photo with his brother, so it waits for admin review.
update public.players p set
  image_path = v.url, image_original_url = v.url, image_credit = v.author, image_license = v.lic,
  image_source_url = v.page, image_verified = v.ok
from (values
  ('PLR-0006', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f5/Jack_Edwards_01_20251017.jpg/500px-Jack_Edwards_01_20251017.jpg', 'DustyNail', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Jack_Edwards_01_20251017.jpg', true),
  ('PLR-0018', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Rajasthan_Royals_player_Shreyas_Gopal_in_a_post-match_presentation_during_2019_Indian_Premier_League.png/500px-Rajasthan_Royals_player_Shreyas_Gopal_in_a_post-match_presentation_during_2019_Indian_Premier_League.png', 'CRICKETNEXT', 'CC BY 3.0', 'https://commons.wikimedia.org/wiki/File:Rajasthan_Royals_player_Shreyas_Gopal_in_a_post-match_presentation_during_2019_Indian_Premier_League.png', true),
  ('PLR-0155', 'https://upload.wikimedia.org/wikipedia/commons/b/b3/Krunal_Pandya_and_Hardik_Pandya_%28cropped%29_%28cropped%29.jpg', 'Bollywood Hungama', 'CC BY 3.0', 'https://commons.wikimedia.org/wiki/File:Krunal_Pandya_and_Hardik_Pandya_(cropped)_(cropped).jpg', false),
  ('PLR-0023', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/David_Miller_2025_interview_%28cropped%29.png/500px-David_Miller_2025_interview_%28cropped%29.png', 'Michael Sherman', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:David_Miller_2025_interview_(cropped).png', true),
  ('PLR-0075', 'https://upload.wikimedia.org/wikipedia/commons/c/c0/Abdul_Samad.png', 'SunrisersIPL', 'CC BY 3.0', 'https://commons.wikimedia.org/wiki/File:Abdul_Samad.png', true)
) as v(id, url, author, lic, page, ok)
where p.id = v.id and p.image_path is null;
