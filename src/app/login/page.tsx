import InstallApp from "@/components/InstallApp";
import LoginButton from "./LoginButton";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5">
      {/* Floodlight atmosphere */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-cyan/10 blur-3xl" />
        <div className="absolute bottom-[-200px] left-1/2 h-[420px] w-[1200px] -translate-x-1/2 rounded-[50%] border-t border-win/20 bg-gradient-to-b from-win/10 to-transparent" />
      </div>
      <div className="card rise relative w-full max-w-sm p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan">Fantasy cricket</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight">
          CRICSTAR <span className="text-gold">11</span>
        </h1>
        <p className="mt-3 text-sm text-ink-2">One team all season, smart substitutions, 11 boosters. Beat your friends in your private league.</p>
        <LoginButton next={next ?? "/"} />
        {error && <p className="mt-4 text-sm text-loss">Sign-in didn&apos;t complete. Please try again.</p>}
        <div className="mt-5 flex justify-center"><InstallApp compact /></div>
        <p className="mt-6 text-xs text-muted">Free to play. No entry fees or cash prizes.</p>
        <p className="mt-2 text-xs text-muted"><a href="/about" className="underline">About</a> · <a href="/privacy" className="underline">Privacy</a> · <a href="/terms" className="underline">Terms</a></p>
      </div>
    </div>
  );
}
