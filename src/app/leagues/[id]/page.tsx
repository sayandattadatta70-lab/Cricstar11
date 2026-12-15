import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { standings } from "@/lib/leagues";
import { getSessionUser } from "@/lib/supabase/server";
import InviteBox from "./InviteBox";

async function leave(formData: FormData) {
  "use server";
  const { supabase, user } = await getSessionUser();
  if (!user) return;
  await supabase.from("league_members").delete().eq("league_id", String(formData.get("id"))).eq("user_id", user.id);
  redirect("/leagues");
}

const MEDAL = ["text-gold", "text-[#cfd8e6]", "text-[#e0965a]"];

export default async function League({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }>;
}) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const { supabase, user } = await getSessionUser();
  const { data: league } = await supabase.from("leagues").select("id, name, invite_code, owner_id").eq("id", id).maybeSingle();
  if (!league) notFound();
  const rows = await standings(supabase, id);
  const anyPoints = rows.some((r) => r.total_points !== 0);
  const isOwner = league.owner_id === user?.id;

  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <Link href="/leagues" className="text-sm text-ink-2 hover:text-ink">← Leagues</Link>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-grad">{league.name}</h1>
      <p className="mt-1 text-sm text-ink-2">IPL 2027 · {rows.length} member{rows.length === 1 ? "" : "s"}</p>
      {isNew && <p className="mt-3 text-sm text-cyan">League created. Share the code below so your friends can join.</p>}

      <div className="mt-6"><InviteBox code={league.invite_code} name={league.name} /></div>

      <section className="card mt-6 overflow-hidden">
        <header className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="font-display font-bold">Leaderboard</h2>
          <span className="text-xs text-ink-2">Tap anyone to see their matchdays · ▲▼ since the last update</span>
        </header>
        <ol>
          {rows.map((r) => (
            <li key={r.user_id} className="border-b border-line/60 last:border-0">
              <Link href={r.user_id === user?.id ? "/season/me" : `/season/${r.user_id}?l=${id}`}
              className={`press flex items-center gap-4 px-5 py-3 hover:bg-white/[.03] ${r.user_id === user?.id ? "bg-cyan/[.06]" : ""}`}>
              <span className={`num w-7 text-center text-lg ${anyPoints ? MEDAL[r.rank - 1] ?? "text-ink-2" : "text-ink-2"}`}>{anyPoints ? r.rank : "–"}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[.08] font-display text-sm font-bold">
                {r.display_name.slice(0, 1).toUpperCase()}
              </span>
              <span className="flex-1 truncate font-medium">
                {r.display_name}{r.user_id === user?.id && <span className="ml-1.5 text-xs text-cyan">you</span>}
                {r.user_id === league.owner_id && <span className="ml-1.5 text-xs text-gold">★</span>}
              </span>
              {r.movement != null && r.movement !== 0 ? (
                <span className={`rank-move num text-xs ${r.movement > 0 ? "text-win" : "text-loss"}`}
                  aria-label={r.movement > 0 ? `up ${r.movement}` : `down ${-r.movement}`}>
                  {r.movement > 0 ? "▲" : "▼"}{Math.abs(r.movement)}
                </span>
              ) : r.movement === 0 ? <span className="text-xs text-muted" aria-label="no change">–</span> : null}
              <span className="text-right">
                <span className="num block text-lg">{r.total_points.toFixed(1)}</span>
                <span className="block text-[11px] text-ink-2">{r.matches_played} played</span>
              </span>
              <span aria-hidden className="text-ink-2">›</span>
              </Link>
            </li>
          ))}
        </ol>
        {!anyPoints && (
          <p className="border-t border-line px-5 py-4 text-sm text-ink-2">
            Points appear here once the first IPL 2027 match is scored.
          </p>
        )}
      </section>

      {!isOwner && (
        <form action={leave} className="mt-8">
          <input type="hidden" name="id" value={league.id} />
          <button className="btn btn-ghost text-sm text-ink-2">Leave league</button>
        </form>
      )}
    </div>
  );
}
