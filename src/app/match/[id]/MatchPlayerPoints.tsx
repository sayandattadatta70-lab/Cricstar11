"use client";
import { useState } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerStatsSheet, { type SheetPlayer } from "@/components/PlayerStatsSheet";

export interface MatchPlayerRow {
  p: SheetPlayer; points: number; winBonus: number; inXI: boolean;
  s: { runs?: number; balls?: number; fours?: number; sixes?: number; out?: boolean; ballsBowled?: number; runsConceded?: number; maidens?: number; wickets?: number; catches?: number; stumpings?: number; playerOfMatch?: boolean };
}
const overs = (b: number) => `${Math.floor(b / 6)}${b % 6 ? `.${b % 6}` : ""}`;

// Every player in this match: real figures and fantasy points, sortable and filterable by team.
export default function MatchPlayerPoints({ rows, codes }: { rows: MatchPlayerRow[]; codes: string[] }) {
  const [sort, setSort] = useState<"points" | "runs" | "wickets">("points");
  const [team, setTeam] = useState<string>("ALL");
  const [open, setOpen] = useState<SheetPlayer | null>(null);
  if (!rows.length) return null;
  const list = rows.filter((r) => team === "ALL" || r.p.franchiseCode === team).sort((a, b) =>
    sort === "runs" ? (b.s.runs ?? 0) - (a.s.runs ?? 0) : sort === "wickets" ? (b.s.wickets ?? 0) - (a.s.wickets ?? 0) || (b.points - a.points)
      : b.points + b.winBonus - (a.points + a.winBonus));
  return (
    <section className="card mt-5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold">Player points</h2>
        <div className="flex flex-wrap gap-1.5">
          {["ALL", ...codes].map((c) => <button key={c} className="chip" data-on={team === c} onClick={() => setTeam(c)}>{c === "ALL" ? "Both" : c}</button>)}
          {(["points", "runs", "wickets"] as const).map((k) => <button key={k} className="chip" data-on={sort === k} onClick={() => setSort(k)}>⇅ {k}</button>)}
        </div>
      </div>
      <ul className="mt-2 divide-y divide-white/[.06]">
        {list.map(({ p, points, winBonus, inXI, s }) => (
          <li key={p.id}>
            <button onClick={() => setOpen(p)} className="press flex w-full items-center gap-3 py-2 text-left">
              <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{p.name}{s.playerOfMatch && <span className="ml-1.5 rounded-full bg-gold/20 px-1.5 text-[10px] font-bold text-gold">POTM</span>}</span>
                <span className="block truncate text-[11px] text-ink-2">
                  {p.franchiseCode} · {!inXI ? "not in the XI" : [s.balls ? `${s.runs ?? 0}${s.out ? "" : "*"} (${s.balls})${s.fours ? ` ${s.fours}×4` : ""}${s.sixes ? ` ${s.sixes}×6` : ""}` : "",
                    s.ballsBowled ? `${overs(s.ballsBowled)}-${s.maidens ?? 0}-${s.runsConceded ?? 0}-${s.wickets ?? 0}` : "",
                    s.catches ? `${s.catches} ct` : "", s.stumpings ? `${s.stumpings} st` : ""].filter(Boolean).join(" · ") || "yet to bat or bowl"}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-display text-lg font-extrabold tabular-nums">{(points + winBonus).toFixed(1)}</span>
                {winBonus > 0 && <span className="block text-[10px] text-win">incl. +{winBonus} win</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && <PlayerStatsSheet p={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
