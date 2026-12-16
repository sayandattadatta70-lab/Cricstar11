"use client";
import { useMemo, useState } from "react";
import BoosterIcon from "@/components/BoosterIcon";
import PlayerAvatar from "@/components/PlayerAvatar";
import { eligibleFor, POWER_LABEL, POWER_SHORT, type Power } from "@/lib/powers";
import { ROLE_LABEL, type Role } from "@/lib/rules";

export interface TeamRow {
  user_id: string; display_name: string; is_me: boolean; player_ids: string[];
  captain_id: string; vice_captain_id: string; booster: Power | null; twelfth_man_id: string | null; league_ids: string[];
}
export interface BoardPlayer { id: string; name: string; role: Role; isOverseas: boolean; franchiseCode: string; franchiseColor: string | null; photo: string | null }

// The match screen's teams. Tap any player to see, league by league, how many members picked him
// and who made him captain or vice-captain. Only after the match starts (before that, only your own team exists here).
export default function MatchBoard({ teams, players, leagues, codes, locked, lineup }: {
  teams: TeamRow[]; players: BoardPlayer[]; leagues: { id: string; name: string }[]; codes: string[]; locked: boolean;
  lineup: Set<string> | null;     // Playing XI + impact subs, once announced
}) {
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const myLeagues = leagues.filter((l) => teams.some((t) => !t.is_me && t.league_ids.includes(l.id)));
  const [leagueId, setLeagueId] = useState<string | null>(myLeagues[0]?.id ?? null);
  const [open, setOpen] = useState<string | null>(null);

  const inLeague = (t: TeamRow) => t.is_me || (leagueId ? t.league_ids.includes(leagueId) : true);
  const members = teams.filter(inLeague);
  const league = myLeagues.find((l) => l.id === leagueId);

  // Picks for this league, most-picked first (players in this match only).
  const counts = useMemo(() => {
    const c = new Map<string, { n: number; cap: number; vc: number }>();
    for (const t of members) for (const pid of t.player_ids) {
      const p = byId.get(pid); if (!p || !codes.includes(p.franchiseCode)) continue;
      const e = c.get(pid) ?? { n: 0, cap: 0, vc: 0 };
      e.n++; if (t.captain_id === pid) e.cap++; if (t.vice_captain_id === pid) e.vc++;
      c.set(pid, e);
    }
    return [...c.entries()].sort((a, b) => b[1].n - a[1].n || b[1].cap - a[1].cap);
  }, [members, byId, codes]);

  return (
    <>
      {locked && myLeagues.length > 0 && (
        <section className="card mt-5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold">Picks in {league?.name ?? "your leagues"}</h2>
            {myLeagues.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {myLeagues.map((l) => (
                  <button key={l.id} onClick={() => setLeagueId(l.id)}
                    className={`press rounded-full px-3 py-1 text-xs ${l.id === leagueId ? "bg-cyan/15 text-cyan ring-1 ring-cyan/40" : "bg-white/5 text-ink-2"}`}>{l.name}</button>
                ))}
              </div>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-2">Tap a player to see who picked him and who made him captain or vice-captain.</p>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {counts.map(([pid, c]) => {
              const p = byId.get(pid)!;
              return (
                <button key={pid} onClick={() => setOpen(pid)} className="press flex w-[5.5rem] shrink-0 flex-col items-center rounded-2xl bg-white/[.04] p-2 text-center ring-1 ring-white/10">
                  <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={44} />
                  <span className="mt-1.5 line-clamp-2 text-[11px] font-semibold leading-tight">{p.name}</span>
                  <span className="mt-1 text-[11px] font-bold text-cyan">{c.n}/{members.length}</span>
                  {(c.cap > 0 || c.vc > 0) && <span className="text-[10px] text-gold">{c.cap ? `${c.cap}C` : ""}{c.cap && c.vc ? " · " : ""}{c.vc ? `${c.vc}VC` : ""}</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {teams.length > 0 && (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {(locked ? members : teams).map((t) => (
            <TeamCard key={t.user_id} t={t} byId={byId} codes={codes} lineup={lineup} onTap={locked ? setOpen : null} />
          ))}
        </div>
      )}

      {open && (
        <PickSheet pid={open} p={byId.get(open)} members={members} leagueName={league?.name} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

function TeamCard({ t, byId, codes, lineup, onTap }: { t: TeamRow; byId: Map<string, BoardPlayer>; codes: string[]; lineup: Set<string> | null; onTap: ((pid: string) => void) | null }) {
  const xi = t.player_ids.map((pid) => byId.get(pid)).filter(Boolean) as BoardPlayer[];
  xi.sort((a, b) => Number(codes.includes(b.franchiseCode)) - Number(codes.includes(a.franchiseCode)));
  const twelfth = t.twelfth_man_id ? byId.get(t.twelfth_man_id) : null;
  return (
    <section className={`card p-4 ${t.booster ? `boost theme-${t.booster}` : ""}`}>
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold">{t.is_me ? "Your team" : t.display_name}</h2>
        {t.booster ? (
          <span className={`boost-badge badge-${t.booster} !text-xs`}><BoosterIcon power={t.booster} className="boost-icon" /> {POWER_LABEL[t.booster]}</span>
        ) : <span className="text-xs text-ink-2">No booster</span>}
      </header>
      <ul className="mt-3 divide-y divide-white/10">
        {xi.map((p) => {
          const inMatch = codes.includes(p.franchiseCode);
          const plays = inMatch && (!lineup || lineup.has(p.id));
          const boosted = plays && eligibleFor(t.booster, p, p.id === t.captain_id);
          const row = (
            <>
              <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={34} />
              <span className="min-w-0 flex-1 text-left">
                <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                  {p.name}
                  {boosted && t.booster && POWER_SHORT[t.booster] && <span className={`boost-badge badge-${t.booster}`}>{POWER_SHORT[t.booster]}</span>}
                </span>
                <span className="block truncate text-[11px] text-ink-2">{p.franchiseCode} · {ROLE_LABEL[p.role]}{plays ? "" : inMatch ? " · not in the XI" : " · not in this match"}</span>
              </span>
              {p.id === t.captain_id && <span className="num rounded-full bg-gold px-2 py-0.5 text-xs text-bg">C</span>}
              {p.id === t.vice_captain_id && <span className="num rounded-full bg-cyan px-2 py-0.5 text-xs text-bg">VC</span>}
            </>
          );
          return (
            <li key={p.id} className={plays ? "" : "opacity-40"}>
              {onTap && plays
                ? <button onClick={() => onTap(p.id)} className="press flex w-full items-center gap-3 py-2">{row}</button>
                : <div className="flex items-center gap-3 py-2">{row}</div>}
            </li>
          );
        })}
        {twelfth && (
          <li className="flex items-center gap-3 py-2">
            <PlayerAvatar name={twelfth.name} color={twelfth.franchiseColor} photo={twelfth.photo} size={34} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-semibold">{twelfth.name} <span className="boost-badge badge-twelfth_man"><BoosterIcon power="twelfth_man" /> 12TH MAN 2X</span></span>
              <span className="block text-[11px] text-ink-2">{twelfth.franchiseCode} · {ROLE_LABEL[twelfth.role]}{t.is_me ? " · only you can see this until the match ends" : ""}</span>
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}

function PickSheet({ pid, p, members, leagueName, onClose }: { pid: string; p?: BoardPlayer; members: TeamRow[]; leagueName?: string; onClose: () => void }) {
  if (!p) return null;
  const rows = members.map((t) => ({
    t, picked: t.player_ids.includes(pid), cap: t.captain_id === pid, vc: t.vice_captain_id === pid, twelfth: t.twelfth_man_id === pid,
  })).sort((a, b) => Number(b.cap) - Number(a.cap) || Number(b.vc) - Number(a.vc) || Number(b.picked || b.twelfth) - Number(a.picked || a.twelfth));
  const picked = rows.filter((r) => r.picked).length;
  const caps = rows.filter((r) => r.cap).length, vcs = rows.filter((r) => r.vc).length;
  const pct = members.length ? Math.round((picked / members.length) * 100) : 0;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center" onClick={onClose} role="dialog" aria-modal aria-label={`${p.name} picks`}>
      <div className="sheet-in max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0a1430] p-5 md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20 md:hidden" />
        <div className="flex items-center gap-3">
          <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={56} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-extrabold">{p.name}</p>
            <p className="text-xs text-ink-2">{p.franchiseCode} · {ROLE_LABEL[p.role]}{p.isOverseas ? " · Overseas" : ""}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="press flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-ink-2">✕</button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white/[.05] p-3"><p className="font-display text-2xl font-extrabold text-cyan">{picked}<span className="text-sm text-ink-2">/{members.length}</span></p><p className="text-[11px] text-ink-2">picked him</p></div>
          <div className="rounded-2xl bg-white/[.05] p-3"><p className="font-display text-2xl font-extrabold text-gold">{caps}</p><p className="text-[11px] text-ink-2">captain</p></div>
          <div className="rounded-2xl bg-white/[.05] p-3"><p className="font-display text-2xl font-extrabold text-cyan">{vcs}</p><p className="text-[11px] text-ink-2">vice-captain</p></div>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-white/10"><div className="h-1.5 rounded-full bg-gradient-to-r from-cyan to-gold" style={{ width: `${pct}%` }} /></div>
        <p className="mt-1.5 text-[11px] text-ink-2">{pct}% of {leagueName ?? "your league"}</p>

        <ul className="mt-4 divide-y divide-white/[.06]">
          {rows.map(({ t, picked, cap, vc, twelfth }) => (
            <li key={t.user_id} className={`flex items-center justify-between gap-3 py-2.5 text-sm ${picked || twelfth ? "" : "text-muted"}`}>
              <span className="truncate">{t.is_me ? "You" : t.display_name}</span>
              {cap ? <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-bg">Captain</span>
                : vc ? <span className="rounded-full bg-cyan px-2 py-0.5 text-xs font-bold text-bg">Vice-captain</span>
                : twelfth ? <span className="boost-badge badge-twelfth_man">12TH MAN</span>
                : picked ? <span className="text-xs text-win">✓ picked</span>
                : <span className="text-xs">not picked</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
