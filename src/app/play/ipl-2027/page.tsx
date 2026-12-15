import BoosterIcon from "@/components/BoosterIcon";
import HeroBackdrop from "@/components/HeroBackdrop";
import InstallApp from "@/components/InstallApp";
import LightRibbons from "@/components/LightRibbons";
import Reveal from "@/components/Reveal";
import LoginButton from "@/components/LoginButton";
import Link from "next/link";

export const metadata = { title: "IPL 2027 · CRICSTAR 11" };

// The IPL 2027 landing page: opened from the tournaments front page.
export default async function IplLanding({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const nextPath = next ?? "/";
  return (
    <div className="lp relative min-h-dvh overflow-x-hidden bg-[#03060f] text-ink">
      {/* ------------------------------------------------ top bar */}
      <header className="sticky top-0 z-30 border-b border-white/[.06] bg-[#03060f]/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-1.5">
          <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} aria-label="All tournaments" className="press flex h-8 w-8 items-center justify-center rounded-full text-ink-2 hover:bg-white/[.07] hover:text-ink">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
          </Link>
          <a href="#top" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" className="h-7 w-7 rounded-lg" />
            <span className="font-display text-sm font-extrabold tracking-wide">CRICSTAR <span className="text-gold">11</span></span>
          </a>
          </div>
          <nav className="hidden items-center gap-6 text-xs text-ink-2 sm:flex">
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="#boosters" className="hover:text-ink">Boosters</a>
            <a href="#leagues" className="hover:text-ink">Leagues</a>
            <a href="/rules" className="hover:text-ink">Rules</a>
          </nav>
          <div className="flex items-center gap-3">
            <span className="mono hidden items-center gap-1.5 text-[11px] text-ink-2 md:inline-flex"><span className="dot" /> ipl 2027 · private beta</span>
            <a href="#play" className="rounded-full bg-gold px-3.5 py-1.5 text-xs font-bold text-[#1d1402] shadow-[0_0_24px_-6px_rgba(253,194,55,.8)] hover:brightness-110">Play free</a>
          </div>
        </div>
      </header>

      {/* ------------------------------------------------ hero */}
      <section id="top" className="relative">
        <HeroBackdrop shots={["fireworks", "stadium", "aerial", "crowd-lights", "crowd", "trophy"]} />
        <div className="absolute inset-0 [mask-image:linear-gradient(180deg,transparent,#000_18%,#000_75%,transparent)]">
          <LightRibbons />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 md:grid-cols-[1.05fr_1fr] md:pb-24 md:pt-24">
          <div>
            <p className="mono lp-in inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.03] px-3 py-1 text-[11px] text-ink-2" style={{ animationDelay: ".05s" }}>
              <span className="dot" /> ipl 2027 / 10 teams · one xi
            </p>
            <h1 className="lp-in mt-6 text-[3.4rem] font-semibold leading-[.95] tracking-[-.035em] sm:text-7xl" style={{ animationDelay: ".15s" }}>
              Own the <span className="serif-i text-gold">season.</span>
            </h1>
            <p className="lp-in mt-6 max-w-md text-base leading-relaxed text-ink-2 sm:text-lg" style={{ animationDelay: ".28s" }}>
              Pick one XI for the whole IPL. Spend 120 substitutions wisely, time your boosters, and settle it with your friends in a private league.
            </p>
            <div id="play" className="lp-in mt-2 max-w-sm scroll-mt-24" style={{ animationDelay: ".4s" }}>
              <LoginButton next={nextPath} />
              {error && <p className="mt-3 text-sm text-loss">Sign-in didn&apos;t complete. Please try again.</p>}
              <div className="mt-3 flex items-center gap-3"><InstallApp compact /></div>
              <p className="mono mt-4 text-[11px] text-muted">free to play · no entry fees · no cash prizes</p>
            </div>
          </div>

          {/* Product preview: a team card */}
          <div className="lp-in relative" style={{ animationDelay: ".3s" }}>
            <div className="lp-panel p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="mono text-[11px] text-ink-2">my team · match 14 · CSK vs MI</p>
                <span className="mono rounded-full bg-win/15 px-2 py-0.5 text-[10px] text-win">● saved</span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[["Subs left", "104", "/120", 87], ["Credits", "99.5", "/100", 99], ["Boosters", "9", "/11", 82]].map(([k, v, of, pct]) => (
                  <div key={k as string} className="rounded-xl border border-white/[.07] bg-white/[.02] p-2.5">
                    <p className="mono text-[10px] text-muted">{k}</p>
                    <p className="text-xl font-semibold tracking-tight">{v}<span className="text-xs text-muted">{of}</span></p>
                    <div className="mt-1.5 h-1 rounded-full bg-white/10"><div className="h-1 rounded-full bg-gold" style={{ width: `${pct}%` }} /></div>
                  </div>
                ))}
              </div>
              <ul className="mt-4 divide-y divide-white/[.06]">
                {[["WK", "Keeper · CSK", "C", "#fdc237"], ["BAT", "Opener · MI", "VC", "#2de2ff"], ["AR", "All-rounder · CSK", "", ""], ["BOWL", "Pacer · MI", "", ""]].map(([r, d, tag, c], i) => (
                  <li key={i} className="flex items-center gap-3 py-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[.06] text-[10px] font-bold text-ink-2 ring-1 ring-white/10">{r}</span>
                    <span className="flex-1">
                      <span className="block h-2 w-28 rounded-full bg-white/15" />
                      <span className="mono mt-1.5 block text-[10px] text-muted">{d}</span>
                    </span>
                    {tag && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold text-[#03060f]" style={{ background: c }}>{tag}</span>}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-gold/30 bg-gold/[.07] px-3 py-2.5">
                <span className="flex items-center gap-2 text-sm"><BoosterIcon power="triple_captain" /> Triple Captain <span className="serif-i text-gold">armed</span></span>
                <span className="mono text-[10px] text-ink-2">next match only</span>
              </div>
            </div>
            <div className="lp-float absolute -right-3 -top-7 hidden rounded-2xl border border-white/10 bg-[#0a1226]/90 px-4 py-3 shadow-2xl backdrop-blur sm:block">
              <p className="mono text-[10px] text-muted">league rank</p>
              <p className="text-2xl font-semibold">#2 <span className="text-sm text-win">▲3</span></p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ numbers */}
      <section id="how" className="relative mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <Reveal>
          <p className="mono text-[11px] text-ink-2">● how it works</p>
          <h2 className="mt-3 max-w-2xl text-4xl font-semibold leading-tight tracking-[-.03em] sm:text-5xl">
            One team. <span className="serif-i text-cyan">Every</span> matchday a decision.
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/[.07] bg-white/[.07] sm:grid-cols-3">
          {[
            { n: "1", label: "team for the season", text: "Build your XI with 100 credits. It carries from match to match; only players in that day's game score.", bar: 1, of: 1 },
            { n: "120", label: "league-stage substitutions", text: "Net changes at each deadline. Whatever you don't use carries into the playoffs, plus 10 more.", bar: 104, of: 120 },
            { n: "11", label: "boosters, once each", text: "Double Power, Triple Captain, Wild Card, Free Hit, the Secret 12TH MAN and six more.", bar: 11, of: 11, segs: true },
          ].map((s, i) => (
            <Reveal key={s.n} delay={i * 90} className="bg-[#050a18] p-6">
              <p className="text-6xl font-semibold tracking-[-.04em]">{s.n}</p>
              <p className="mono mt-2 text-[11px] text-cyan">{s.label}</p>
              {s.segs ? (
                <div className="mt-4 flex gap-1">{Array.from({ length: 11 }).map((_, k) => <span key={k} className="h-2 flex-1 rounded-sm bg-gold/80" />)}</div>
              ) : (
                <div className="mt-4 h-1.5 rounded-full bg-white/10"><div className="h-1.5 rounded-full bg-gradient-to-r from-cyan to-gold" style={{ width: `${(s.bar / s.of) * 100}%` }} /></div>
              )}
              <p className="mt-4 text-sm leading-relaxed text-ink-2">{s.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ boosters */}
      <section id="boosters" className="relative scroll-mt-20 py-20">
        <div className="absolute inset-0 opacity-60 [mask-image:linear-gradient(180deg,transparent,#000_30%,#000_70%,transparent)]"><LightRibbons /></div>
        <div className="relative mx-auto max-w-6xl px-5">
          <Reveal>
            <p className="mono text-[11px] text-ink-2">● boosters</p>
            <h2 className="mt-3 max-w-2xl text-4xl font-semibold leading-tight tracking-[-.03em] sm:text-5xl">
              Most of fantasy is <span className="serif-i text-gold">timing.</span>
            </h2>
            <p className="mt-4 max-w-lg text-ink-2">Eleven boosters, each usable once. Play one before a deadline and, once the match locks, your whole league sees your team glow in its colours.</p>
          </Reveal>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { k: "triple_captain" as const, name: "Triple Captain", text: "Your captain scores 3x instead of 2x." },
              { k: "foreign_2x" as const, name: "Overseas 2X", text: "Every overseas player in your XI doubles." },
              { k: "wild_card" as const, name: "Wild Card", text: "Rebuild for free before one deadline. The new team stays." },
              { k: "twelfth_man" as const, name: "Secret 12TH MAN", text: "One hidden extra player at 2x. Revealed after the match." },
            ].map((b, i) => (
              <Reveal key={b.k} delay={i * 90}>
                <div className={`card boost theme-${b.k} h-full p-5`}>
                  <BoosterIcon power={b.k} tile size={56} />
                  <p className="mt-3 font-semibold text-white">{b.name}</p>
                  <p className="mt-1 text-sm text-white/75">{b.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-6">
            <a href="/rules#boosters" className="mono text-[11px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">+ 7 more: double power · indian 2x · wk 2x · batter 2x · all-rounder 2x · bowler 2x · free hit →</a>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------ leagues */}
      <section id="leagues" className="relative mx-auto grid max-w-6xl scroll-mt-20 items-center gap-12 px-5 py-20 md:grid-cols-2">
        <Reveal>
          <p className="mono text-[11px] text-ink-2">● private leagues</p>
          <h2 className="mt-3 text-4xl font-semibold leading-tight tracking-[-.03em] sm:text-5xl">
            Bragging rights, <span className="serif-i text-cyan">settled.</span>
          </h2>
          <p className="mt-4 max-w-md text-ink-2">
            Start a league, share a six-letter code on WhatsApp, and watch the table move after every first innings and every final ball. After the lock, see exactly who picked whom.
          </p>
        </Reveal>
        <Reveal delay={120}>
          <div className="lp-panel p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <p className="mono text-[11px] text-ink-2">salt lake strikers · 8 members</p>
              <span className="mono rounded-md border border-gold/40 px-2 py-0.5 text-[11px] tracking-[.25em] text-gold">K7M2QX</span>
            </div>
            <ol className="mt-4 space-y-1">
              {[[1, 1243.5, 2], [2, 1219, 1], [3, 1188.5, -2], [4, 1102, 0], [5, 1067.5, -1]].map(([rk, pts, mv]) => (
                <li key={rk} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${rk === 2 ? "bg-cyan/[.07] ring-1 ring-cyan/25" : ""}`}>
                  <span className="w-5 text-sm font-semibold text-ink-2">{rk}</span>
                  <span className="h-7 w-7 rounded-full bg-white/[.08]" />
                  <span className="flex-1"><span className="block h-2 w-24 rounded-full bg-white/15" /></span>
                  <span className={`mono w-8 text-right text-[11px] ${mv > 0 ? "text-win" : mv < 0 ? "text-loss" : "text-muted"}`}>
                    {mv > 0 ? `▲${mv}` : mv < 0 ? `▼${-mv}` : "–"}
                  </span>
                  <span className="w-16 text-right text-sm font-semibold tabular-nums">{pts.toFixed(1)}</span>
                </li>
              ))}
            </ol>
          </div>
        </Reveal>
      </section>

      {/* ------------------------------------------------ final call */}
      <section className="relative overflow-hidden border-t border-white/[.06]">
        <div className="absolute inset-0 opacity-80 [mask-image:linear-gradient(180deg,transparent,#000_40%)]"><LightRibbons /></div>
        <Reveal className="relative mx-auto max-w-3xl px-5 py-24 text-center">
          <h2 className="text-5xl font-semibold leading-[1] tracking-[-.035em] sm:text-6xl">
            Your XI is <span className="serif-i text-gold">waiting.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-md text-ink-2">Free for you and your friends. Sign in with Google and build your team before Match 1, when changes are still unlimited.</p>
          <div className="mx-auto mt-2 max-w-xs"><LoginButton next={nextPath} /></div>
        </Reveal>
      </section>

      <footer className="border-t border-white/[.06]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6">
          <span className="mono text-[11px] text-muted">cricstar 11 · independent fan game · not affiliated with the ipl or bcci</span>
          <span className="flex gap-4 text-xs text-ink-2">
            <a href="/rules" className="hover:text-ink">Rules</a><a href="/about" className="hover:text-ink">About</a>
            <a href="/privacy" className="hover:text-ink">Privacy</a><a href="/terms" className="hover:text-ink">Terms</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
