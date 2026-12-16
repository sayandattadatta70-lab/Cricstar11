import { notFound } from "next/navigation";
import { formatStart, getActiveRules, getPool, STAGE_LABEL, type Stage } from "@/lib/data";
import type { Power } from "@/lib/powers";
import { createClient } from "@/lib/supabase/server";
import TeamBuilder, { type SeasonStatus } from "./TeamBuilder";

const T = "ipl-2027";

interface MySeason {
  next_match: { id: string; scheduled_start: string; stage: Stage; team1_id: string; team2_id: string; match_number: number | null } | null;
  season_over: boolean;
  phase: "pre" | "league" | "playoff";
  baseline: string[] | null;
  subs: { league: { limit: number; used: number }; playoff: { limit: number; used: number } };
  boosters: { key: Power; allowed: number; used: number }[];
  current: { player_ids: string[]; captain_id: string; vice_captain_id: string; booster: Power | null; twelfth_man_id: string | null } | null;
}

export default async function MyTeam() {
  const sb = await createClient();
  const [rules, franchisesRes, seasonRes] = await Promise.all([
    getActiveRules(sb, T),
    sb.from("franchises").select("id, code").eq("tournament_id", T).order("code"),
    sb.rpc("my_season", { p_tournament_id: T }),
  ]);
  if (!rules) notFound();
  const franchises = franchisesRes.data ?? [];
  const [pool, totalsRes] = await Promise.all([
    getPool(sb, T, franchises.map((f) => f.id)),
    sb.from("player_season_totals").select("player_id, matches, points").eq("tournament_id", T),
  ]);
  const totals = Object.fromEntries((totalsRes.data ?? []).map((t) => [t.player_id, { points: Number(t.points), matches: t.matches }]));
  const ms = seasonRes.data as MySeason;
  // Lineups for the next match, once the toss has happened.
  const { data: lu } = ms.next_match
    ? await sb.from("matches").select("playing_xi, impact_subs, lineup_at").eq("id", ms.next_match.id).single()
    : { data: null };
  const code = (id: string) => franchises.find((f) => f.id === id)?.code ?? "?";
  const nm = ms.next_match;

  const status: SeasonStatus = {
    next: nm ? {
      id: nm.id,
      label: `${nm.match_number ? `Match ${nm.match_number} · ` : ""}${code(nm.team1_id)} vs ${code(nm.team2_id)}`,
      start: formatStart(nm.scheduled_start),
      codes: [code(nm.team1_id), code(nm.team2_id)],
      stageLabel: nm.stage === "league" ? "" : STAGE_LABEL[nm.stage],
      lineup: lu?.lineup_at ? { xi: lu.playing_xi ?? [], subs: lu.impact_subs ?? [] } : null,
    } : null,
    seasonOver: ms.season_over,
    phase: ms.phase,
    baseline: ms.baseline,
    subs: ms.phase === "playoff" ? ms.subs.playoff : ms.phase === "league" ? ms.subs.league : null,
    boosters: Object.fromEntries(ms.boosters.map((b) => [b.key, { allowed: b.allowed, used: b.used }])) as SeasonStatus["boosters"],
  };
  const cur = ms.current;
  const r = rules.rules as unknown as { multipliers?: { captain: number; viceCaptain: number } };

  return (
    <TeamBuilder
      tournamentId={T}
      rules={rules.rules}
      pool={pool}
      totals={totals}
      teamCodes={franchises.map((f) => f.code)}
      status={status}
      saved={cur ? { playerIds: cur.player_ids, captainId: cur.captain_id, viceCaptainId: cur.vice_captain_id, power: cur.booster, twelfthManId: cur.twelfth_man_id } : null}
      multipliers={r.multipliers ?? null}
    />
  );
}
