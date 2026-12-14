import Link from "next/link";
import FixtureCard from "@/components/FixtureCard";
import { listMatches } from "@/lib/data";
import { getSessionUser } from "@/lib/supabase/server";

export default async function Home() {
  const { supabase, profile } = await getSessionUser();
  const upcoming = await listMatches(supabase, "ipl-2027", { upcomingOnly: true, limit: 3 });
  const { data: teams } = await supabase.from("fantasy_teams").select("match_id");
  const mine = new Set((teams ?? []).map((t) => t.match_id as string));

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <p className="text-sm text-ink-2">Welcome back</p>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{profile?.display_name ?? "Player"}</h1>

      <section className="card rise mt-6 overflow-hidden p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan">Active tournament</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold">Indian Premier League 2027</h2>
            <p className="mt-1 text-sm text-ink-2">Squads open after the auction. Fixtures appear here as soon as they&apos;re added.</p>
          </div>
          <Link href="/tournaments/ipl-2027" className="btn btn-gold">View fixtures</Link>
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Upcoming matches</h2>
          <span className="text-xs text-ink-2">{mine.size} team{mine.size === 1 ? "" : "s"} saved</span>
        </div>
        {upcoming.length === 0 ? (
          <div className="card p-6 text-sm text-ink-2">
            No fixtures yet. The IPL 2027 schedule will be added once it&apos;s officially announced.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {upcoming.map((m) => <FixtureCard key={m.id} match={m} hasTeam={mine.has(m.id)} />)}
          </div>
        )}
      </section>
    </div>
  );
}
