import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/supabase/server";
import { POWER_BLURB, POWER_LABEL, type Power } from "@/lib/powers";

async function rename(formData: FormData) {
  "use server";
  const name = String(formData.get("display_name") ?? "").trim().slice(0, 40);
  if (!name) return;
  const { supabase, user } = await getSessionUser();
  if (!user) return;
  await supabase.from("profiles").update({ display_name: name }).eq("id", user.id);
  revalidatePath("/", "layout");
}

export default async function Profile() {
  const { profile, supabase } = await getSessionUser();
  const { data: powers } = await supabase.rpc("my_powers", { p_tournament_id: "ipl-2027" });
  const rows = (powers ?? []) as { power: Power; allowed: number; used: number }[];
  return (
    <div className="mx-auto max-w-xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Profile</h1>
      <div className="card mt-6 p-6">
        <p className="text-sm text-ink-2">Signed in with Google as</p>
        <p className="font-semibold">{profile?.email}</p>
        <form action={rename} className="mt-6 flex flex-col gap-2">
          <label htmlFor="dn" className="text-sm text-ink-2">Display name (shown on leaderboards)</label>
          <div className="flex gap-2">
            <input id="dn" name="display_name" defaultValue={profile?.display_name ?? ""} maxLength={40} required
              className="flex-1 input" />
            <button className="btn btn-gold">Save</button>
          </div>
        </form>
        <h2 className="mt-8 font-display text-lg font-bold">IPL 2027 Super Powers</h2>
        <p className="text-xs text-ink-2">Once each per season, league matches only. Turn one on when you save a team.</p>
        <ul className="mt-3 grid gap-2">
          {rows.map((r) => {
            const left = Math.max(0, r.allowed - r.used);
            return (
              <li key={r.power} className={`flex items-center gap-3 rounded-xl border border-line p-3 ${left ? "" : "opacity-50"}`}>
                <span className="text-xl" aria-hidden>{r.power === "twelfth_man" ? "🤫" : "⚡"}</span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold">{POWER_LABEL[r.power]}</span>
                  <span className="block text-xs text-ink-2">{POWER_BLURB[r.power]}</span>
                </span>
                <span className={`num ${left ? "text-gold" : "text-ink-2"}`}>{left ? "Ready" : "Used"}</span>
              </li>
            );
          })}
        </ul>
        <form action="/auth/signout" method="post" className="mt-8">
          <button className="btn btn-ghost w-full">Sign out</button>
        </form>
      </div>
    </div>
  );
}
