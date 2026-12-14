import { notFound } from "next/navigation";
import PlayerAvatar from "@/components/PlayerAvatar";
import { getPool } from "@/lib/data";
import { ROLE_LABEL } from "@/lib/rules";
import { createClient } from "@/lib/supabase/server";

export default async function Squads({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const { data: franchises } = await sb.from("franchises").select("id, code, name, primary_color").eq("tournament_id", id).order("code");
  if (!franchises?.length) notFound();
  const pool = await getPool(sb, id, franchises.map((f) => f.id));

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Squads & credits</h1>
      <p className="mt-2 text-sm text-ink-2">
        {pool.length} players · {pool.filter((p) => p.isOverseas).length} overseas. Credits are provisional and roles are still being verified.
      </p>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {franchises.map((f) => {
          const squad = pool.filter((p) => p.franchiseCode === f.code);
          return (
            <section key={f.id} className="card p-4">
              <header className="mb-3 flex items-center justify-between">
                <h2 className="font-display font-bold"><span style={{ color: f.primary_color ?? undefined }}>■</span> {f.name}</h2>
                <span className="text-xs text-ink-2">{squad.length} players · {squad.filter((p) => p.isOverseas).length} overseas</span>
              </header>
              <ul className="divide-y divide-line/60">
                {squad.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2">
                    <PlayerAvatar name={p.name} color={p.franchiseColor} size={32} />
                    <span className="flex-1 truncate text-sm">{p.name}{p.isOverseas && <span className="ml-1.5 text-[10px] text-cyan">✈ OS</span>}</span>
                    <span className="text-xs text-ink-2">{ROLE_LABEL[p.role]}</span>
                    <span className="num w-10 text-right text-sm text-gold">{p.credits.toFixed(1)}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
