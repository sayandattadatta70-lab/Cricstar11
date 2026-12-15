import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { friendly } from "@/lib/leagues";
import { getSessionUser } from "@/lib/supabase/server";

async function join(formData: FormData) {
  "use server";
  const { supabase } = await getSessionUser();
  const code = String(formData.get("code"));
  const { data, error } = await supabase.rpc("join_league", { p_code: code });
  if (error) redirect(`/join/${encodeURIComponent(code)}?error=${encodeURIComponent(friendly(error.message))}`);
  revalidatePath("/", "layout");
  redirect(`/leagues/${data}`);
}

export default async function Join({ params, searchParams }: {
  params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { code } = await params;
  const { error } = await searchParams;
  const { supabase } = await getSessionUser();
  const { data } = await supabase.rpc("preview_league", { p_code: decodeURIComponent(code) });
  const league = (data ?? [])[0] as { id: string; name: string; tournament_name: string; member_count: number } | undefined;

  return (
    <div className="mx-auto flex max-w-md flex-col px-5 py-16">
      <div className="card rise p-8 text-center">
        {league ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan">You&apos;re invited</p>
            <h1 className="mt-3 font-display text-3xl font-extrabold">{league.name}</h1>
            <p className="mt-2 text-sm text-ink-2">{league.tournament_name} · {league.member_count} member{Number(league.member_count) === 1 ? "" : "s"}</p>
            <form action={join} className="mt-6">
              <input type="hidden" name="code" value={decodeURIComponent(code)} />
              <button className="btn btn-gold w-full">Join league</button>
            </form>
            {error && <p className="mt-3 text-sm text-loss">{error}</p>}
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-extrabold">No league with that code</h1>
            <p className="mt-2 text-sm text-ink-2">Check the 6 letters with whoever sent it. Codes don&apos;t use 0, O, 1, I or L.</p>
            <Link href="/leagues" className="btn btn-ghost mt-6">Back to leagues</Link>
          </>
        )}
      </div>
    </div>
  );
}
