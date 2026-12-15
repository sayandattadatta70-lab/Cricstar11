import CricketScene from "@/components/CricketScene";
import InstallApp from "@/components/InstallApp";
import LoginButton from "./LoginButton";

const BOOSTERS = ["⚡ Double Power", "👑 Triple Captain", "✈️ Overseas 2X", "Indian Players 2X", "🧤 Wicketkeeper 2X",
  "🏏 Batter 2X", "🔄 All-rounder 2X", "🎯 Bowler 2X", "🃏 Wild Card", "🎁 Free Hit", "🤫 Secret 12TH MAN"];

const FEATURES = [
  { icon: "🏏", title: "One XI, whole season", text: "Build your dream team once and manage it like a franchise owner." },
  { icon: "🔁", title: "120 substitutions", text: "Plan your moves. Unused subs carry into the playoffs, plus 10 more." },
  { icon: "⚡", title: "11 boosters", text: "From Triple Captain to the Secret 12TH MAN. Timing is everything." },
  { icon: "🏆", title: "Private leagues", text: "Invite your friends with a code, then watch the ranks climb ▲ and fall ▼ live." },
];

// The landing page: what everyone sees before signing in.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <div className="landing relative min-h-dvh overflow-hidden">
      {/* Sweeping floodlight beams */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="beam beam-l" />
        <div className="beam beam-r" />
        <div className="absolute -top-40 left-1/2 h-[520px] w-[1100px] -translate-x-1/2 rounded-full bg-cyan/10 blur-3xl" />
      </div>

      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pb-10 pt-10 md:grid-cols-[1fr_1.15fr] md:pt-16">
        <div className="text-center md:text-left">
          <p className="reveal inline-flex items-center gap-2 rounded-full border border-cyan/30 bg-cyan/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.25em] text-cyan" style={{ animationDelay: ".05s" }}>
            <span className="live-dot" /> IPL 2027 · Season-long fantasy
          </p>
          <h1 className="reveal hero-title mt-5" style={{ animationDelay: ".15s" }}>
            <span className="block text-white">CRICSTAR</span>
            <span className="hero-11">11</span>
          </h1>
          <p className="reveal mx-auto mt-4 max-w-md text-base text-ink-2 md:mx-0 md:text-lg" style={{ animationDelay: ".3s" }}>
            One team all season. Smart substitutions. Eleven boosters. <span className="text-ink">Out-think your friends</span> in your own private league.
          </p>
          <div className="reveal mx-auto max-w-sm md:mx-0" style={{ animationDelay: ".45s" }}>
            <LoginButton next={next ?? "/"} />
            {error && <p className="mt-4 text-sm text-loss">Sign-in didn&apos;t complete. Please try again.</p>}
            <div className="mt-4 flex justify-center md:justify-start"><InstallApp compact /></div>
            <p className="mt-4 text-xs text-muted">Free to play · No entry fees · No cash prizes</p>
          </div>
        </div>
        <div className="reveal" style={{ animationDelay: ".25s" }}>
          <CricketScene />
        </div>
      </div>

      {/* Booster ticker */}
      <div className="ticker relative border-y border-white/10 bg-white/[.03] py-3 backdrop-blur" aria-label="Boosters">
        <div className="ticker-track">
          {[...BOOSTERS, ...BOOSTERS].map((b, i) => (
            <span key={i} className="mx-6 whitespace-nowrap font-hero text-lg font-extrabold uppercase tracking-wider text-white/80">{b}<span className="ml-12 text-gold">✦</span></span>
          ))}
        </div>
      </div>

      <div className="relative mx-auto grid max-w-6xl gap-4 px-5 py-12 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f, i) => (
          <div key={f.title} className="card reveal p-5 transition hover:-translate-y-1 hover:glow-cyan" style={{ animationDelay: `${.55 + i * .1}s` }}>
            <span className="text-3xl" aria-hidden>{f.icon}</span>
            <h2 className="mt-3 font-hero text-2xl font-extrabold uppercase tracking-wide">{f.title}</h2>
            <p className="mt-1 text-sm text-ink-2">{f.text}</p>
          </div>
        ))}
      </div>

      <footer className="relative pb-10 text-center text-xs text-muted">
        <a href="/rules" className="underline">Rules</a> · <a href="/about" className="underline">About</a> · <a href="/privacy" className="underline">Privacy</a> · <a href="/terms" className="underline">Terms</a>
      </footer>
    </div>
  );
}
