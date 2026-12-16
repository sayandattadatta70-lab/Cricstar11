import Link from "next/link";
import { notFound } from "next/navigation";
import BoosterIcon from "@/components/BoosterIcon";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatStart, getPool, STAGE_LABEL, type PoolPlayer, type Stage } from "@/lib/data";
import { standings } from "@/lib/leagues";
import { POWER_LABEL, type Power } from "@/lib/powers";
import { ROLE_LABEL } from "@/lib/rules";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata = { title: "Season · CRICSTAR 11" };
const T = "ipl-2027";

interface LogRow {
  match_id: string; match_number: number | null; stage: Stage; scheduled_start: string; status: string;
  team1: string; team2: string; player_ids: string[] | null; captain_id: string | null; vice_captain_id: string | null;
  booster: Power | null; twelfth_man_id: string | null; subs_used: number; phase: "league" | "playoff";
  phase_used: number; phase_limit: number; points: number | null; is_final: boolean;
  breakdown: Record<string, { base?: number; mult?: number; bonus?: number; total?: number }> | null;
}

// One person's season, matchday by matchday: team used, captain/VC, booster, subs, points per player.
// Yours, or a league-mate's (opened from a league table). Only matches that have started appear.
export default async function SeasonPage({ params, searchParams }: { params: Promise<{ userId: string }>; searchParams: Promise<{ l?: string }> }) {
  const { userId } = await params;
  const { l } = await searchParams;
  const { supabase: sb, user, profile } = await getSessionUser();
  if (!user) notFound();
  const target = userId === "me" ? user.id : userId;
  const isMe = target === user.id;

  const { data: fr } = await sb.from("franchises").select("id").eq("tournament_id", T);
  const [logRes, pool, table] = await Promise.all([
    sb.rpc("season_log", { p_tournament_id: T, p_user_id: target }),
    getPool(sb, T, (fr ?? []).map((f) => f.id)),
    !isMe && l ? standings(sb, l) : Promise.resolve([]),
  ]);
  if (logRes.error) notFound();
  const rows = ((logRes.data ?? []) as LogRow[]).slice().reverse();      // newest matchday first
  const byId = new Map(pool.map((p) => [p.id, p]));
  const name = isMe ? profile?.display_name ?? "You" : table.find((r) => r.user_id === target)?.display_name ?? "League-mate";

  const total = rows.reduce((a, r) => a + Number(r.points ?? 0), 0);
  const latest = rows[0];
  const leagueRows = rows.filter((r) => r.phase === "league");
  const leagueLeft = leagueRows.length ? leagueRows[0].phase_limit - leagueRows[0].phase_used : null;
  const boostersUsed = rows.filter((r) => r.booster).map((r) => r.booster as Power);

  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <p className="text-sm text-ink-2">{isMe ? "Your season" : "Season of"}</p>
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-grad">{isMe ? "My matchdays" : name}</h1>

      <section className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat k="Total points" v={total.toFixed(1)} accent="text-gold" />
        <Stat k="Matchdays" v={String(rows.length)} />
        <Stat k={latest?.phase === "playoff" ? "Playoff subs left" : "League subs left"}
          v={latest ? `${latest.phase_limit - latest.phase_used}` : "120"} sub={latest ? `/ ${latest.phase_limit}` : "/ 120"} />
        <Stat k="Boosters used" v={`${boostersUsed.length}`} sub="/ 11" />
      </section>
      {boostersUsed.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {boostersUsed.map((b, i) => <span key={i} className={`boost-badge badge-${b}`}><BoosterIcon power={b} /> {POWER_LABEL[b]}</span>)}
        </div>
      )}
      {leagueLeft !== null && latest?.phase === "playoff" && (
        <p className="mt-2 text-xs text-ink-2">League stage finished with {leagueLeft} substitutions unused (carried into the playoffs).</p>
      )}

      {rows.length === 0 ? (
        <div className="card mt-6 p-6 text-sm text-ink-2">
          No matchdays yet. Each match appears here once it starts: the team used, captain and vice-captain, booster, substitutions and points from every player.
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          {rows.map((r) => <Matchday key={r.match_id} r={r} byId={byId} isMe={isMe} />)}
        </div>
      )}
      <p className="mt-6 text-center text-xs text-muted">
        {isMe ? <Link href="/leagues" className="underline">See a league-mate&apos;s season from your league table</Link>
              : l ? <Link href={`/leagues/${l}`} className="underline">← Back to the league</Link> : null}
      </p>
    </div>
  );
}

