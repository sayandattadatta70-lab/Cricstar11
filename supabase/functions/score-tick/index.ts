// CRICSTAR 11 scoring engine (Supabase Edge Function).
// Called every minute by pg_cron with the engine secret. Free CricketData plan (100 requests/day):
// cheap score checks (1) track the overs; a full player scorecard (10) is fetched every 5 overs on single-match
// days and every 10 on double-headers, plus the final one. Points and ranks are recomputed on every scorecard,
// and become final once the match has ended and the Player of the Match is known.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  checkpointStep, INFO_COST, istDay, liveSummary, matchesToPoll, matchPlayer, normName, parseScorecard, planAfterCheck, playerResults,
  potmFromApi, progressFromScore, SCORECARD_COST, userMatchPoints,
  type ApiScorecard, type EngineTeam, type OurPlayer, type RawStats,
} from "./engine.ts";
import type { Multipliers, Power } from "./powers.ts";
import type { Format } from "./points.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// CricketData refuses Edge Function servers, so the database makes the request (engine_api, key in Vault).
const KEY = Deno.env.get("CRICKETDATA_API_KEY") ?? "";
type ApiBody = { status?: string; reason?: string; data?: unknown; info?: { hitsToday?: number; hitsLimit?: number } };
async function api(endpoint: string, query: string): Promise<ApiBody> {
  const { data, error } = await sb.rpc("engine_api", { p_endpoint: endpoint, p_query: query });
  return error ? { status: "failure", reason: error.message } : (data as ApiBody) ?? { status: "failure", reason: "empty" };
}

type Fr = { id: string; code: string; name: string };
interface MatchRow {
  id: string; tournament_id: string; external_id: string | null; scheduled_start: string; status: string;
  last_polled_at: string | null; ended_at: string | null; settled: boolean; innings1_snap: boolean; finalised_at: string | null;
  potm_player_id: string | null; playing_xi: string[] | null; impact_subs: string[] | null; winner_code: string | null; team1: Fr; team2: Fr;
  progress: number | null; carded_progress: number | null; next_check_at: string | null; tournament: { format: string } | null;
}
const COLS = "id, tournament_id, external_id, scheduled_start, status, last_polled_at, ended_at, settled, innings1_snap, finalised_at, potm_player_id, playing_xi, impact_subs, winner_code, progress, carded_progress, next_check_at, tournament:tournaments(format), team1:franchises!matches_team1_id_fkey(id, code, name), team2:franchises!matches_team2_id_fkey(id, code, name)";

const log = (action: string, extra: Record<string, unknown> = {}) => sb.from("engine_runs").insert({ action, ...extra });

async function lastHits() {
  const { data } = await sb.from("engine_runs").select("at, hits_today, hits_limit").not("hits_today", "is", null).order("at", { ascending: false }).limit(1);
  const r = data?.[0];
  if (!r || new Date(r.at).toISOString().slice(0, 10) !== new Date().toISOString().slice(0, 10)) return null;   // CricketData counts per UTC day
  return r as { hits_today: number; hits_limit: number };
}

async function squad(m: MatchRow): Promise<Map<string, OurPlayer>> {
  const { data } = await sb.from("tournament_players")
    .select("franchise:franchises(code), player:players(id, display_name, primary_role, is_overseas)")
    .eq("tournament_id", m.tournament_id).in("franchise_id", [m.team1.id, m.team2.id]);
  const out = new Map<string, OurPlayer>();
  for (const r of (data ?? []) as unknown as { franchise: { code: string }; player: { id: string; display_name: string; primary_role: OurPlayer["role"]; is_overseas: boolean } }[]) {
    out.set(r.player.id, { id: r.player.id, name: r.player.display_name, role: r.player.primary_role, isOverseas: r.player.is_overseas, teamCode: r.franchise.code });
  }
  return out;
}

const teamCode = (m: MatchRow, name?: string | null) => {
  if (!name) return null;
  const n = normName(name);
  return [m.team1, m.team2].find((t) => normName(t.name) === n || normName(t.code) === n)?.code ?? null;
};

