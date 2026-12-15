# Draws the CRICSTAR 11 app icon: a glowing cricket ball with "C11" on Stadium Night navy.
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import math, sys

FONT = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"
NAVY_TOP, NAVY_BOT = (16, 34, 78), (4, 9, 22)
CYAN, GOLD = (45, 226, 255), (253, 194, 55)

def icon(size, maskable=False, rounded=False):
    S = size * 4  # draw large, then shrink for smooth edges
    img = Image.new("RGBA", (S, S))
    d = ImageDraw.Draw(img)
    for y in range(S):  # vertical navy gradient
        t = y / S
        d.line([(0, y), (S, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(NAVY_TOP, NAVY_BOT)) + (255,))
    # soft cyan floodlight glow from the top
    glow = Image.new("RGBA", (S, S)); g = ImageDraw.Draw(glow)
    g.ellipse([S * .1, -S * .45, S * .9, S * .45], fill=CYAN + (90,))
    img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(S * .12)))
    d = ImageDraw.Draw(img)
    scale = 0.78 if maskable else 1.0  # keep content inside the maskable safe zone
    cx, cy, r = S / 2, S * .5, S * .34 * scale
    # the ball: gold ring with a seam
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=GOLD + (255,), width=int(S * .035 * scale))
    for sgn in (-1, 1):
        pts = [(cx + sgn * r * .35 * math.cos(a) + sgn * r * .05, cy + r * .92 * math.sin(a)) for a in [i / 40 * math.pi - math.pi / 2 for i in range(41)]]
        d.line(pts, fill=GOLD + (200,), width=int(S * .012 * scale))
    # "C11"
    font = ImageFont.truetype(FONT, int(S * .30 * scale))
    text = "C11"
    w = d.textlength(text, font=font)
    shadow = Image.new("RGBA", (S, S)); sd = ImageDraw.Draw(shadow)
    sd.text((cx - w / 2, cy), text, font=font, fill=(0, 0, 0, 200), anchor="lm")
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(S * .02)))
    d = ImageDraw.Draw(img)
    cw = d.textlength("C", font=font)
    d.text((cx - w / 2, cy), "C", font=font, fill=(242, 247, 255, 255), anchor="lm")
    d.text((cx - w / 2 + cw, cy), "11", font=font, fill=GOLD + (255,), anchor="lm")
    img = img.resize((size, size), Image.LANCZOS)
    if rounded:
        m = Image.new("L", (size, size), 0)
        ImageDraw.Draw(m).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * .22), fill=255)
        img.putalpha(m)
    return img

out = sys.argv[1]
icon(192).save(f"{out}/icon-192.png")
icon(512).save(f"{out}/icon-512.png")
icon(512, maskable=True).save(f"{out}/icon-maskable-512.png")
icon(180).convert("RGB").save(f"{out}/apple-touch-icon.png")
icon(64, rounded=True).save(f"{out}/favicon-64.png")
