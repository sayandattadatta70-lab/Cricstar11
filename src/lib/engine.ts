// CRICSTAR 11 scoring engine: pure logic, shared by the Supabase Edge Function (live) and the tests.
// No network or database code here.
import { basePoints, type Format, type MatchStats } from "./points";
import { playerTotal, type Multipliers, type Power } from "./powers";
import type { Role } from "./rules";

// ------------------------------------------------------------------ when to poll
export interface MatchClock {
  id: string; scheduled_start: string; ended_at: string | null; settled: boolean; last_polled_at: string | null; linked: boolean;
}
const IST_OFFSET_MS = 330 * 60 * 1000;
export const istDay = (iso: string | Date) => new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

/** Owner's rule: every 3 minutes on a single-match day, every 5 minutes on a double-header day (IST). */
export function pollIntervalMinutes(allMatchStartsToday: string[]): number {
  return allMatchStartsToday.length >= 2 ? 5 : 3;
}

/** Which linked matches need a scorecard call right now. One extra "settle" call 10 minutes after the match ends. */
export function matchesToPoll(matches: MatchClock[], todaysStarts: string[], now = new Date()): string[] {
  const every = pollIntervalMinutes(todaysStarts) * 60_000 - 20_000;      // 20 s slack for the cron jitter
  return matches.filter((m) => {
    if (!m.linked || new Date(m.scheduled_start) > now) return false;
    const since = m.last_polled_at ? now.getTime() - new Date(m.last_polled_at).getTime() : Infinity;
    if (!m.ended_at) return since >= every;
    if (m.settled) return false;
    return now.getTime() - new Date(m.ended_at).getTime() >= 10 * 60_000;  // final settle call
  }).map((m) => m.id);
}

// ------------------------------------------------------------------ scorecard → player stats
// CricketData (CricAPI v1) match_scorecard. Field names are read defensively.
type Ref = { id?: string; name?: string } | null | undefined;
export interface ApiScorecard {
  matchStarted?: boolean; matchEnded?: boolean; status?: string; matchWinner?: string;
  teams?: string[]; teamInfo?: { name: string; shortname?: string }[];
  score?: { r: number; w: number; o: number | string; inning: string }[];
  scorecard?: {
    inning?: string;
    batting?: { batsman?: Ref; r?: number; b?: number; "4s"?: number; "6s"?: number; dismissal?: string; "dismissal-text"?: string; bowler?: Ref; catcher?: Ref }[];
    bowling?: { bowler?: Ref; o?: number | string; m?: number; r?: number; w?: number; "0s"?: number }[];
    catching?: { catcher?: Ref; catch?: number; stumped?: number; runout?: number }[];
  }[];
  playerOfTheMatch?: Ref | Ref[]; player_of_match?: Ref | Ref[];
}

export interface ApiPlayer { extId: string; name: string }
export type RawStats = Omit<MatchStats, "role" | "inPlayingXI">;

const ballsFromOvers = (o: number | string | undefined) => {
  if (o == null) return 0;
  const [whole, part] = String(o).split(".");
  return Number(whole) * 6 + Number(part ?? 0);
};
const key = (r: Ref) => (r?.id || r?.name || "").trim();