// ------------------------------------------------------------------ poll one match
// Full scorecard (10 requests): player numbers → stored; points are recomputed by score().
async function poll(m: MatchRow, progress: number) {
  const body = await api("match_scorecard", `id=${encodeURIComponent(m.external_id!)}`);
  const hits = { hits_today: body.info?.hitsToday ?? null, hits_limit: body.info?.hitsLimit ?? null };
  if (body.status !== "success" || !body.data) {
    await log("scorecard", { match_id: m.id, ok: false, note: `CricketData: ${body.reason ?? "failed"}`, ...hits });
    return null;
  }
  const sc = body.data as ApiScorecard;
  const ours = await squad(m);
  const oursList = [...ours.values()].map((p) => ({ id: p.id, name: p.name }));

  const { players: parsed } = parseScorecard(sc);
  const { data: maps } = await sb.from("player_external_ids").select("external_id, player_id").eq("provider", "cricketdata");
  const known = new Map((maps ?? []).map((x) => [x.external_id, x.player_id]));
  const stats = new Map<string, RawStats>(); const unmatched: string[] = []; const learned: { external_id: string; player_id: string }[] = [];
  for (const [ext, { name, s }] of parsed) {
    const id = known.get(ext) ?? matchPlayer(name, oursList);
    if (!id || !ours.has(id)) { unmatched.push(name); continue; }
    if (!known.has(ext) && ext !== name) learned.push({ external_id: ext, player_id: id });
    stats.set(id, s);
  }
  if (learned.length) await sb.from("player_external_ids").upsert(learned.map((l) => ({ provider: "cricketdata", ...l })));

  const potmIds = potmFromApi(sc).map((r) => (r?.id && known.get(r.id)) || (r?.name ? matchPlayer(r.name, oursList) : null)).filter(Boolean) as string[];
  const now = new Date().toISOString();
  const ended = !!sc.matchEnded;
  await sb.from("player_match_stats").upsert([...stats].map(([player_id, s]) => ({ match_id: m.id, player_id, stats: s, updated_at: now })), { onConflict: "match_id,player_id", ignoreDuplicates: false });
  await sb.from("matches").update({
    live: liveSummary(sc, (n) => teamCode(m, n)),
    status: ended ? "completed" : "live",
    last_polled_at: now, carded_progress: progress, progress,
    ended_at: ended ? (m.ended_at ?? now) : null,
    settled: ended,                                     // the final scorecard after the end is this one
    winner_code: ended ? teamCode(m, sc.matchWinner) : null,
    potm_player_id: m.potm_player_id ?? potmIds[0] ?? null,
  }).eq("id", m.id);
  await log("scorecard", { match_id: m.id, ...hits, note: `${progress.toFixed(1)} overs${unmatched.length ? ` · Unmatched: ${unmatched.join(", ")}` : ""}` });
  return { ended };
}

async function score(matchId: string) {
  const { data: mm } = await sb.from("matches").select(COLS).eq("id", matchId).single();
  const m = mm as unknown as MatchRow;
  const [{ data: t }, { data: rules }, { data: rows }, ours, { data: teams }] = await Promise.all([
    sb.from("tournaments").select("format").eq("id", m.tournament_id).single(),
    sb.from("tournament_rule_versions").select("rules").eq("tournament_id", m.tournament_id).eq("is_active", true).single(),
    sb.from("player_match_stats").select("player_id, stats").eq("match_id", m.id),
    squad(m),
    sb.rpc("engine_teams", { p_match_id: m.id }),
  ]);
  const format = (t?.format ?? "T20") as Format;
  const mult = (rules?.rules as { multipliers: Multipliers }).multipliers;
  const stats = new Map((rows ?? []).map((r) => [r.player_id as string, r.stats as RawStats]));
  // Playing XI + impact subs: from the announced lineups (admin or feed), otherwise everyone in the scorecard.
  const subs = new Set(m.impact_subs ?? []);
  const xi = new Set([...(m.playing_xi ?? [...stats.keys()]), ...subs]);
  const abandoned = m.status === "abandoned";
  const results = abandoned ? [] : playerResults({ stats, players: ours, xi, impactSubs: subs, potm: m.potm_player_id, winnerCode: m.winner_code, format });
  const byId = new Map(results.map((r) => [r.player_id, r]));
  const now = new Date().toISOString();
  if (results.length) {
    await sb.from("player_match_stats").upsert(results.map((r) => ({ match_id: m.id, player_id: r.player_id, in_xi: r.in_xi, stats: r.stats, points: r.points, win_bonus: r.win_bonus, updated_at: now })), { onConflict: "match_id,player_id" });
  }
  const final = abandoned || (!!m.ended_at && m.settled && !!m.potm_player_id);
  const ups = ((teams ?? []) as EngineTeam[]).map((team) => {
    // 12TH MAN points join the team total only once the match has ended (owner sees them live in the breakdown).
    const u = abandoned ? { total: 0, breakdown: {} } : userMatchPoints({ ...team, booster: team.booster as Power | null }, byId, ours, mult, !!m.ended_at);
    return { user_id: team.user_id, match_id: m.id, points: u.total, breakdown: u.breakdown, is_final: final, updated_at: now };
  });
  if (ups.length) await sb.from("match_points").upsert(ups, { onConflict: "user_id,match_id" });
  return { m, final };
}

