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

// ------------------------------------------------------------------ scoring engine controls
async function callEngine(body: Record<string, string>) {
  const { supabase } = await requireAdmin();
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/score-tick`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session?.access_token ?? ""}`, apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Engine: ${res.status} ${await res.text()}`);
}

async function linkSeries(formData: FormData) {
  "use server";
  const series = String(formData.get("series") ?? "").trim();
  if (series) await callEngine({ action: "link", series_id: series });
  revalidatePath("/admin");
}

async function setMatchEngine(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const ext = String(formData.get("external_id") ?? "").trim() || null;
  const potm = String(formData.get("potm") ?? "") || null;
  const { error } = await supabase.from("matches").update({ external_id: ext, potm_player_id: potm }).eq("id", id);
  if (error) throw new Error(error.message);
  await callEngine({ action: "rescore", match_id: id });
  revalidatePath("/", "layout");
}

async function setLineup(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const xi = formData.getAll("xi").map(String);
  const subs = formData.getAll("sub").map(String).filter((x) => !xi.includes(x));
  const { error } = await supabase.from("matches")
    .update({ playing_xi: xi.length ? xi : null, impact_subs: subs.length ? subs : null, lineup_at: xi.length ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  await callEngine({ action: "rescore", match_id: id }).catch(() => undefined);
  revalidatePath("/", "layout");
}

export default async function Admin() {
  const { supabase, profile } = await getSessionUser();
  if (!profile?.is_admin) notFound();
  const { data: franchises } = await supabase.from("franchises").select("id, code, name").eq("tournament_id", T).order("code");
  const matches = await listMatches(supabase, T);
  const [{ data: runs }, { data: engineRows }] = await Promise.all([
    supabase.from("engine_runs").select("at, action, ok, hits_today, hits_limit, note").order("at", { ascending: false }).limit(8),
    supabase.from("matches").select("id, external_id, potm_player_id, last_polled_at, ended_at, finalised_at, team1_id, team2_id, playing_xi, impact_subs, lineup_at").eq("tournament_id", T),
  ]);
  const eng = new Map((engineRows ?? []).map((r) => [r.id, r]));
  const lastHits = (runs ?? []).find((r) => r.hits_today != null);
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

      <section className="card mt-6 p-5">
        <h2 className="font-display text-lg font-extrabold">Scoring engine</h2>
        <p className="mt-1 text-sm text-ink-2">
          Runs every minute. Free plan: player scorecard every 5 overs on single-match days, every 10 on double-headers, plus the final one.
          Points and ranks update on every call. Points become final when the match has ended, the final scorecard has been re-checked, and the Player of the Match is set.
        </p>
        <p className="mt-2 text-sm">CricketData requests today: <b>{lastHits ? `${lastHits.hits_today} / ${lastHits.hits_limit}` : "none yet"}</b></p>
        <form action={linkSeries} className="mt-3 flex flex-wrap gap-2">
          <input name="series" placeholder="CricketData series id for IPL 2027" className="input min-w-64 flex-1 text-sm" />
          <button className="btn btn-cyan text-sm" title="Uses 1 request: matches our fixtures by date and teams">Link fixtures</button>
        </form>
        {(runs ?? []).length > 0 && (
          <ul className="mt-3 divide-y divide-white/[.06] text-xs">
            {(runs ?? []).map((r, i) => (
              <li key={i} className={`flex gap-3 py-1.5 ${r.ok ? "text-ink-2" : "text-loss"}`}>
                <span className="w-32 shrink-0">{new Date(r.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                <span className="w-12 shrink-0">{r.action}</span>
                <span className="truncate">{r.note ?? (r.hits_today != null ? `${r.hits_today}/${r.hits_limit} requests` : "")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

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
            {(() => {
              const e = eng.get(m.id);
              const sq = photoPlayers.filter((p) => p.code === m.team1.code || p.code === m.team2.code);
              return (
                <form action={setMatchEngine} className="flex w-full flex-wrap items-center gap-2 border-t border-white/[.06] pt-3">
                  <input type="hidden" name="id" value={m.id} />
                  <input name="external_id" defaultValue={e?.external_id ?? ""} placeholder="CricketData match id" className={`${field} min-w-56 flex-1`} />
                  <select name="potm" defaultValue={e?.potm_player_id ?? ""} className={field} aria-label="Player of the Match">
                    <option value="">Player of the Match…</option>
                    {sq.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
                  </select>
                  <button className="btn btn-gold text-xs">Save &amp; recalculate</button>
                  <span className="w-full text-[11px] text-ink-2">
                    {e?.finalised_at ? "✓ Points final" : e?.ended_at ? (e.potm_player_id ? "Ended · finalising" : "Ended · waiting for Player of the Match") : e?.last_polled_at ? `Last update ${new Date(e.last_polled_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}` : e?.external_id ? "Linked · waiting for the start" : "Not linked to CricketData yet"}
                  </span>
                </form>
              );
            })()}
            {(() => {
              const e = eng.get(m.id);
              const xi = new Set(e?.playing_xi ?? []), subs = new Set(e?.impact_subs ?? []);
              return (
                <details className="w-full rounded-xl border border-white/[.08] p-3 text-sm">
                  <summary className="cursor-pointer font-semibold">
                    Lineups after the toss {e?.lineup_at ? `· ✓ ${xi.size} in XIs, ${subs.size} impact subs` : "· not announced"}
                  </summary>
                  <form action={setLineup} className="mt-3">
                    <input type="hidden" name="id" value={m.id} />
                    <div className="grid gap-4 sm:grid-cols-2">
                      {[m.team1.code, m.team2.code].map((code) => (
                        <div key={code}>
                          <p className="mb-1 text-xs font-bold text-gold">{code} · tick XI (11) and impact subs</p>
                          <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
                            {photoPlayers.filter((p) => p.code === code).map((p) => (
                              <li key={p.id} className="flex items-center justify-between gap-2 text-xs">
                                <span className="truncate">{p.name}</span>
                                <span className="flex shrink-0 gap-2">
                                  <label className="flex items-center gap-1"><input type="checkbox" name="xi" value={p.id} defaultChecked={xi.has(p.id)} /> XI</label>
                                  <label className="flex items-center gap-1"><input type="checkbox" name="sub" value={p.id} defaultChecked={subs.has(p.id)} /> Sub</label>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                    <button className="btn btn-cyan mt-3 text-xs">Publish lineups</button>
                    <p className="mt-1 text-[11px] text-ink-2">Everyone sees Playing / Impact sub / Not playing badges straight away. Untick everything and publish to clear.</p>
                  </form>
                </details>
              );
            })()}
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
