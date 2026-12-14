import { notFound } from "next/navigation";
import SquadBuilder from "./SquadBuilder";
import { formatStart, getActiveRules, getMatch, getPool, isLocked } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function MatchTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const match = await getMatch(sb, id);
  if (!match) notFound();
  const [rules, pool, team] = await Promise.all([
    getActiveRules(sb, match.tournament_id),
    getPool(sb, match.tournament_id, [match.team1.id, match.team2.id]),
    sb.from("fantasy_teams").select("captain_id, vice_captain_id, fantasy_team_players(player_id)").eq("match_id", id).maybeSingle(),
  ]);
  if (!rules) notFound();
  const saved = team.data
    ? {
        playerIds: (team.data.fantasy_team_players as { player_id: string }[]).map((x) => x.player_id),
        captainId: team.data.captain_id as string,
        viceCaptainId: team.data.vice_captain_id as string,
      }
    : null;

  return (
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
    />
  );
}