function Stat({ k, v, sub, accent = "" }: { k: string; v: string; sub?: string; accent?: string }) {
  return (
    <div className="card p-3">
      <p className="text-[11px] text-ink-2">{k}</p>
      <p className={`font-display text-2xl font-extrabold ${accent}`}>{v}<span className="text-sm font-semibold text-ink-2"> {sub}</span></p>
    </div>
  );
}

function Matchday({ r, byId, isMe }: { r: LogRow; byId: Map<string, PoolPlayer>; isMe: boolean }) {
  const codes = [r.team1, r.team2];
  const xi = (r.player_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as PoolPlayer[];
  const playing = xi.filter((p) => codes.includes(p.franchiseCode));
  const benched = xi.filter((p) => !codes.includes(p.franchiseCode));
  const pts = (id: string) => r.breakdown?.[id];
  playing.sort((a, b) => Number(pts(b.id)?.total ?? 0) - Number(pts(a.id)?.total ?? 0));
  const twelfth = r.twelfth_man_id ? byId.get(r.twelfth_man_id) : null;
  const live = r.status === "live";
  const label = r.stage === "league" ? `Matchday ${r.match_number ?? ""}` : STAGE_LABEL[r.stage];

  return (
    <section className={`card overflow-hidden p-0 ${r.booster ? `boost theme-${r.booster}` : ""}`}>
      <header className="flex items-start justify-between gap-3 border-b border-white/[.07] p-4">
        <div>
          <p className="font-display text-lg font-extrabold">{label} <span className="text-ink-2">· {r.team1} vs {r.team2}</span></p>
          <p className="text-xs text-ink-2">{formatStart(r.scheduled_start)}
            {live ? <span className="ml-2 text-win">● live</span> : r.status === "abandoned" ? <span className="ml-2 text-loss">abandoned</span> : null}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-2xl font-extrabold text-gold">{r.points == null ? "–" : Number(r.points).toFixed(1)}</p>
          <p className="text-[11px] text-ink-2">{r.points == null ? "not scored yet" : r.is_final ? "points" : "so far"}</p>
        </div>
      </header>

      <div className="flex flex-wrap gap-2 px-4 pt-3 text-xs">
        <span className="rounded-full bg-white/[.06] px-2.5 py-1">Subs this matchday: <b>{r.subs_used}</b></span>
        <span className="rounded-full bg-white/[.06] px-2.5 py-1">{r.phase === "league" ? "League" : "Playoff"} subs left after: <b>{r.phase_limit - r.phase_used}</b> / {r.phase_limit}</span>
        {r.booster
          ? <span className={`boost-badge badge-${r.booster}`}><BoosterIcon power={r.booster} /> {POWER_LABEL[r.booster]}</span>
          : <span className="rounded-full bg-white/[.06] px-2.5 py-1 text-ink-2">No booster</span>}
      </div>

      {!r.player_ids ? (
        <p className="p-4 text-sm text-ink-2">No team for this match (joined later).</p>
      ) : (
        <ul className="divide-y divide-white/[.06] px-4 py-2">
          {playing.map((p) => <PlayerLine key={p.id} p={p} r={r} b={pts(p.id)} />)}
          {twelfth && <PlayerLine p={twelfth} r={r} b={pts(twelfth.id)} tag="12TH MAN" note={isMe && r.status !== "completed" ? "only you can see him · his points join your total when the match ends" : undefined} />}
          {benched.length > 0 && (
            <li className="py-2 text-xs text-muted">Not in this match: {benched.map((p) => p.name).join(", ")}</li>
          )}
        </ul>
      )}
    </section>
  );
}

function PlayerLine({ p, r, b, tag, note }: {
  p: PoolPlayer;
  r: LogRow; b?: { base?: number; mult?: number; bonus?: number; total?: number }; tag?: string; note?: string;
}) {
  return (
    <li className="flex items-center gap-3 py-2">
      <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={32} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
          {p.name}
          {p.id === r.captain_id && <span className="rounded-full bg-gold px-1.5 text-[10px] font-bold text-bg">C</span>}
          {p.id === r.vice_captain_id && <span className="rounded-full bg-cyan px-1.5 text-[10px] font-bold text-bg">VC</span>}
          {tag && <span className="boost-badge badge-twelfth_man">{tag}</span>}
        </span>
        <span className="block truncate text-[11px] text-ink-2">
          {p.franchiseCode} · {ROLE_LABEL[p.role]}
          {b && b.mult && b.mult !== 1 ? ` · ${b.base} × ${b.mult}` : ""}{b?.bonus ? ` + ${b.bonus} win` : ""}{note ? ` · ${note}` : ""}
        </span>
      </span>
      <span className="font-display text-base font-extrabold tabular-nums">{b?.total != null ? Number(b.total).toFixed(1) : "–"}</span>
    </li>
  );
}