// ------------------------------------------------------------------ one tick
async function tick() {
  const now = new Date();
  const from = new Date(now.getTime() - 36 * 3600_000).toISOString();
  const to = new Date(now.getTime() + 36 * 3600_000).toISOString();
  const { data } = await sb.from("matches").select(COLS).is("finalised_at", null).gte("scheduled_start", from).lte("scheduled_start", to);
  const open = (data ?? []) as unknown as MatchRow[];
  const { data: around } = await sb.from("matches").select("scheduled_start").gte("scheduled_start", from).lte("scheduled_start", to);
  const today = (around ?? []).map((x) => x.scheduled_start as string).filter((s) => istDay(s) === istDay(now));
  const step0 = checkpointStep(today);

  const due = KEY ? matchesToPoll(open.map((m) => ({ id: m.id, scheduled_start: m.scheduled_start, ended_at: m.ended_at, settled: m.settled,
    last_polled_at: m.last_polled_at, linked: !!m.external_id, next_check_at: m.next_check_at })), today, now) : [];
  const last = await lastHits();
  let used = last?.hits_today ?? 0; const limit = last?.hits_limit ?? 100;
  const done: string[] = [];
  for (const id of due) {
    const m = open.find((x) => x.id === id)!;
    const odi = m.tournament?.format === "ODI";
    const step = odi ? step0 * 2 : step0, perInn = odi ? 50 : 20;
    if (m.ended_at && !m.settled) {                                   // final scorecard after the end
      if (used + SCORECARD_COST > limit - 1) { await log("skip", { match_id: id, ok: false, note: "Daily CricketData limit reached" }); continue; }
      await poll(m, m.progress ?? perInn * 2); used += SCORECARD_COST;
    } else {
      if (used + INFO_COST > limit - 1) { await log("skip", { match_id: id, ok: false, note: "Daily CricketData limit reached" }); continue; }
      const info = await api("match_info", `id=${encodeURIComponent(m.external_id!)}`); used += INFO_COST;
      const d = info.data as ApiScorecard | undefined;
      if (info.status !== "success" || !d) {
        await sb.from("matches").update({ next_check_at: new Date(now.getTime() + 3 * 60_000).toISOString() }).eq("id", id);
        await log("check", { match_id: id, ok: false, note: `CricketData: ${info.reason ?? "failed"}`, hits_today: info.info?.hitsToday ?? null, hits_limit: info.info?.hitsLimit ?? null });
        continue;
      }
      if (info.info?.hitsToday != null) used = info.info.hitsToday;
      const progress = progressFromScore(d.score, perInn);
      const ended = !!d.matchEnded;
      const plan = planAfterCheck({ progress, carded: Number(m.carded_progress ?? 0), step, ended, now, minutesPerOver: odi ? 3.6 : 4, minGapMinutes: step0 === 10 ? 5 : 3 });
      await sb.from("matches").update({
        live: liveSummary(d, (n) => teamCode(m, n)), progress, next_check_at: plan.nextCheckAt,
        status: ended ? "completed" : d.matchStarted ? "live" : m.status, ended_at: ended ? (m.ended_at ?? now.toISOString()) : null,
      }).eq("id", id);
      if (plan.card && used + SCORECARD_COST <= limit - 1) { await poll(m, progress); used += SCORECARD_COST; }
      else if (plan.card) await log("skip", { match_id: id, ok: false, note: "Scorecard skipped: daily limit" });
      else { await log("check", { match_id: id, hits_today: info.info?.hitsToday ?? null, hits_limit: info.info?.hitsLimit ?? null, note: `${progress.toFixed(1)} overs · next card at ${plan.target}` }); done.push(id); continue; }
    }
    const { m: fresh, final } = await score(id);
    if (!m.innings1_snap && Number(fresh.carded_progress ?? 0) >= perInn) {      // 1st innings finished: rank checkpoint
      await sb.rpc("engine_snapshot", { p_match_id: id, p_checkpoint: "innings_1" });
      await sb.from("matches").update({ innings1_snap: true }).eq("id", id);
    }
    if (final) await finalise(id);
    done.push(id);
  }
  // Waiting only for the Player of the Match (admin) or marked abandoned: no request needed.
  for (const m of open.filter((x) => !done.includes(x.id) && (x.status === "abandoned" || (x.ended_at && x.settled && x.potm_player_id)))) {
    const { final } = await score(m.id);
    if (final) await finalise(m.id);
  }
  return { checked: done.length, due: due.length, keySet: !!KEY };
}

