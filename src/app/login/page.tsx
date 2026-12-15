import { createClient as createAnon } from "@supabase/supabase-js";
import CricketBall from "@/components/CricketBall";
import EnterLink from "@/components/EnterLink";
import HeroBackdrop from "@/components/HeroBackdrop";
import InstallApp from "@/components/InstallApp";
import LightRibbons from "@/components/LightRibbons";
import Reveal from "@/components/Reveal";
import SectionLabel from "@/components/SectionLabel";
import SeamDivider from "@/components/SeamDivider";
import { T_ART, T_LINE, T_STATUS, isPlayable, type Tournament } from "@/lib/tournaments";

export const metadata = { title: "CRICSTAR 11 · Season-long fantasy cricket" };

// The front page everyone lands on: every tournament we run. Picking one opens that tournament's own page.
export default async function FrontPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const sb = createAnon(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data } = await sb.from("tournaments").select("id, name, format, season, status, starts_on, ends_on").order("sort_order");
  const tournaments = (data ?? []) as Tournament[];
  const featured = tournaments.find((t) => t.status === "active") ?? tournaments.find(isPlayable);
  const href = (id: string) => `/play/${id}${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  const others = tournaments.filter((t) => t.id !== featured?.id);

  return (
    <div className="lp relative min-h-dvh overflow-x-hidden bg-[#03060f] text-ink">
      {/* ------------------------------------------------ top bar */}
      <header className="sticky top-0 z-30 border-b border-white/[.06] bg-[#03060f]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <a href="#top" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" className="h-7 w-7 rounded-lg" />
            <span className="font-display text-sm font-extrabold tracking-wide">CRICSTAR <span className="text-gold">11</span></span>
          </a>
          <nav className="hidden items-center gap-6 text-xs text-ink-2 sm:flex">
            <a href="#tournaments" className="hover:text-ink">Tournaments</a>
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="/rules" className="hover:text-ink">Rules</a>
          </nav>
          {featured && (
            <EnterLink href={href(featured.id)} className="press rounded-full bg-gold px-3.5 py-1.5 text-xs font-bold text-[#1d1402] shadow-[0_0_24px_-6px_rgba(253,194,55,.8)] hover:brightness-110">
              Play now
            </EnterLink>
          )}
        </div>
      </header>

      {/* ------------------------------------------------ hero: cinematic reel */}
      <section id="top" className="relative flex min-h-[86vh] items-end">
        <HeroBackdrop shots={["celebration", "trophy-gold", "rain", "ball", "fireworks", "stadium", "aerial"]} />
        <div className="absolute inset-0 opacity-70 [mask-image:linear-gradient(180deg,transparent,#000_30%,#000_70%,transparent)]"><LightRibbons /></div>
        {/* Soft shade behind the words so they read over any photo */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-[78%] bg-gradient-to-t from-[#03060f]/95 via-[#03060f]/60 to-transparent md:bg-[radial-gradient(70%_80%_at_15%_85%,rgba(3,6,15,.85),transparent_70%)]" />
        <div className="relative mx-auto w-full max-w-6xl px-5 pb-16 pt-28 md:pb-24 [text-shadow:0_2px_18px_rgba(0,0,0,.55)]">
          <p className="mono lp-in inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-[11px] text-ink-2" style={{ animationDelay: ".05s" }}>
            <span className="dot" /> season-long fantasy cricket · free with friends
          </p>
          <h1 className="lp-in mt-6 max-w-3xl text-[3.3rem] font-semibold leading-[.95] tracking-[-.035em] sm:text-7xl md:text-8xl" style={{ animationDelay: ".15s" }}>
            Every big tournament.<br /><span className="serif-i text-gold">One XI.</span>
          </h1>
          <p className="lp-in mt-6 max-w-lg text-base leading-relaxed text-ink-2 sm:text-lg" style={{ animationDelay: ".28s" }}>
            World Cups, the Champions Trophy, the Big Bash and the IPL. Pick a tournament, build one team for its whole season, and beat your friends in a private league.
          </p>
          <div className="lp-in mt-8 flex flex-wrap items-center gap-3" style={{ animationDelay: ".4s" }}>
            {featured && (
              <EnterLink href={href(featured.id)} className="press btn rounded-full bg-gold px-6 py-3.5 text-base font-bold text-[#1d1402] shadow-[0_12px_40px_-12px_rgba(253,194,55,.9)]">
                Play {featured.name.replace("Indian Premier League", "IPL")} →
              </EnterLink>
            )}
            <a href="#tournaments" className="press btn btn-ghost rounded-full px-6 py-3.5 text-base">All tournaments</a>
          </div>
          <a href="#tournaments" aria-label="Scroll to tournaments" className="bounce-ball absolute bottom-6 right-6 hidden md:block"><CricketBall size={34} /></a>
        </div>
      </section>

      {/* ------------------------------------------------ ticker */}
      <div className="overflow-hidden border-y border-white/[.06] bg-[#040916] py-5" aria-hidden>
        <div className="ticker">
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0 items-center gap-8 pr-8">
              {tournaments.map((t) => (
                <span key={t.id} className="flex items-center gap-8">
                  <span className={`text-4xl font-semibold tracking-[-.03em] sm:text-6xl ${t.id === featured?.id ? "serif-i text-gold" : "ticker-outline"}`}>{t.name}</span>
                  <CricketBall size={30} />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ------------------------------------------------ tournaments */}
      <section id="tournaments" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <Reveal>
          <SectionLabel>Tournaments</SectionLabel>
          <h2 className="mt-5 max-w-2xl text-4xl font-semibold leading-tight tracking-[-.03em] sm:text-5xl">
            Pick your <span className="serif-i text-cyan">stage.</span>
          </h2>
          <p className="mt-4 max-w-lg text-ink-2">Each tournament is its own season, with its own team, substitutions and boosters. We open one as soon as its official schedule is out.</p>
        </Reveal>

        {featured && (
          <Reveal className="mt-10">
            <EnterLink href={href(featured.id)} className="press group block">
              <div className="tcard-big shine relative h-[22rem] overflow-hidden rounded-3xl border border-gold/30 sm:h-[26rem]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/hero/${T_ART[featured.id] ?? "stadium"}.webp`} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#03060f] via-[#03060f]/30 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#03060f]/80 via-transparent to-transparent" />
                <div className="relative flex h-full flex-col justify-between p-6 sm:p-8">
                  <div className="flex items-center gap-2">
                    <span className="mono rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold text-[#1d1402]">{featured.status === "active" ? "● live now" : "● open now"}</span>
                    <span className="mono rounded-full border border-white/15 bg-black/30 px-2.5 py-1 text-[11px] text-ink-2">{featured.format}{featured.season !== "TBA" ? ` · ${featured.season}` : ""}</span>
                  </div>
                  <div className="max-w-xl">
                    <h3 className="text-4xl font-semibold leading-none tracking-[-.03em] sm:text-6xl">{featured.name}</h3>
                    <p className="mt-3 text-ink-2">{T_LINE[featured.id] ?? "Team building is open."}</p>
                    <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#03060f] transition group-hover:gap-3">
                      Enter {featured.name.replace("Indian Premier League", "IPL")} <span aria-hidden>→</span>
                    </span>
                  </div>
                </div>
              </div>
            </EnterLink>
          </Reveal>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((t, i) => {
            const open = isPlayable(t);
            const card = (
              <div className={`tcard-big relative h-72 overflow-hidden rounded-2xl border border-white/10 ${open ? "" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/hero/${T_ART[t.id] ?? "stadium"}-sm.webp`} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#03060f] via-[#03060f]/45 to-[#03060f]/10" />
                <div className="relative flex h-full flex-col justify-between p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono rounded-full border border-white/15 bg-black/40 px-2 py-0.5 text-[10px] text-ink-2">{t.format}</span>
                    <span className={`mono rounded-full px-2 py-0.5 text-[10px] ${open ? "bg-gold font-bold text-[#1d1402]" : "border border-white/15 bg-black/40 text-ink-2"}`}>{(T_STATUS[t.status] ?? t.status).toLowerCase()}</span>
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold leading-tight tracking-[-.02em]">{t.name}</h3>
                    <p className="mt-2 text-sm text-ink-2">{T_LINE[t.id] ?? ""}</p>
                  </div>
                </div>
              </div>
            );
            return (
              <Reveal key={t.id} delay={i * 90}>
                {open ? <EnterLink href={href(t.id)} className="press block">{card}</EnterLink> : card}
              </Reveal>
            );
          })}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5"><SeamDivider /></div>

      {/* ------------------------------------------------ how it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <Reveal>
          <SectionLabel>How It Works</SectionLabel>
          <h2 className="mt-5 max-w-2xl text-4xl font-semibold leading-tight tracking-[-.03em] sm:text-5xl">
            Three steps to <span className="serif-i text-gold">bragging rights.</span>
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/[.07] bg-white/[.07] sm:grid-cols-3">
          {[
            { n: "01", h: "Pick a tournament", p: "Start with whatever's open. Each tournament keeps its own team and table." },
            { n: "02", h: "Build one XI", p: "100 credits, one team for the whole season. Change it with substitutions and time your boosters." },
            { n: "03", h: "Beat your friends", p: "Share a six-letter code, and watch the league table move after every innings." },
          ].map((s, i) => (
            <Reveal key={s.n} delay={i * 90} className="bg-[#050a18] p-6">
              <div className="flex items-center justify-between">
                <span className="mono text-[11px] text-cyan">{s.n}</span>
                <CricketBall size={18} spin={false} className="opacity-80" />
              </div>
              <p className="mt-6 text-2xl font-semibold tracking-[-.02em]">{s.h}</p>
              <p className="mt-3 text-sm leading-relaxed text-ink-2">{s.p}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ final call */}
      <section className="relative overflow-hidden border-t border-white/[.06]">
        <div className="absolute inset-0 opacity-80 [mask-image:linear-gradient(180deg,transparent,#000_40%)]"><LightRibbons /></div>
        <Reveal className="relative mx-auto max-w-3xl px-5 py-24 text-center">
          <h2 className="text-5xl font-semibold leading-[1] tracking-[-.035em] sm:text-6xl">
            The season starts <span className="serif-i text-gold">here.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-md text-ink-2">Free for you and your friends. No entry fees, no cash prizes, just cricket.</p>
          {featured && (
            <EnterLink href={href(featured.id)} className="press btn mx-auto mt-8 inline-flex rounded-full bg-gold px-7 py-3.5 text-base font-bold text-[#1d1402]">
              Play {featured.name.replace("Indian Premier League", "IPL")} →
            </EnterLink>
          )}
          <div className="mt-4 flex justify-center"><InstallApp compact /></div>
        </Reveal>
      </section>

      <footer className="border-t border-white/[.06]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6">
          <span className="mono text-[11px] text-muted">cricstar 11 · independent fan game · not affiliated with the icc, bcci, ipl or cricket australia</span>
          <span className="flex gap-4 text-xs text-ink-2">
            <a href="/rules" className="hover:text-ink">Rules</a><a href="/about" className="hover:text-ink">About</a>
            <a href="/privacy" className="hover:text-ink">Privacy</a><a href="/terms" className="hover:text-ink">Terms</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