/** Per-player raw numbers for the normal match (CricketData scorecards don't include Super Overs as innings 3+; we drop them anyway). */
export function parseScorecard(sc: ApiScorecard): { players: Map<string, { name: string; s: RawStats }>; superOverDropped: number } {
  const out = new Map<string, { name: string; s: RawStats }>();
  const byName = new Map<string, string>();      // normalised name → key, so name-only mentions (run outs) join the same player
  const get = (r: Ref) => {
    let k = key(r); if (!k) return null;
    const nn = r?.name ? normName(r.name) : "";
    if (!r?.id && nn && byName.has(nn)) k = byName.get(nn)!;
    if (!out.has(k)) out.set(k, { name: (r?.name ?? k).trim(), s: {} });
    if (nn && !byName.has(nn)) byName.set(nn, k);
    return out.get(k)!.s;
  };
  // First pass: learn every player's id from the whole scorecard, so name-only mentions resolve to the right one.
  for (const inn of sc.scorecard ?? []) {
    for (const r of [...(inn.batting ?? []).flatMap((b) => [b.batsman, b.bowler, b.catcher]), ...(inn.bowling ?? []).map((b) => b.bowler), ...(inn.catching ?? []).map((c) => c.catcher)]) {
      if (r?.id && r.name && !byName.has(normName(r.name))) byName.set(normName(r.name), r.id);
    }
  }
  const add = (s: RawStats, f: keyof RawStats, n: number) => { (s as Record<string, number>)[f] = ((s as Record<string, number>)[f] ?? 0) + n; };
  const innings = sc.scorecard ?? [];
  const normal = innings.filter((inn) => !/super\s*over/i.test(inn.inning ?? "")).slice(0, 2);   // T20/ODI: 2 innings
  for (const inn of normal) {
    for (const b of inn.batting ?? []) {
      const s = get(b.batsman); if (!s) continue;
      add(s, "runs", b.r ?? 0); add(s, "balls", b.b ?? 0); add(s, "fours", b["4s"] ?? 0); add(s, "sixes", b["6s"] ?? 0);
      const how = `${b.dismissal ?? ""} ${b["dismissal-text"] ?? ""}`.toLowerCase();
      const out = !!how.trim() && !/not out|retired hurt|did not bat/.test(how);
      if (out) s.out = true;
      // LBW / bowled bonus goes to the bowler.
      if (/\blbw\b|^\s*b\s|\bbowled\b/.test(how) && !/\bc\b|caught|st\b|stumped|run ?out/.test(how)) {
        const bw = get(b.bowler); if (bw) add(bw, "lbwBowledWickets", 1);
      }
      // Run outs: one fielder named = direct hit, two = shared.
      const ro = (b["dismissal-text"] ?? "").match(/run ?out\s*\(([^)]+)\)/i);
      if (ro) {
        const names = ro[1].split("/").map((x) => x.trim()).filter(Boolean);
        for (const n of names) { const f = get({ name: n }); if (f) add(f, names.length === 1 ? "runOutsDirect" : "runOutsShared", 1); }
      }
    }
    for (const bw of inn.bowling ?? []) {
      const s = get(bw.bowler); if (!s) continue;
      add(s, "ballsBowled", ballsFromOvers(bw.o)); add(s, "maidens", bw.m ?? 0); add(s, "runsConceded", bw.r ?? 0); add(s, "wickets", bw.w ?? 0);
      if (bw["0s"] != null) add(s, "dots", bw["0s"]);
    }
    for (const c of inn.catching ?? []) {
      const s = get(c.catcher); if (!s) continue;
      add(s, "catches", c.catch ?? 0); add(s, "stumpings", c.stumped ?? 0);
    }
  }
  return { players: out, superOverDropped: innings.length - normal.length };
}

export function potmFromApi(sc: ApiScorecard): Ref[] {
  const v = sc.playerOfTheMatch ?? sc.player_of_match;
  return v ? (Array.isArray(v) ? v : [v]) : [];
}

// ------------------------------------------------------------------ name matching
export const normName = (n: string) => n.toLowerCase().normalize("NFKD").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/** Match an API player to one of ours (only players of the two teams in this match). Exact name, then surname + first initial. */
export function matchPlayer(apiName: string, ours: { id: string; name: string }[]): string | null {
  const a = normName(apiName);
  const exact = ours.filter((p) => normName(p.name) === a);
  if (exact.length === 1) return exact[0].id;
  const parts = a.split(" "); const last = parts.at(-1)!, first = parts[0][0];
  const loose = ours.filter((p) => { const q = normName(p.name).split(" "); return q.at(-1) === last && q[0][0] === first; });
  return loose.length === 1 ? loose[0].id : null;
}

