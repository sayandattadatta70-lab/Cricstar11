import TournamentCard from "@/components/TournamentCard";
import { createClient } from "@/lib/supabase/server";
import type { Tournament } from "@/lib/tournaments";

export default async function Tournaments() {
  const sb = await createClient();
  const { data } = await sb.from("tournaments").select("id, name, format, season, status, starts_on, ends_on").order("sort_order");
  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Tournaments</h1>
      <p className="mt-1 text-sm text-ink-2">Every tournament is its own season: a separate team, substitutions and boosters.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {((data ?? []) as Tournament[]).map((t) => <TournamentCard key={t.id} t={t} />)}
      </div>
    </div>
  );
}
