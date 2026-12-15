"use client";
import { usePathname } from "next/navigation";

// Cinematic cricket backdrops (original AI artwork, see docs/PLAYER_ASSETS.md).
// Each screen gets its own image, faded and darkened so text stays readable.
const ROUTES: [RegExp, string][] = [
  [/^\/login/, "stadium"],
  [/^\/match\//, "stumps"],
  [/^\/tournaments\/[^/]+\/squads/, "pads"],
  [/^\/tournaments\/[^/]+/, "crowd-lights"],
  [/^\/tournaments/, "trophy"],
  [/^\/profile/, "ball"],
  [/^\/admin/, "crowd"],
  [/^\/(privacy|terms)/, "stadium"],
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
          className="bg-drift h-full w-full object-cover opacity-[0.55]"
        />
      </picture>
      {/* Dark overlay keeps cards and text readable */}
      <div className="absolute inset-0 bg-gradient-to-b from-bg/35 via-bg/60 to-bg/90" />
    </div>
  );
}
