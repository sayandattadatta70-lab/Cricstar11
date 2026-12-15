import { notFound } from "next/navigation";
import SquadBuilder from "./SquadBuilder";
import { formatStart, getActiveRules, getMatch, getPool, isLocked } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { Power } from "@/lib/powers";

export default async function MatchTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const match = await getMatch(sb, id);
  if (!match) notFound();
  const [rules, pool, team] = await Promise.all([
    getActiveRules(sb, match.tournament_id),
    getPool(sb, match.tournament_id, [match.team1.id, match.team2.id]),
    sb.from("fantasy_teams").select("id, captain_id, vice_captain_id, power, fantasy_team_players(player_id), fantasy_team_twelfth_man(player_id)").eq("match_id", id).maybeSingle(),
  ]);
  const { data: powerRows } = await sb.rpc("my_powers", { p_tournament_id: match.tournament_id });
  const savedPower = (team.data?.power ?? null) as Power | null;
  const powersOpen = Object.fromEntries((["foreign_2x", "indian_2x", "twelfth_man"] as Power[]).map((pw) => {
    const r = ((powerRows ?? []) as { power: string; allowed: number; used: number }[]).find((x) => x.power === pw);
    const usedElsewhere = (r?.used ?? 0) - (savedPower === pw ? 1 : 0);
    return [pw, !!r && usedElsewhere < r.allowed];
  })) as Record<Power, boolean>;
  const rulesJson = rules?.rules as unknown as { multipliers?: { captain: number; viceCaptain: number }; powers?: { allowedStages: string[] } } | undefined;
  const reveals = match.status === "completed"
    ? ((await sb.rpc("twelfth_man_reveals", { p_match_id: id })).data ?? []) as { user_id: string; display_name: string; player_name: string; franchise_code: string }[]
    : [];
  const tw = team.data?.fantasy_team_twelfth_man as unknown as { player_id: string } | { player_id: string }[] | null;
  const twelfthManId = Array.isArray(tw) ? tw[0]?.player_id ?? null : tw?.player_id ?? null;
  if (!rules) notFound();
  const saved = team.data
    ? {
        playerIds: (team.data.fantasy_team_players as { player_id: string }[]).map((x) => x.player_id),
        captainId: team.data.captain_id as string,
        viceCaptainId: team.data.vice_captain_id as string,
        power: savedPower,
        twelfthManId,
      }
    : null;

  return (
    <>
    <SquadBuilder
      matchId={match.id}
      title={`${match.team1.code} vs ${match.team2.code}`}
      subtitle={`${match.match_number ? `Match ${match.match_number} · ` : ""}${formatStart(match.scheduled_start)}`}
      scheduledStart={match.scheduled_start}
      locked={isLocked(match)}
      rules={rules.rules}
      pool={pool}
      teamCodes={[match.team1.code, match.team2.code]}
      saved={saved}
      powersOpen={powersOpen}
      powersAllowedHere={!!rulesJson?.powers?.allowedStages.includes(match.stage)}
      multipliers={rulesJson?.multipliers ?? null}
    />
    {match.status === "completed" && (
      <section className="mx-auto max-w-5xl px-4 pb-10 md:px-6">
        <div className="card p-5">
          <h2 className="font-display text-lg font-bold">🤫 12TH MAN reveals</h2>
          {reveals.length === 0 ? (
            <p className="mt-2 text-sm text-ink-2">Nobody in your leagues played the 12TH MAN in this match.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line/60">
              {reveals.map((r) => (
                <li key={r.user_id} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-medium">{r.display_name}</span>
                  <span className="text-ink-2">picked <span className="font-semibold text-ink">{r.player_name}</span> ({r.franchise_code}) · <span className="num text-gold">2x</span></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    )}
    </>
  );
}
