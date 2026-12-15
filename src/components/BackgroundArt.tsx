"use client";
import { usePathname } from "next/navigation";

// Cinematic cricket artwork (our own AI images, see docs/PLAYER_ASSETS.md), one per screen,
// shown as a large faded panel behind the top of the page. The subject of each image sits on
// the right, so it stays visible while the left fades into the navy where the text is.
const ROUTES: [RegExp, string][] = [
  [/^\/login/, "stadium"],
  [/^\/match\//, "stumps"],
  [/^\/team/, "pads"],
  [/^\/tournaments\/[^/]+\/squads/, "ball"],
  [/^\/tournaments\/[^/]+/, "aerial"],
  [/^\/tournaments/, "trophy"],
  [/^\/(leagues|join)/, "crowd"],
  [/^\/profile/, "crowd-lights"],
  [/^\/rules/, "trophy"],
  [/^\/admin/, "aerial"],
  [/^\/(privacy|terms|about)/, "stadium"],
  [/^\/$/, "fireworks"],
];

export default function BackgroundArt() {
  const path = usePathname();
  const name = ROUTES.find(([re]) => re.test(path))?.[1] ?? "stadium";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <picture key={name} className="bg-art absolute inset-x-0 top-0 block h-[78vh] md:left-60">
        <source media="(max-width: 768px)" srcSet={`/bg/${name}-sm.webp`} />
        <img src={`/bg/${name}.webp`} alt="" decoding="async"
          className="bg-drift h-full w-full object-cover object-[75%_40%]" />
      </picture>
      {/* soft wash so cards and text stay readable */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#040916]/10 via-[#040916]/35 to-[#040916]/85" />
    </div>
  );
}
