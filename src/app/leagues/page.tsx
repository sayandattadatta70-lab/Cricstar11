import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { friendly, myLeagues } from "@/lib/leagues";
import { getSessionUser } from "@/lib/supabase/server";

async function create(formData: FormData) {
  "use server";
  const { supabase } = await getSessionUser();
  const { data, error } = await supabase.rpc("create_league", { p_tournament_id: "ipl-2027", p_name: String(formData.get("name") ?? "") });
  if (error) redirect(`/leagues?error=${encodeURIComponent(friendly(error.message))}`);
  revalidatePath("/", "layout");
  redirect(`/leagues/${data}?new=1`);
}

async function join(formData: FormData) {
  "use server";
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  redirect(`/join/${encodeURIComponent(code)}`);
}

export default async function Leagues({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, user } = await getSessionUser();
  const leagues = user ? await myLeagues(supabase, user.id) : [];

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-grad">Private leagues</h1>
      <p className="mt-2 text-sm text-ink-2">Play against your friends for the whole IPL 2027 season. Points add up match by match.</p>
      {error && <p className="card mt-4 border-loss/40 p-3 text-sm text-loss" role="alert">{error}</p>}

      <section className="mt-6 grid gap-3">
        {leagues.length === 0 && (
          <div className="card p-6 text-sm text-ink-2">You&apos;re not in a league yet. Start one and share the code, or join with a friend&apos;s code.</div>
        )}
        {leagues.map((l) => (
          <Link key={l.id} href={`/leagues/${l.id}`} className="card rise flex items-center justify-between gap-4 p-5 transition hover:glow-cyan">
            <div>
              <p className="font-display text-lg font-bold">{l.name}</p>
              <p className="text-xs text-ink-2">{l.member_count} member{l.member_count === 1 ? "" : "s"}{l.owner_id === user?.id ? " · You run this league" : ""}</p>
            </div>
            <span className="text-cyan" aria-hidden>→</span>
          </Link>
        ))}
      </section>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <form action={create} className="card flex flex-col gap-3 p-5">
          <h2 className="font-display text-lg font-bold">Start a league</h2>
          <input name="name" required minLength={3} maxLength={40} className="input" placeholder="e.g. Salt Lake Strikers" />
          <button className="btn btn-gold">Create league</button>
        </form>
        <form action={join} className="card flex flex-col gap-3 p-5">
          <h2 className="font-display text-lg font-bold">Join with a code</h2>
          <input name="code" required minLength={6} maxLength={6} autoCapitalize="characters" autoComplete="off"
            className="input font-display text-lg uppercase tracking-[0.35em]" placeholder="ABC123" />
          <button className="btn btn-cyan">Find league</button>
        </form>
      </div>
    </div>
  );
}
