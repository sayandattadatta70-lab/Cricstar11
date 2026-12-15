import Link from "next/link";
import { notFound } from "next/navigation";
import { formatStart, getMatch, getPool, isLocked, STAGE_LABEL } from "@/lib/data";
import { myLeagues } from "@/lib/leagues";
import { getSessionUser } from "@/lib/supabase/server";
import MatchBoard, { type BoardPlayer, type TeamRow } from "./MatchBoard";
import LiveScore from "./LiveScore";
import MatchPlayerPoints, { type MatchPlayerRow } from "./MatchPlayerPoints";

// One match: your team, and once it locks every team in your leagues, themed by booster.
export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase: sb, user } = await getSessionUser();
  const match = await getMatch(sb, id);
  if (!match) notFound();
  const locked = isLocked(match);

  const { data: franchises } = await sb.from("franchises").select("id").eq("tournament_id", match.tournament_id);
  const [pool, teamsRes, leagues, statsRes] = await Promise.all([
    getPool(sb, match.tournament_id, (franchises ?? []).map((f) => f.id)),
    sb.rpc("match_teams", { p_match_id: id }),
    user ? myLeagues(sb, user.id) : Promise.resolve([]),
    sb.from("player_match_stats").select("player_id, in_xi, stats, points, win_bonus").eq("match_id", id),
  ]);
  const teams = (teamsRes.data ?? []) as TeamRow[];
  const poolById = new Map(pool.map((p) => [p.id, p]));
  const playerRows: MatchPlayerRow[] = (statsRes.data ?? []).flatMap((r) => {
    const p = poolById.get(r.player_id); if (!p) return [];
    return [{ p: { id: p.id, name: p.name, role: p.role, franchiseCode: p.franchiseCode, franchiseColor: p.franchiseColor, photo: p.photo, credits: p.credits, isOverseas: p.isOverseas },
      points: Number(r.points), winBonus: r.win_bonus, inXI: r.in_xi, s: r.stats ?? {} }];
  });
  const codes = [match.team1.code, match.team2.code];
  // Send the browser only the players that appear in someone's team.
  const used = new Set(teams.flatMap((t) => [...t.player_ids, ...(t.twelfth_man_id ? [t.twelfth_man_id] : [])]));
  const players: BoardPlayer[] = pool.filter((p) => used.has(p.id)).map((p) => ({
    id: p.id, name: p.name, role: p.role, isOverseas: p.isOverseas, franchiseCode: p.franchiseCode, franchiseColor: p.franchiseColor, photo: p.photo,
  }));

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <Link href="/tournaments/ipl-2027" className="text-sm text-ink-2 hover:text-ink">← Fixtures</Link>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-grad">
        {match.team1.code} vs {match.team2.code}
      </h1>
      <p className="mt-1 text-sm text-ink-2">
        {match.match_number ? `Match ${match.match_number} · ` : ""}{formatStart(match.scheduled_start)}
        {match.stage !== "league" ? ` · ${STAGE_LABEL[match.stage]}` : ""}{match.venue ? ` · ${match.venue}` : ""}
      </p>

      <LiveScore match={match} />

      {!locked && (
        <div className="card mt-5 flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-ink-2">
          <span>Nobody can see anyone else&apos;s team before the match starts. At the scheduled start, teams in your leagues are revealed and you can tap any player to see who picked him.</span>
          <Link href="/team" className="btn btn-gold text-sm">Edit My Team</Link>
        </div>
      )}

      {teams.length === 0 ? (
        <div className="card mt-5 p-5 text-sm text-ink-2">
          {locked ? "No teams to show for this match." : "You haven't built your season team yet."}
        </div>
      ) : (
        <MatchBoard teams={teams} players={players} leagues={leagues.map((l) => ({ id: l.id, name: l.name }))} codes={codes} locked={locked} />
      )}

      <MatchPlayerPoints rows={playerRows} codes={codes} />
    </div>
  );
}