async function finalise(id: string) {
  await sb.rpc("engine_snapshot", { p_match_id: id, p_checkpoint: "final" });
  await sb.from("matches").update({ finalised_at: new Date().toISOString() }).eq("id", id);
  await log("final", { match_id: id });
}

// ------------------------------------------------------------------ admin: link our fixtures to CricketData match ids
async function link(seriesId: string) {
  const body = await api("series_info", `id=${encodeURIComponent(seriesId)}`) as ApiBody & { data?: { matchList?: { id: string; dateTimeGMT?: string; date?: string; teams?: string[] }[] } };
  if (body.status !== "success") { await log("link", { ok: false, note: body.reason ?? "failed" }); return { linked: 0, error: body.reason ?? "failed" }; }
  const { data } = await sb.from("matches").select(COLS).is("external_id", null);
  let linked = 0;
  for (const m of (data ?? []) as unknown as MatchRow[]) {
    const day = m.scheduled_start.slice(0, 10);
    const hit = (body.data?.matchList ?? []).find((x) => (x.dateTimeGMT ?? x.date ?? "").slice(0, 10) === day &&
      (x.teams ?? []).every((n) => teamCode(m, n)));
    if (hit) { await sb.from("matches").update({ external_id: hit.id }).eq("id", m.id); linked++; }
  }
  await log("link", { hits_today: body.info?.hitsToday ?? null, hits_limit: body.info?.hitsLimit ?? null, note: `Linked ${linked} fixtures` });
  return { linked };
}

Deno.serve(async (req) => {
  // Cron: shared secret kept in Vault, checked inside the database.
  const secret = req.headers.get("x-engine-secret");
  if (secret) {
    const { data: ok } = await sb.rpc("engine_verify", { p_token: secret });
    if (!ok) return new Response("forbidden", { status: 403 });
    if (KEY) await sb.rpc("engine_set_api_key", { p_key: KEY });   // keep Vault in step with the Edge secret
    return Response.json(await tick());
  }
  // Admin actions: signed-in admin only.
  const auth = req.headers.get("authorization") ?? "";
  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { authorization: auth } } });
  const { data: isAdmin } = await user.rpc("is_admin");
  if (!isAdmin) return new Response("forbidden", { status: 403 });
  const body = await req.json().catch(() => ({})) as { action?: string; series_id?: string; match_id?: string };
  if (body.action === "link" && body.series_id) return Response.json(await link(body.series_id));
  if (body.action === "rescore" && body.match_id) { const r = await score(body.match_id); if (r.final) await finalise(body.match_id); return Response.json({ final: r.final }); }
  if (body.action === "tick") return Response.json(await tick());
  return new Response("unknown action", { status: 400 });
});
