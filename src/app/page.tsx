import Link from "next/link";
import FixtureCard from "@/components/FixtureCard";
import InstallApp from "@/components/InstallApp";
import { listMatches } from "@/lib/data";
import { myLeagues } from "@/lib/leagues";
import { getSessionUser } from "@/lib/supabase/server";

export default async function Home() {
  const { supabase, profile, user } = await getSessionUser();
  const leagues = user ? await myLeagues(supabase, user.id) : [];
  const upcoming = await listMatches(supabase, "ipl-2027", { upcomingOnly: true, limit: 3 });
  const { data: ms } = await supabase.rpc("my_season", { p_tournament_id: "ipl-2027" });
  const season = ms as { phase: string; current: unknown; subs: Record<string, { limit: number; used: number }> } | null;
  const hasTeam = !!season?.current;
  const subs = season && season.phase !== "pre" ? season.subs[season.phase] : null;

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <p className="text-sm text-ink-2">Welcome back</p>
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-grad">{profile?.display_name ?? "Player"}</h1>

      <section className="card rise mt-6 overflow-hidden p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan">Active tournament</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold">Indian Premier League 2027</h2>
            <p className="mt-1 text-sm text-ink-2">
              {hasTeam
                ? subs ? `Your season team is set · ${subs.limit - subs.used} of ${subs.limit} substitutions left.` : "Your season team is set. Changes are free until Match 1."
                : "Build one team for the whole season. Changes are free until Match 1, then you get 120 substitutions (unused ones carry into the playoffs)."}
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/rules" className="btn btn-ghost">Rules</Link>
            <Link href="/tournaments/ipl-2027" className="btn btn-ghost">Fixtures</Link>
            <Link href="/team" className="btn btn-gold">{hasTeam ? "My Team" : "Build my team"}</Link>
          </div>
        </div>
      </section>

      <InstallApp />

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Your leagues</h2>
          <Link href="/leagues" className="text-sm text-cyan">{leagues.length ? "All leagues" : "Start or join"} →</Link>
        </div>
        {leagues.length === 0 ? (
          <Link href="/leagues" className="card block p-6 text-sm text-ink-2 transition hover:glow-cyan">
            Start a private league and share the code with your friends, or join theirs.
          </Link>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {leagues.slice(0, 4).map((l) => (
              <Link key={l.id} href={`/leagues/${l.id}`} className="card flex items-center justify-between p-4 transition hover:glow-cyan">
                <span className="font-display font-bold">{l.name}</span>
                <span className="text-xs text-ink-2">{l.member_count} members</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Upcoming matches</h2>
          <Link href="/tournaments" className="text-xs text-ink-2 hover:text-ink">All tournaments →</Link>
        </div>
        {upcoming.length === 0 ? (
          <div className="card p-6 text-sm text-ink-2">
            No fixtures yet. The IPL 2027 schedule will be added once it&apos;s officially announced.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {upcoming.map((m) => <FixtureCard key={m.id} match={m}  />)}
          </div>
        )}
      </section>
    </div>
  );
}
