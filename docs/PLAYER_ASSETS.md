# Visual assets

## Screen backgrounds (`public/bg/`)
Original AI artwork generated with Google Gemini on 15 Dec 2026, from owner-approved prompts: no logos, no real people, no real trophies.
- The visible Gemini watermark corner was cropped out: the top-left 89.4% of each frame is kept, which preserves 16:9.
- Exported as WebP: 1920×1080, plus a 960×540 `-sm` version for mobile.

| Screen | Image |
|---|---|
| Login | stadium |
| Privacy, Terms | crowd |
| Home | fireworks |
| Tournaments | trophy |
| Fixtures | aerial |
| Squads & credits | pads |
| Squad builder | stumps |
| Profile | ball |
| Admin | crowd-lights |

Shown at 55% opacity under a dark gradient (`src/components/BackgroundArt.tsx`), with a slow drift that turns off for reduced-motion users.

## Player portraits
Not yet created. Players show an initials badge in their franchise colour.
