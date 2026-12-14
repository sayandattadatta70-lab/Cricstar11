import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { formatStart, listMatches } from "@/lib/data";
import { getSessionUser } from "@/lib/supabase/server";

const T = "ipl-2027";

async function requireAdmin() {
  const ctx = await getSessionUser();
  if (!ctx.profile?.is_admin) throw new Error("Admins only");
  return ctx;
}

async function createMatch(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const team1 = String(formData.get("team1"));
  const team2 = String(formData.get("team2"));
  const local = String(formData.get("start")); // "2027-03-20T19:30" entered in IST
  if (!team1 || !team2 || team1 === team2 || !local) return;
  const { error } = await supabase.from("matches").insert({
    tournament_id: T,
    match_number: formData.get("number") ? Number(formData.get("number")) : null,
    team1_id: team1,
    team2_id: team2,
    venue: String(formData.get("venue") ?? "").trim() || null,
    scheduled_start: new Date(`${local}:00+05:30`).toISOString(),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

async function setStatus(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("matches").update({ status: String(formData.get("status")) }).eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export default async function Admin() {
  const { supabase, profile } = await getSessionUser();
  if (!profile?.is_admin) notFound();
  const { data: franchises } = await supabase.from("franchises").select("id, code, name").eq("tournament_id", T).order("code");
  const matches = await listMatches(supabase, T);
  const field = "rounded-xl border border-line bg-bg-2 px-3 py-2 text-sm outline-none focus:border-cyan";

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Admin · Fixtures</h1>
      <p className="mt-2 text-sm text-ink-2">Add only officially announced fixtures. Every change is written to the audit log.</p>

      <form action={createMatch} className="card mt-6 grid gap-3 p-5 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">Team 1
          <select name="team1" required className={field}>{franchises?.map((f) => <option key={f.id} value={f.id}>{f.code} · {f.name}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-sm">Team 2
          <select name="team2" required className={field} defaultValue={franchises?.[1]?.id}>{franchises?.map((f) => <option key={f.id} value={f.id}>{f.code} · {f.name}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-sm">Scheduled start (IST)
          <input type="datetime-local" name="start" required className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Match number
          <input type="number" name="number" min={1} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">Venue
          <input name="venue" className={field} placeholder="As officially announced" />
        </label>
        <button className="btn btn-gold sm:col-span-2">Add fixture</button>
      </form>

      <div className="mt-8 flex flex-col gap-2">
        {matches.map((m) => (
          <div key={m.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{m.match_number ? `#${m.match_number} · ` : ""}{m.team1.code} vs {m.team2.code}</p>
              <p className="text-xs text-ink-2">{formatStart(m.scheduled_start)}{m.venue ? ` · ${m.venue}` : ""}</p>
            </div>
            <form action={setStatus} className="flex items-center gap-2">
              <input type="hidden" name="id" value={m.id} />
              <select name="status" defaultValue={m.status} className={field}>
                {["upcoming", "live", "completed", "abandoned"].map((s) => <option key={s}>{s}</option>)}
              </select>
              <button className="btn btn-ghost text-sm">Update</button>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
