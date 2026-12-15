"use client";
import { usePathname } from "next/navigation";

// Cinematic cricket backdrops (original AI artwork, see docs/PLAYER_ASSETS.md).
// Each screen gets its own image, faded so text stays readable.
const ROUTES: [RegExp, string][] = [
  [/^\/login/, "stadium"],
  [/^\/match\//, "stumps"],
  [/^\/team/, "stumps"],
  [/^\/tournaments\/[^/]+\/squads/, "pads"],
  [/^\/tournaments\/[^/]+/, "aerial"],
  [/^\/tournaments/, "trophy"],
  [/^\/(leagues|join)/, "crowd-lights"],
  [/^\/profile/, "ball"],
  [/^\/admin/, "crowd"],
  [/^\/(privacy|terms|about|rules)/, "crowd"],
  [/^\/$/, "fireworks"],
];

export default function BackgroundArt() {
  const path = usePathname();
  const name = ROUTES.find(([re]) => re.test(path))?.[1] ?? "stadium";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <picture>
        <source media="(max-width: 768px)" srcSet={`/bg/${name}-sm.webp`} />
        <img
          src={`/bg/${name}.webp`}
          alt=""
          decoding="async"
          className="bg-drift h-full w-full object-cover opacity-[0.72]"
          style={{ filter: "brightness(1.18) saturate(1.08)" }}
        />
      </picture>
      {/* Lighter overlay than before: the art shows through, text stays readable */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#040916]/15 via-[#06102a]/40 to-[#040916]/80" />
    </div>
  );
}
