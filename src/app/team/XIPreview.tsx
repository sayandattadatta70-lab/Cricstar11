"use client";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { PoolPlayer } from "@/lib/data";
import { eligibleFor, POWER_LABEL, POWER_SHORT, type Power } from "@/lib/powers";

const ROWS: { role: PoolPlayer["role"]; label: string }[] = [
  { role: "WK", label: "Wicketkeepers" }, { role: "BAT", label: "Batters" },
  { role: "AR", label: "All-rounders" }, { role: "BOWL", label: "Bowlers" },
];
const short = (n: string) => { const p = n.split(" "); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(" ")}` : n; };

// Your XI laid out on a cricket field, the way Dream11 previews a team.
export default function XIPreview({ players, captain, vice, power, twelfth, onClose }: {
  players: PoolPlayer[]; captain: string | null; vice: string | null; power: Power | null; twelfth: PoolPlayer | null; onClose: () => void;
}) {
  const credits = players.reduce((a, p) => a + p.credits, 0);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/70" role="dialog" aria-modal aria-label="Team preview" onClick={onClose}>
      <div className="sheet-in relative mx-auto flex h-full w-full max-w-lg flex-col overflow-hidden md:my-6 md:h-auto md:max-h-[92vh] md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        {/* the ground */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,#2f8f46_0%,#1f6e35_45%,#14512a_75%,#0c3b1f_100%)]" />
        <div className="absolute inset-0 opacity-25 [background:repeating-linear-gradient(180deg,transparent_0_44px,rgba(255,255,255,.08)_44px_88px)]" />
        <div className="absolute left-1/2 top-1/2 h-[78%] w-[86%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-white/25" />
        <div className="absolute left-1/2 top-1/2 h-36 w-9 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-[#c9b27c]/70" />

        <header className="relative flex items-center justify-between gap-3 bg-black/35 px-4 py-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur">
          <div>
            <p className="font-display text-lg font-extrabold">Your XI · {players.length}/11</p>
            <p className="text-xs text-white/75">{credits.toFixed(1)} credits{power ? ` · ${POWER_LABEL[power]}` : ""}</p>
          </div>
          <button onClick={onClose} className="press flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white" aria-label="Close preview">✕</button>
        </header>

        <div className="relative flex flex-1 flex-col justify-evenly gap-2 overflow-y-auto px-2 py-4">
          {ROWS.map(({ role, label }) => {
            const row = players.filter((p) => p.role === role);
            return (
              <div key={role}>
                <p className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-[.2em] text-white/70">{label}</p>
                <div className="flex flex-wrap justify-center gap-x-1.5 gap-y-2">
                  {row.length === 0 && <span className="rounded-full bg-black/30 px-3 py-1 text-[11px] text-white/60">none yet</span>}
                  {row.map((p) => {
                    const isC = p.id === captain, isVC = p.id === vice;
                    const boosted = power && eligibleFor(power, p, isC) && POWER_SHORT[power];
                    return (
                      <div key={p.id} className="relative flex w-[4.6rem] flex-col items-center text-center">
                        <div className="relative">
                          <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={50} />
                          {(isC || isVC) && (
                            <span className={`absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-black ${isC ? "bg-gold text-bg" : "bg-cyan text-bg"}`}>{isC ? "C" : "VC"}</span>
                          )}
                          {p.isOverseas && <span className="absolute -right-1 -top-1 rounded-full bg-black/70 px-1 text-[9px]" title="Overseas">✈</span>}
                        </div>
                        <span className="mt-1 w-full truncate rounded bg-black/55 px-1 py-0.5 text-[10.5px] font-semibold leading-tight text-white">{short(p.name)}</span>
                        <span className="text-[10px] text-white/80">{p.franchiseCode} · {p.credits.toFixed(1)}</span>
                        {boosted && <span className={`boost-badge badge-${power} mt-0.5 !text-[9px]`}>{POWER_SHORT[power!]}</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {twelfth && (
          <div className="relative flex items-center justify-center gap-2 bg-black/40 px-4 py-2 text-xs text-white backdrop-blur">
            <span className="boost-badge badge-twelfth_man">12TH MAN</span> {twelfth.name} · {twelfth.franchiseCode} <span className="text-white/60">· only you can see him</span>
          </div>
        )}
        <div className="relative bg-black/40 px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] text-center backdrop-blur">
          <button onClick={onClose} className="btn btn-gold w-full">Back to my team</button>
        </div>
      </div>
    </div>
  );
}
