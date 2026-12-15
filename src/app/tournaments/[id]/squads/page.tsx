import Link from "next/link";
import { notFound } from "next/navigation";
import FaceCard from "@/components/FaceCard";
import { getPool } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function Squads({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ team?: string }>;
}) {
  const { id } = await params;
  const { team } = await searchParams;
  const sb = await createClient();
  const { data: franchises } = await sb.from("franchises").select("id, code, name, primary_color").eq("tournament_id", id).order("code");
  if (!franchises?.length) notFound();
  const pool = await getPool(sb, id, franchises.map((f) => f.id));
  const current = franchises.find((f) => f.code === team?.toUpperCase()) ?? franchises[0];
  const squad = pool.filter((p) => p.franchiseCode === current.code);
  const withPhoto = pool.filter((p) => p.photo).length;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-grad">Squads & credits</h1>
      <p className="mt-2 text-sm text-ink-2">
        {pool.length} players · {pool.filter((p) => p.isOverseas).length} overseas · {withPhoto} with photos.
        Credits are provisional until the auction squads are in.
      </p>
      <nav className="mt-5 flex gap-2 overflow-x-auto pb-1" aria-label="Teams">
        {franchises.map((f) => (
          <Link key={f.id} href={`?team=${f.code}`} scroll={false} className="chip"
            data-on={f.id === current.id} style={f.id === current.id ? { borderColor: f.primary_color ?? undefined } : undefined}>
            {f.code}
          </Link>
        ))}
      </nav>
      <header className="mb-4 mt-6 flex items-baseline justify-between">
        <h2 className="font-display text-xl font-bold">
          <span style={{ color: current.primary_color ?? undefined }}>■</span> {current.name}
        </h2>
        <span className="text-xs text-ink-2">{squad.length} players · {squad.filter((p) => p.isOverseas).length} overseas</span>
      </header>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {squad.map((p) => <FaceCard key={p.id} p={p} />)}
      </div>
      <p className="mt-8 text-xs text-muted">
        Photos come from Wikimedia Commons under their own free licences; tap a credit to see the original.
        Players without a free photo show their initials until an admin uploads one.
      </p>
    </div>
  );
}
