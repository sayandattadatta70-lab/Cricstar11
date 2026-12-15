import Link from "next/link";

export const metadata = { title: "About · CRICSTAR 11" };

export default function About() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <div className="card rise p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan">About</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight">
          CRICSTAR <span className="text-gold">11</span>
        </h1>
        <p className="mt-4 text-ink-2">
          A free, season-long fantasy cricket game for friends. Build one XI for the whole IPL season, make your
          substitutions count, time your boosters, and battle it out in private leagues.
        </p>
        <ul className="mt-6 grid gap-2 text-sm text-ink-2">
          <li>🏏 One team all season · 120 league-stage substitutions, then 10 more for the playoffs plus any you didn&apos;t use</li>
          <li>⚡ 11 boosters: Double Power, Triple Captain, Overseas 2X, Indian Players 2X, Wicketkeeper 2X, Batter 2X, All-rounder 2X, Bowler 2X, Wild Card, Free Hit and the secret 12TH MAN</li>
          <li>👥 Private leagues with invite codes and a season leaderboard</li>
          <li>🆓 Free to play. No entry fees, no cash prizes.</li>
        </ul>
        <div className="mt-8 rounded-2xl border border-gold/40 bg-gold/[.06] p-5">
          <p className="text-xs uppercase tracking-[0.25em] text-gold">Created by</p>
          <p className="mt-1 font-display text-2xl font-extrabold">Sayan Datta</p>
          <p className="text-sm text-ink-2">Kolkata, India</p>
        </div>
        <p className="mt-6 text-xs text-muted">
          Player photos come from Wikimedia Commons under their own free licences, credited on each card.
          CRICSTAR 11 is an independent fan game and isn&apos;t affiliated with the IPL, BCCI or any franchise.
        </p>
        <p className="mt-3 text-xs text-muted">
          <Link href="/privacy" className="underline">Privacy</Link> · <Link href="/terms" className="underline">Terms</Link>
        </p>
      </div>
    </div>
  );
}
