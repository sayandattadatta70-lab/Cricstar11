// Full-width, darkened stadium footage feel behind the hero: our own night-stadium images
// crossfading slowly with a gentle zoom, under a navy tint, vignette and drifting floodlight glare.
const SHOTS = ["stadium", "crowd-lights", "aerial", "fireworks", "crowd"];

export default function HeroBackdrop() {
  return (
    <div aria-hidden className="hero-backdrop absolute inset-0 overflow-hidden">
      {SHOTS.map((s, i) => (
        <picture key={s} className="reel-shot" style={{ animationDelay: `${i * 5}s` }}>
          <source media="(max-width: 640px)" srcSet={`/bg/${s}-sm.webp`} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/bg/${s}.webp`} alt="" className="h-full w-full object-cover" loading={i === 0 ? "eager" : "lazy"} />
        </picture>
      ))}
      <div className="reel-glare" />
      {/* Keep the stadium visible; darken only where the text sits (left on desktop, top on phones). */}
      <div className="absolute inset-0 bg-[#03060f]/20" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,6,15,.55)_0%,rgba(3,6,15,.25)_45%,rgba(3,6,15,.35)_100%)] md:bg-[linear-gradient(90deg,rgba(3,6,15,.82)_0%,rgba(3,6,15,.55)_38%,rgba(3,6,15,.12)_70%,rgba(3,6,15,.25)_100%)]" />
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#03060f] to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent to-[#03060f]" />
    </div>
  );
}
