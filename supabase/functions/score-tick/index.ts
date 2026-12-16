// CRICSTAR 11 scoring engine (Supabase Edge Function).
// Called every minute by pg_cron with the engine secret. Polls CricketData only when a match is due:
// every 3 minutes on single-match days, 5 on double-header days. Recomputes points and ranks on every poll,
// and makes points final once the match has ended, the final scorecard is in, and the Player of the Match is known.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  istDay, liveSummary, matchesToPoll, matchPlayer, normName, parseScorecard, playerResults, potmFromApi, userMatchPoints,
  type ApiScorecard, type EngineTeam, type OurPlayer, type RawStats,
} from "./engine.ts";
import type { Multipliers, Power } from "./powers.ts";
import type { Format } from "./points.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const API = "https://api.cricapi.com/v1";
const KEY = Deno.env.get("CRICKETDATA_API_KEY") ?? "";

type Fr = { id: string; code: string; name: string };
interface MatchRow {
  id: string; tournament_id: string; external_id: string | null; scheduled_start: string; status: string;
  last_polled_at: string | null; ended_at: string | null; settled: boolean; innings1_snap: boolean; finalised_at: string | null;
  potm_player_id: string | null; playing_xi: string[] | null; impact_subs: string[] | null; winner_code: string | null; team1: Fr; team2: Fr;
}
const COLS = "id, tournament_id, external_id, scheduled_start, status, last_polled_at, ended_at, settled, innings1_snap, finalised_at, potm_player_id, playing_xi, impact_subs, winner_code, team1:franchises!matches_team1_id_fkey(id, code, name), team2:franchises!matches_team2_id_fkey(id, code, name)";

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
async function poll(m: MatchRow) {
  const res = await fetch(`${API}/match_scorecard?apikey=${encodeURIComponent(KEY)}&id=${encodeURIComponent(m.external_id!)}`);
  const body = await res.json().catch(() => null) as { status?: string; reason?: string; data?: ApiScorecard; info?: { hitsToday?: number; hitsLimit?: number } } | null;
  const hits = { hits_today: body?.info?.hitsToday ?? null, hits_limit: body?.info?.hitsLimit ?? null };
  if (!res.ok || body?.status !== "success" || !body.data) {
    await sb.from("matches").update({ last_polled_at: new Date().toISOString() }).eq("id", m.id);
    await log("poll", { match_id: m.id, ok: false, note: `CricketData: ${body?.reason ?? res.status}`, ...hits });
    return;
  }
  const sc = body.data;
  const ours = await squad(m);
  const oursList = [...ours.values()].map((p) => ({ id: p.id, name: p.name }));

  // Map CricketData players to ours: saved mapping first, then by name (and remember it).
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
  const normalInnings = (sc.score ?? []).filter((x) => !/super\s*over/i.test(x.inning)).length;

  // Store the raw numbers; points are recomputed from these below.
  await sb.from("player_match_stats").upsert([...stats].map(([player_id, s]) => ({ match_id: m.id, player_id, stats: s, updated_at: now })), { onConflict: "match_id,player_id", ignoreDuplicates: false });
  await sb.from("matches").update({
    live: liveSummary(sc, (n) => teamCode(m, n)),
    status: ended ? "completed" : sc.matchStarted ? "live" : m.status,
    last_polled_at: now,
    ended_at: ended ? (m.ended_at ?? now) : null,
    settled: ended && !!m.ended_at && Date.now() - new Date(m.ended_at).getTime() >= 10 * 60_000,
    winner_code: ended ? teamCode(m, sc.matchWinner) : null,
    potm_player_id: m.potm_player_id ?? potmIds[0] ?? null,
  }).eq("id", m.id);
  await log("poll", { match_id: m.id, ...hits, note: unmatched.length ? `Unmatched: ${unmatched.join(", ")}` : null });
  return { normalInnings };
}

// ------------------------------------------------------------------ recompute points (no API call)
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
  // Playing XI: set by an admin, otherwise everyone who appears in the scorecard.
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

  const due = KEY ? matchesToPoll(open.map((m) => ({ id: m.id, scheduled_start: m.scheduled_start, ended_at: m.ended_at, settled: m.settled, last_polled_at: m.last_polled_at, linked: !!m.external_id })), today, now) : [];
  const hits = await lastHits();
  const done: string[] = [];
  for (const id of due) {
    if (hits && hits.hits_limit && hits.hits_today >= hits.hits_limit - 1) { await log("skip", { match_id: id, ok: false, note: "Daily CricketData limit reached" }); break; }
    const m = open.find((x) => x.id === id)!;
    const r = await poll(m);
    const { final } = await score(id);
    if (r && r.normalInnings >= 2 && !m.innings1_snap) {                // 2nd innings under way: 1st-innings rank checkpoint
      await sb.rpc("engine_snapshot", { p_match_id: id, p_checkpoint: "innings_1" });
      await sb.from("matches").update({ innings1_snap: true }).eq("id", id);
    }
    if (final) await finalise(id);
    done.push(id);
  }
  // Matches waiting only for the Player of the Match (set by an admin) or marked abandoned: no API call needed.
  for (const m of open.filter((x) => !done.includes(x.id) && (x.status === "abandoned" || (x.ended_at && x.settled && x.potm_player_id)))) {
    const { final } = await score(m.id);
    if (final) await finalise(m.id);
  }
  return { polled: done.length, due: due.length, keySet: !!KEY };
}

async function finalise(id: string) {
  await sb.rpc("engine_snapshot", { p_match_id: id, p_checkpoint: "final" });
  await sb.from("matches").update({ finalised_at: new Date().toISOString() }).eq("id", id);
  await log("final", { match_id: id });
}

// ------------------------------------------------------------------ admin: link our fixtures to CricketData match ids
async function link(seriesId: string) {
  const res = await fetch(`${API}/series_info?apikey=${encodeURIComponent(KEY)}&id=${encodeURIComponent(seriesId)}`);
  const body = await res.json().catch(() => null) as { status?: string; reason?: string; data?: { matchList?: { id: string; dateTimeGMT?: string; date?: string; teams?: string[] }[] }; info?: { hitsToday?: number; hitsLimit?: number } } | null;
  if (body?.status !== "success") { await log("link", { ok: false, note: body?.reason ?? String(res.status) }); return { linked: 0, error: body?.reason ?? "failed" }; }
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
