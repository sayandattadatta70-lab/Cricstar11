import Link from "next/link";
import BoosterIcon from "@/components/BoosterIcon";
import { notFound } from "next/navigation";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatStart, getMatch, getPool, isLocked, STAGE_LABEL, type PoolPlayer } from "@/lib/data";
import { eligibleFor, POWER_LABEL, POWER_SHORT, type Power } from "@/lib/powers";
import { ROLE_LABEL } from "@/lib/rules";
import { createClient } from "@/lib/supabase/server";

interface TeamRow {
  user_id: string; display_name: string; is_me: boolean; player_ids: string[];
  captain_id: string; vice_captain_id: string; booster: Power | null; twelfth_man_id: string | null;
}

// One match: your team, and once it locks every team in your leagues, themed by booster.
export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const match = await getMatch(sb, id);
  if (!match) notFound();
  const locked = isLocked(match);

  const { data: franchises } = await sb.from("franchises").select("id").eq("tournament_id", match.tournament_id);
  const [pool, teamsRes] = await Promise.all([
    getPool(sb, match.tournament_id, (franchises ?? []).map((f) => f.id)),
    sb.rpc("match_teams", { p_match_id: id }),
  ]);
  const byId = new Map(pool.map((p) => [p.id, p]));
  const teams = (teamsRes.data ?? []) as TeamRow[];
  const codes = [match.team1.code, match.team2.code];

  // Who picked each player (only meaningful after the lock, when others' teams are visible).
  const pickedBy = new Map<string, string[]>();
  for (const t of teams) {
    for (const pid of t.player_ids) pickedBy.set(pid, [...(pickedBy.get(pid) ?? []), t.is_me ? "You" : t.display_name]);
  }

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

      {!locked && (
        <div className="card mt-5 flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-ink-2">
          <span>Other teams are revealed when this match locks at the scheduled start.</span>
          <Link href="/team" className="btn btn-gold text-sm">Edit My Team</Link>
        </div>
      )}

      {teams.length === 0 ? (
        <div className="card mt-5 p-5 text-sm text-ink-2">
          {locked ? "No teams to show for this match." : "You haven't built your season team yet."}
        </div>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {teams.map((t) => <TeamCard key={t.user_id} t={t} byId={byId} codes={codes} pickedBy={locked ? pickedBy : null} total={teams.length} />)}
        </div>
      )}
    </div>
  );
}

function TeamCard({ t, byId, codes, pickedBy, total }: {
  t: TeamRow; byId: Map<string, PoolPlayer>; codes: string[]; pickedBy: Map<string, string[]> | null; total: number;
}) {
  const xi = t.player_ids.map((pid) => byId.get(pid)).filter(Boolean) as PoolPlayer[];
  xi.sort((a, b) => Number(codes.includes(b.franchiseCode)) - Number(codes.includes(a.franchiseCode)));
  const twelfth = t.twelfth_man_id ? byId.get(t.twelfth_man_id) : null;
  return (
    <section className={`card p-4 ${t.booster ? `boost theme-${t.booster}` : ""}`}>
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold">{t.is_me ? "Your team" : t.display_name}</h2>
        {t.booster ? (
          <span className={`boost-badge badge-${t.booster} !text-xs`}>
            <BoosterIcon power={t.booster} className="boost-icon" /> {POWER_LABEL[t.booster]}
          </span>
        ) : <span className="text-xs text-ink-2">No booster</span>}
      </header>
      <ul className="mt-3 divide-y divide-white/10">
        {xi.map((p) => {
          const plays = codes.includes(p.franchiseCode);
          const boosted = plays && eligibleFor(t.booster, p, p.id === t.captain_id);
          const others = pickedBy?.get(p.id)?.filter((n) => n !== (t.is_me ? "You" : t.display_name)) ?? [];
          return (
            <li key={p.id} className={`flex items-center gap-3 py-2 ${plays ? "" : "opacity-40"}`}>
              <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={34} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                  {p.name}
                  {boosted && t.booster && POWER_SHORT[t.booster] && <span className={`boost-badge badge-${t.booster}`}>{POWER_SHORT[t.booster]}</span>}
                </span>
                <span className="block truncate text-[11px] text-ink-2">
                  {p.franchiseCode} · {ROLE_LABEL[p.role]}{plays ? "" : " · not in this match"}
                  {pickedBy && plays && (
                    others.length
                      ? <> · <span className="text-cyan">also picked by {others.length === total - 1 && total > 2 ? "everyone" : others.join(", ")}</span></>
                      : total > 1 ? <> · <span className="text-gold">only {t.is_me ? "you" : t.display_name}</span></> : null
                  )}
                </span>
              </span>
              {p.id === t.captain_id && <span className="num rounded-full bg-gold px-2 py-0.5 text-xs text-bg">C</span>}
              {p.id === t.vice_captain_id && <span className="num rounded-full bg-cyan px-2 py-0.5 text-xs text-bg">VC</span>}
            </li>
          );
        })}
        {twelfth && (
          <li className="flex items-center gap-3 py-2">
            <PlayerAvatar name={twelfth.name} color={twelfth.franchiseColor} photo={twelfth.photo} size={34} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                {twelfth.name} <span className="boost-badge badge-twelfth_man"><BoosterIcon power="twelfth_man" /> 12TH MAN 2X</span>
              </span>
              <span className="block text-[11px] text-ink-2">{twelfth.franchiseCode} · {ROLE_LABEL[twelfth.role]}{t.is_me ? " · only you can see this until the match ends" : ""}</span>
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}
