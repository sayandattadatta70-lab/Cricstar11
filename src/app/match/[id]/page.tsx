import Link from "next/link";
import { notFound } from "next/navigation";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatStart, getMatch, getPool, isLocked, STAGE_LABEL } from "@/lib/data";
import { POWER_LABEL, type Power } from "@/lib/powers";
import { ROLE_LABEL } from "@/lib/rules";
import { createClient } from "@/lib/supabase/server";

// One match: your team as it was (or will be) locked for it, plus 12TH MAN reveals afterwards.
export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const match = await getMatch(sb, id);
  if (!match) notFound();
  const locked = isLocked(match);

  const { data: franchises } = await sb.from("franchises").select("id").eq("tournament_id", match.tournament_id);
  const pool = await getPool(sb, match.tournament_id, (franchises ?? []).map((f) => f.id));
  const byId = new Map(pool.map((p) => [p.id, p]));

  // Your team for this match is the last version saved before its scheduled start.
  const { data: v } = await sb.from("team_versions")
    .select("id, player_ids, captain_id, vice_captain_id, booster, applies_to_match, team_version_twelfth_man(player_id)")
    .eq("tournament_id", match.tournament_id).lt("saved_at", match.scheduled_start)
    .order("saved_at", { ascending: false }).limit(1).maybeSingle();
  const boosterHere = v && v.applies_to_match === match.id ? (v.booster as Power | null) : null;
  const tw = v?.team_version_twelfth_man as unknown as { player_id: string } | { player_id: string }[] | null;
  const twelfthId = boosterHere === "twelfth_man" ? (Array.isArray(tw) ? tw[0]?.player_id : tw?.player_id) ?? null : null;
  const codes = [match.team1.code, match.team2.code];
  const xi = ((v?.player_ids ?? []) as string[]).map((pid) => byId.get(pid)).filter(Boolean) as typeof pool;
  xi.sort((a, b) => Number(codes.includes(b.franchiseCode)) - Number(codes.includes(a.franchiseCode)));

  const reveals = match.status === "completed"
    ? ((await sb.rpc("twelfth_man_reveals", { p_match_id: id })).data ?? []) as { user_id: string; display_name: string; player_name: string; franchise_code: string }[]
    : [];

  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <Link href="/tournaments/ipl-2027" className="text-sm text-ink-2 hover:text-ink">← Fixtures</Link>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-grad">
        {match.team1.code} vs {match.team2.code}
      </h1>
      <p className="mt-1 text-sm text-ink-2">
        {match.match_number ? `Match ${match.match_number} · ` : ""}{formatStart(match.scheduled_start)}
        {match.stage !== "league" ? ` · ${STAGE_LABEL[match.stage]}` : ""}{match.venue ? ` · ${match.venue}` : ""}
      </p>

      <section className="card mt-6 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">{locked ? "Your locked team" : "Your team so far"}</h2>
          {!locked && <Link href="/team" className="btn btn-gold text-sm">Edit My Team</Link>}
        </div>
        {!v ? (
          <p className="mt-3 text-sm text-ink-2">{locked ? "You didn't have a team for this match." : "You haven't built your season team yet."}</p>
        ) : (
          <>
            <p className="mt-1 text-xs text-ink-2">
              Only players from {codes.join(" and ")} score in this match.
              {boosterHere ? ` Booster: ${POWER_LABEL[boosterHere]}.` : ""}
            </p>
            <ul className="mt-3 divide-y divide-line/60">
              {xi.map((p) => {
                const plays = codes.includes(p.franchiseCode);
                return (
                  <li key={p.id} className={`flex items-center gap-3 py-2 ${plays ? "" : "opacity-45"}`}>
                    <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.name}</span>
                      <span className="block text-xs text-ink-2">{p.franchiseCode} · {ROLE_LABEL[p.role]}{plays ? "" : " · not in this match"}</span>
                    </span>
                    {p.id === v.captain_id && <span className="num rounded-full bg-gold px-2 py-0.5 text-xs text-bg">C</span>}
                    {p.id === v.vice_captain_id && <span className="num rounded-full bg-cyan px-2 py-0.5 text-xs text-bg">VC</span>}
                  </li>
                );
              })}
              {twelfthId && byId.get(twelfthId) && (
                <li className="flex items-center gap-3 py-2">
                  <PlayerAvatar name={byId.get(twelfthId)!.name} color={byId.get(twelfthId)!.franchiseColor} photo={byId.get(twelfthId)!.photo} size={36} />
                  <span className="flex-1 text-sm font-semibold">{byId.get(twelfthId)!.name} <span className="text-xs text-ink-2">🤫 your secret 12TH MAN</span></span>
                  <span className="num text-gold">2x</span>
                </li>
              )}
            </ul>
          </>
        )}
      </section>

      {match.status === "completed" && (
        <section className="card mt-6 p-5">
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
        </section>
      )}
    </div>
  );
}
