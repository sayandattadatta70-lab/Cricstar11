import Link from "next/link";
import FixtureCard from "@/components/FixtureCard";
import InstallApp from "@/components/InstallApp";
import TournamentCard from "@/components/TournamentCard";
import { listMatches } from "@/lib/data";
import { myLeagues } from "@/lib/leagues";
import { getSessionUser } from "@/lib/supabase/server";
import { isPlayable, type Tournament } from "@/lib/tournaments";

export default async function Home() {
  const { supabase, profile, user } = await getSessionUser();
  const { data: tData } = await supabase.from("tournaments").select("id, name, format, season, status, starts_on, ends_on").order("sort_order");
  const tournaments = (tData ?? []) as Tournament[];
  // The featured tournament: a live one first, otherwise the first one open for team building.
  const featured = tournaments.find((t) => t.status === "active") ?? tournaments.find(isPlayable) ?? null;
  const fid = featured?.id ?? "ipl-2027";

  // Everything else in parallel: one round trip's worth of waiting instead of four.
  const [leagues, upcoming, msRes] = await Promise.all([
    user ? myLeagues(supabase, user.id) : Promise.resolve([]),
    listMatches(supabase, fid, { upcomingOnly: true, limit: 3 }),
    supabase.rpc("my_season", { p_tournament_id: fid }),
  ]);
  const season = msRes.data as { phase: string; current: unknown; subs: Record<string, { limit: number; used: number }> } | null;
  const hasTeam = !!season?.current;
  const subs = season && season.phase !== "pre" ? season.subs[season.phase] : null;

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <p className="text-sm text-ink-2">Welcome back</p>
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-grad">{profile?.display_name ?? "Player"}</h1>

      {featured && (
        <section className="card rise mt-6 overflow-hidden p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan">{featured.status === "active" ? "Live now" : "Featured tournament"}</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-extrabold">{featured.name}</h2>
              <p className="mt-1 text-sm text-ink-2">
                {hasTeam
                  ? subs ? `Your season team is set · ${subs.limit - subs.used} of ${subs.limit} substitutions left.` : "Your season team is set. Changes are free until Match 1."
                  : "Build one team for the whole season. Changes are free until Match 1, then you get 120 substitutions (unused ones carry into the playoffs)."}
              </p>
            </div>
            <div className="flex gap-2">
              <Link href="/rules" className="btn btn-ghost press">Rules</Link>
              <Link href={`/tournaments/${featured.id}`} className="btn btn-ghost press">Fixtures</Link>
              <Link href="/team" className="btn btn-gold press">{hasTeam ? "My Team" : "Build my team"}</Link>
            </div>
          </div>
        </section>
      )}

      <InstallApp />

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Tournaments</h2>
          <Link href="/tournaments" className="text-sm text-cyan press">See all →</Link>
        </div>
        <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          {tournaments.map((t) => (
            <div key={t.id} className="w-[72%] shrink-0 snap-start sm:w-auto"><TournamentCard t={t} compact /></div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Your leagues</h2>
          <Link href="/leagues" className="text-sm text-cyan press">{leagues.length ? "All leagues" : "Start or join"} →</Link>
        </div>
        {leagues.length === 0 ? (
          <Link href="/leagues" className="card press block p-6 text-sm text-ink-2">
            Start a private league and share the code with your friends, or join theirs.
          </Link>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {leagues.slice(0, 4).map((l) => (
              <Link key={l.id} href={`/leagues/${l.id}`} className="card press flex items-center justify-between p-4">
                <span className="font-display font-bold">{l.name}</span>
                <span className="text-xs text-ink-2">{l.member_count} members</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Upcoming matches{featured ? ` · ${featured.name.replace(/ \d{4}$/, "")}` : ""}</h2>
        </div>
        {upcoming.length === 0 ? (
          <div className="card p-6 text-sm text-ink-2">
            No fixtures yet. The schedule will be added once it&apos;s officially announced.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {upcoming.map((m) => <FixtureCard key={m.id} match={m} />)}
          </div>
        )}
      </section>
    </div>
  );
}
