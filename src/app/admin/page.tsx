import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { formatStart, listMatches, STAGE_LABEL, type Stage } from "@/lib/data";
import { getSessionUser } from "@/lib/supabase/server";
import CutoutTool, { type CutoutPlayer } from "./CutoutTool";
import PhotoUploader, { type AdminPlayer } from "./PhotoUploader";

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
    stage: String(formData.get("stage") ?? "league"),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

async function setStatus(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("matches")
    .update({ status: String(formData.get("status")), stage: String(formData.get("stage")) })
    .eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

async function snapshot(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("take_points_snapshot", {
    p_match_id: String(formData.get("id")), p_checkpoint: String(formData.get("checkpoint")),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export default async function Admin() {
  const { supabase, profile } = await getSessionUser();
  if (!profile?.is_admin) notFound();
  const { data: franchises } = await supabase.from("franchises").select("id, code, name").eq("tournament_id", T).order("code");
  const matches = await listMatches(supabase, T);
  const field = "input text-sm";
  const { data: tp } = await supabase.from("tournament_players")
    .select("franchise:franchises(code, primary_color), player:players(id, display_name, image_path, image_verified)")
    .eq("tournament_id", T);
  type Row = { franchise: { code: string; primary_color: string | null };
    player: { id: string; display_name: string; image_path: string | null; image_verified: boolean } };
  const { data: originals } = await supabase.from("players")
    .select("id, display_name, image_original_url, image_license, image_path")
    .not("image_original_url", "is", null).order("display_name");
  const cutoutPlayers: CutoutPlayer[] = (originals ?? []).map((p) => ({
    id: p.id, name: p.display_name, original: p.image_original_url!, license: p.image_license,
    done: String(p.image_path ?? "").includes("/player-photos/cutouts/"),
  }));
  const photoPlayers: AdminPlayer[] = ((tp ?? []) as unknown as Row[]).map((r) => ({
    id: r.player.id, name: r.player.display_name, code: r.franchise.code, color: r.franchise.primary_color,
    photo: r.player.image_path, verified: r.player.image_verified,
  })).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Admin</h1>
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
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">Stage (powers work in league matches only)
          <select name="stage" defaultValue="league" className={field}>
            {(Object.keys(STAGE_LABEL) as Stage[]).map((st) => <option key={st} value={st}>{STAGE_LABEL[st]}</option>)}
          </select>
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
              <p className="font-semibold">{m.match_number ? `#${m.match_number} · ` : ""}{m.team1.code} vs {m.team2.code}{m.stage !== "league" ? ` · ${STAGE_LABEL[m.stage]}` : ""}</p>
              <p className="text-xs text-ink-2">{formatStart(m.scheduled_start)}{m.venue ? ` · ${m.venue}` : ""}</p>
            </div>
            <form action={setStatus} className="flex items-center gap-2">
              <input type="hidden" name="id" value={m.id} />
              <select name="stage" defaultValue={m.stage} className={field} aria-label="Stage">
                {(Object.keys(STAGE_LABEL) as Stage[]).map((st) => <option key={st} value={st}>{STAGE_LABEL[st]}</option>)}
              </select>
              <select name="status" defaultValue={m.status} className={field}>
                {["upcoming", "live", "completed", "abandoned"].map((s) => <option key={s}>{s}</option>)}
              </select>
              <button className="btn btn-ghost text-sm">Update</button>
            </form>
            {m.status !== "upcoming" && (
              <div className="flex w-full gap-2 sm:w-auto">
                {(["innings_1", "final"] as const).map((cp) => (
                  <form key={cp} action={snapshot}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="checkpoint" value={cp} />
                    <button className="btn btn-cyan text-xs" title="Saves everyone's season total for the rank arrows">
                      Ranks: {cp === "innings_1" ? "after 1st innings" : "match end"}
                    </button>
                  </form>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <PhotoUploader players={photoPlayers} />
      <CutoutTool players={cutoutPlayers} />
    </div>
  );
}
