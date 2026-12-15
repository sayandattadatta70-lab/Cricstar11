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

export function artFor(path: string) {
  return ROUTES.find(([re]) => re.test(path))?.[1] ?? "stadium";
}

/** A cover strip of the page's artwork under the top bar; the page content overlaps its fade. */
export function PageCover() {
  const path = usePathname();
  if (path.startsWith("/login")) return null;
  const name = artFor(path);
  return (
    <div aria-hidden className="page-cover pointer-events-none relative -mb-16 h-36 overflow-hidden sm:h-44 md:-mb-20 md:h-56">
      <picture key={name}>
        <source media="(max-width: 768px)" srcSet={`/bg/${name}-sm.webp`} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/bg/${name}.webp`} alt="" decoding="async" className="cover-img h-full w-full object-cover object-[70%_45%]" />
      </picture>
      <div className="absolute inset-0 bg-gradient-to-r from-[#040916]/80 via-[#040916]/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-b from-transparent to-[#040916]" />
    </div>
  );
}

export default function BackgroundArt() {
  const path = usePathname();
  const name = artFor(path);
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
