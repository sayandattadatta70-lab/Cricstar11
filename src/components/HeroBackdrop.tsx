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
      {/* navy tint + vignette so text and buttons stay crisp */}
      <div className="absolute inset-0 bg-[#03060f]/70" />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_70%_30%,transparent_0%,rgba(3,6,15,.55)_55%,#03060f_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#03060f]" />
    </div>
  );
}
