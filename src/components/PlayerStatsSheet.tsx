"use client";
import { useEffect, useState } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { ROLE_LABEL, type Role } from "@/lib/rules";
import { createClient } from "@/lib/supabase/client";

export interface SheetPlayer { id: string; name: string; role: Role; franchiseCode: string; franchiseColor: string | null; photo: string | null; credits?: number; isOverseas?: boolean }
interface Stats {
  runs?: number; balls?: number; fours?: number; sixes?: number; out?: boolean;
  ballsBowled?: number; runsConceded?: number; maidens?: number; wickets?: number;
  catches?: number; stumpings?: number; runOutsDirect?: number; runOutsShared?: number; playerOfMatch?: boolean;
}
interface Row {
  points: number; win_bonus: number; in_xi: boolean; stats: Stats;
  match: { id: string; match_number: number | null; scheduled_start: string; status: string; team1: { code: string }; team2: { code: string } };
}

const overs = (balls: number) => `${Math.floor(balls / 6)}${balls % 6 ? `.${balls % 6}` : ""}`;

// A player's real numbers and fantasy points, match by match, this season.
export default function PlayerStatsSheet({ p, onClose }: { p: SheetPlayer; onClose: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    const sb = createClient();
    sb.from("player_match_stats")
      .select("points, win_bonus, in_xi, stats, match:matches(id, match_number, scheduled_start, status, team1:franchises!matches_team1_id_fkey(code), team2:franchises!matches_team2_id_fkey(code))")
      .eq("player_id", p.id)
      .then(({ data }) => setRows(((data ?? []) as unknown as Row[]).sort((a, b) => b.match.scheduled_start.localeCompare(a.match.scheduled_start))));
  }, [p.id]);

  const total = (rows ?? []).reduce((a, r) => a + Number(r.points) + r.win_bonus, 0);
  const played = (rows ?? []).filter((r) => r.in_xi).length;
  const sum = (k: keyof Stats) => (rows ?? []).reduce((a, r) => a + Number(r.stats[k] ?? 0), 0);
  const runs = sum("runs"), balls = sum("balls"), wkts = sum("wickets"), bb = sum("ballsBowled"), rc = sum("runsConceded");

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center" onClick={onClose} role="dialog" aria-modal aria-label={`${p.name} stats`}>
      <div className="sheet-in max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0a1430] p-5 md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20 md:hidden" />
        <div className="flex items-center gap-3">
          <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={60} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-extrabold">{p.name}</p>
            <p className="text-xs text-ink-2">{p.franchiseCode} · {ROLE_LABEL[p.role]}{p.isOverseas ? " · Overseas" : ""}{p.credits != null ? ` · ${p.credits.toFixed(1)} cr` : ""}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="press flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-ink-2">✕</button>
        </div>

        <div className="mt-5 grid grid-cols-4 gap-2 text-center">
          {[["Points", total.toFixed(1), "text-gold"], ["Matches", String(played), ""], ["Runs", String(runs), ""], ["Wickets", String(wkts), ""]].map(([k, v, c]) => (
            <div key={k} className="rounded-2xl bg-white/[.05] p-2.5">
              <p className={`font-display text-xl font-extrabold ${c}`}>{v}</p>
              <p className="text-[10px] text-ink-2">{k}</p>
            </div>
          ))}
        </div>
        {rows && rows.length > 0 && (
          <p className="mt-2 text-center text-[11px] text-ink-2">
            Avg {(total / Math.max(played, 1)).toFixed(1)} pts/match
            {balls > 0 ? ` · SR ${((runs / balls) * 100).toFixed(1)}` : ""}
            {bb > 0 ? ` · Econ ${((rc / bb) * 6).toFixed(2)}` : ""}
          </p>
        )}

        <p className="mt-5 font-display text-sm font-extrabold uppercase tracking-[.12em] text-gold">Match by match</p>
        {rows === null ? (
          <div className="mt-3 space-y-2"><div className="sk h-14" /><div className="sk h-14" /></div>
        ) : rows.length === 0 ? (
          <p className="mt-2 text-sm text-ink-2">No matches yet this season. Real scores and fantasy points appear here after his first match.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/[.06]">
            {rows.map((r) => {
              const s = r.stats, opp = r.match.team1.code === p.franchiseCode ? r.match.team2.code : r.match.team1.code;
              const bat = s.balls ? `${s.runs ?? 0}${s.out ? "" : "*"} (${s.balls})${s.fours ? ` · ${s.fours}×4` : ""}${s.sixes ? ` · ${s.sixes}×6` : ""}` : null;
              const bowl = s.ballsBowled ? `${overs(s.ballsBowled)}-${s.maidens ?? 0}-${s.runsConceded ?? 0}-${s.wickets ?? 0}` : null;
              const fld = [s.catches ? `${s.catches} ct` : "", s.stumpings ? `${s.stumpings} st` : "", (s.runOutsDirect ?? 0) + (s.runOutsShared ?? 0) ? `${(s.runOutsDirect ?? 0) + (s.runOutsShared ?? 0)} ro` : ""].filter(Boolean).join(" · ");
              return (
                <li key={r.match.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">vs {opp} <span className="text-xs font-normal text-ink-2">· {new Date(r.match.scheduled_start).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}{r.match.status === "live" ? " · live" : ""}</span>
                      {s.playerOfMatch && <span className="ml-1.5 rounded-full bg-gold/20 px-1.5 text-[10px] font-bold text-gold">POTM</span>}</p>
                    <p className="truncate text-xs text-ink-2">
                      {!r.in_xi ? "Not in the XI" : [bat && `Bat ${bat}`, bowl && `Bowl ${bowl}`, fld].filter(Boolean).join(" · ") || "Did not bat or bowl"}
                    </p>
                  </div>
                  <p className="font-display text-lg font-extrabold tabular-nums">{(Number(r.points) + r.win_bonus).toFixed(1)}</p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-[11px] text-muted">Points are the player&apos;s own fantasy points (with the winning-team bonus), before any captain, vice-captain or booster.</p>
      </div>
    </div>
  );
}
