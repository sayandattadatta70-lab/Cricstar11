import Link from "next/link";
import { notFound } from "next/navigation";
import FixtureCard from "@/components/FixtureCard";
import { listMatches } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const { data: t } = await sb.from("tournaments").select("id, name, status").eq("id", id).maybeSingle();
  if (!t || t.status === "coming_soon") notFound();
  const matches = await listMatches(sb, id);

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan">Fixtures</p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{t.name}</h1>
        </div>
        <div className="flex gap-2">
          <Link href={`/tournaments/${id}/squads`} className="btn btn-ghost text-sm">Squads & credits</Link>
          <Link href="/team" className="btn btn-gold text-sm">My Team</Link>
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-3">
        {matches.length === 0 ? (
          <div className="card p-6 text-sm text-ink-2">No fixtures yet. They&apos;ll appear here once the official schedule is out.</div>
        ) : matches.map((m) => <FixtureCard key={m.id} match={m} />)}
      </div>
    </div>
  );
}
