// Cinematic hero: our own stadium images crossfading with a slow zoom and floodlight glare.
// If /video/hero.mp4 exists (an original, licensed clip), pass `video` and it plays instead.
const SHOTS = ["stadium", "fireworks", "aerial", "trophy", "crowd-lights"];

export default function HeroReel({ video }: { video?: string }) {
  return (
    <div className="hero-reel relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-white/10 shadow-[0_40px_100px_-30px_rgba(45,226,255,.45)] sm:aspect-[16/11]">
      {video ? (
        <video className="absolute inset-0 h-full w-full object-cover" src={video} autoPlay muted loop playsInline preload="metadata"
          poster="/bg/stadium.webp" aria-label="CRICSTAR 11 intro" />
      ) : (
        SHOTS.map((s, i) => (
          <picture key={s} className="reel-shot" style={{ animationDelay: `${i * 5}s` }}>
            <source media="(max-width: 640px)" srcSet={`/bg/${s}-sm.webp`} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/bg/${s}.webp`} alt="" className="h-full w-full object-cover" loading={i === 0 ? "eager" : "lazy"} />
          </picture>
        ))
      )}
      <div aria-hidden className="reel-glare" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#040916] via-[#040916]/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan">IPL 2027</p>
          <p className="font-hero text-3xl font-extrabold uppercase leading-none tracking-wide text-white sm:text-4xl">Own the season</p>
        </div>
        <span className="rounded-full border border-white/20 bg-black/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-white/80 backdrop-blur">
          <span className="live-dot mr-1.5 inline-block align-middle" /> Live soon
        </span>
      </div>
    </div>
  );
}