// ------------------------------------------------------------------ points
export interface OurPlayer { id: string; name: string; role: Role; isOverseas: boolean; teamCode: string }
export interface PlayerResult { player_id: string; in_xi: boolean; stats: RawStats; points: number; win_bonus: number }

export function playerResults(opts: {
  stats: Map<string, RawStats>;          // by our player id
  players: Map<string, OurPlayer>;
  xi: Set<string>;                        // our ids in the Playing XI (or Impact sub)
  impactSubs?: Set<string>;
  potm: string | null;
  winnerCode: string | null;              // set only once the match has ended
  format: Format;
}): PlayerResult[] {
  const ids = new Set([...opts.stats.keys(), ...opts.xi]);
  return [...ids].flatMap((id) => {
    const p = opts.players.get(id); if (!p) return [];
    const raw = opts.stats.get(id) ?? {};
    const inXI = opts.xi.has(id);
    const sub = opts.impactSubs?.has(id) ?? false;
    const s: MatchStats = { ...raw, role: p.role, inPlayingXI: inXI && !sub, impactSub: sub, playerOfMatch: opts.potm === id };
    const win = opts.winnerCode && inXI && p.teamCode === opts.winnerCode ? 4 : 0;
    return [{ player_id: id, in_xi: inXI, stats: { ...raw, playerOfMatch: opts.potm === id || undefined }, points: basePoints(s, opts.format), win_bonus: win }];
  });
}

export interface EngineTeam { user_id: string; player_ids: string[]; captain_id: string; vice_captain_id: string; booster: Power | null; twelfth_man_id: string | null }
export interface UserBreakdown { base: number; mult: number; bonus: number; total: number }

/**
 * One user's match total: each player's points × captain/VC/booster, plus the never-multiplied win bonus.
 * The 12TH MAN's points are always in the breakdown (which only the owner can see until the match ends),
 * but count towards the team total only once the match has ended (includeTwelfth).
 */
export function userMatchPoints(team: EngineTeam, results: Map<string, PlayerResult>, players: Map<string, OurPlayer>, m: Multipliers, includeTwelfth = true) {
  const breakdown: Record<string, UserBreakdown> = {};
  let total = 0, twelfthPts = 0;
  const slots = [...team.player_ids.map((id) => ({ id, twelfth: false })),
    ...(team.booster === "twelfth_man" && team.twelfth_man_id ? [{ id: team.twelfth_man_id, twelfth: true }] : [])];
  for (const { id, twelfth } of slots) {
    const r = results.get(id); const p = players.get(id);
    if (!r || !p) continue;                                     // not in this match
    const t = playerTotal(r.points, r.win_bonus,
      { isCaptain: !twelfth && id === team.captain_id, isViceCaptain: !twelfth && id === team.vice_captain_id, isOverseas: p.isOverseas, role: p.role, isTwelfthMan: twelfth },
      team.booster, m);
    const round = (v: number) => Math.round(v * 10) / 10;
    breakdown[id] = { base: r.points, mult: t.multiplier, bonus: t.bonus, total: round(t.total) };
    if (twelfth) twelfthPts += t.total; else total += t.total;
  }
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return { total: r1(includeTwelfth ? total + twelfthPts : total), withoutTwelfth: r1(total), twelfth: r1(twelfthPts), breakdown };
}

/** Live score summary for the match page. */
export function liveSummary(sc: ApiScorecard, codeFor: (teamName: string) => string | null) {
  const innings = (sc.score ?? []).filter((x) => !/super\s*over/i.test(x.inning)).map((x) => {
    const name = x.inning.replace(/\s*inning.*$/i, "").trim();
    return { team: codeFor(name) ?? name, runs: x.r, wickets: x.w, overs: String(x.o) };
  });
  return { innings, status: sc.status ?? null, updated_at: new Date().toISOString() };
}
