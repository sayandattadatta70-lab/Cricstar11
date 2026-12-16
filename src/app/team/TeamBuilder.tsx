"use client";
import BoosterIcon from "@/components/BoosterIcon";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerStatsSheet from "@/components/PlayerStatsSheet";
import XIPreview from "./XIPreview";
import type { PoolPlayer } from "@/lib/data";
import { eligibleFor, POWER_BLURB, POWER_LABEL, POWER_SHORT, POWERS, type Power } from "@/lib/powers";
import { blockReason, ROLE_LABEL, summarise, validateSquad, type Role, type SquadRules } from "@/lib/rules";
import { createClient } from "@/lib/supabase/client";

const ROLES: Role[] = ["WK", "BAT", "AR", "BOWL"];

export interface SeasonStatus {
  next: { id: string; label: string; start: string; codes: [string, string]; stageLabel: string;
    lineup: { xi: string[]; subs: string[] } | null } | null;    // set once the toss has happened
  seasonOver: boolean;
  phase: "pre" | "league" | "playoff";
  baseline: string[] | null;
  subs: { limit: number; used: number } | null;
  boosters: Record<Power, { allowed: number; used: number }>;
}

interface Props {
  tournamentId: string;
  rules: SquadRules;
  pool: PoolPlayer[];
  totals: Record<string, { points: number; matches: number }>;
  teamCodes: string[];
  status: SeasonStatus;
  saved: { playerIds: string[]; captainId: string; viceCaptainId: string; power: Power | null; twelfthManId: string | null } | null;
  multipliers: { captain: number; viceCaptain: number } | null;
}


export default function TeamBuilder(props: Props) {
  const { rules, pool, status } = props;
  const locked = status.seasonOver;
  const nextCodes: string[] = status.next?.codes ?? [];
  const lineup = status.next?.lineup ?? null;
  // After the toss: is this player in the next match's Playing XI, an impact sub, or left out?
  const lineupState = (p: PoolPlayer): "xi" | "sub" | "out" | null =>
    !lineup || !nextCodes.includes(p.franchiseCode) ? null : lineup.xi.includes(p.id) ? "xi" : lineup.subs.includes(p.id) ? "sub" : "out";
  const router = useRouter();
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);
  const [picked, setPicked] = useState<string[]>(props.saved?.playerIds ?? []);
  const [captain, setCaptain] = useState<string | null>(props.saved?.captainId ?? null);
  const [vice, setVice] = useState<string | null>(props.saved?.viceCaptainId ?? null);
  const [power, setPower] = useState<Power | null>(props.saved?.power ?? null);
  const [twelfth, setTwelfth] = useState<string | null>(props.saved?.twelfthManId ?? null);
  const [twelfthQuery, setTwelfthQuery] = useState("");
  const [step, setStep] = useState<"pick" | "captain">("pick");
  const [role, setRole] = useState<Role | "ALL">("ALL");
  const [team, setTeam] = useState<string>("ALL");
  const [origin, setOrigin] = useState<"ALL" | "IND" | "OS">("ALL");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"points" | "credits_hi" | "credits_lo" | "value" | "name">("points");
  const [only, setOnly] = useState<"ALL" | "NEXT" | "PICKED" | "SCORED" | "LINEUP">("ALL");
  const [statsFor, setStatsFor] = useState<PoolPlayer | null>(null);
  const [preview, setPreview] = useState(false);
  const pts = (id: string) => props.totals[id]?.points ?? 0;
  const [flash, setFlash] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const selected = picked.map((id) => byId.get(id)!).filter(Boolean);
  // Net substitutions against the team locked at the last deadline (none before Match 1).
  const changes = status.baseline ? picked.filter((id) => !status.baseline!.includes(id)).length : 0;
  // Wild Card and Free Hit make this deadline's changes free.
  const freeChanges = power === "wild_card" || power === "free_hit";
  const subsThis = freeChanges ? 0 : changes;
  const subsLeft = status.subs ? status.subs.limit - status.subs.used - subsThis : null;
  const s = summarise(selected, rules);
  const full = s.count === rules.squadSize;
  const squadErrors = validateSquad(selected, rules);
  const finalErrors = [
    ...validateSquad(selected, rules, captain, vice),
    ...(power === "twelfth_man" && !twelfth ? ["Choose your 12TH MAN"] : []),
    ...(subsLeft !== null && subsLeft < 0 ? [`Not enough substitutions (${-subsLeft} over)`] : []),
  ];
  const twelfthPlayer = twelfth ? byId.get(twelfth) ?? null : null;
  const twelfthOptions = pool.filter((p) => !picked.includes(p.id) && nextCodes.includes(p.franchiseCode) &&
    (!twelfthQuery || p.name.toLowerCase().includes(twelfthQuery.toLowerCase())));

  const visible = pool.filter((p) =>
    (role === "ALL" || p.role === role) &&
    (team === "ALL" || p.franchiseCode === team) &&
    (origin === "ALL" || (origin === "OS" ? p.isOverseas : !p.isOverseas)) &&
    (!query || p.name.toLowerCase().includes(query.toLowerCase())) &&
    (only === "ALL" || (only === "NEXT" ? nextCodes.includes(p.franchiseCode) : only === "PICKED" ? picked.includes(p.id)
      : only === "LINEUP" ? ["xi", "sub"].includes(lineupState(p) ?? "") : pts(p.id) !== 0)))
    .sort((a, b) =>
      sort === "points" ? pts(b.id) - pts(a.id) || b.credits - a.credits :
      sort === "credits_hi" ? b.credits - a.credits :
      sort === "credits_lo" ? a.credits - b.credits :
      sort === "value" ? pts(b.id) / b.credits - pts(a.id) / a.credits || b.credits - a.credits :
      a.name.localeCompare(b.name));

  function toggle(p: PoolPlayer) {
    if (locked) return;
    setSavedMsg(null);
    if (picked.includes(p.id)) {
      setPicked(picked.filter((x) => x !== p.id));
      if (captain === p.id) setCaptain(null);
      if (vice === p.id) setVice(null);
      setFlash(null);
      return;
    }
    if (twelfth === p.id) {
      setFlash(`${p.name} is your 12TH MAN. Change your 12TH MAN first.`);
      return;
    }
    const why = blockReason(selected, p, rules);
    if (why) { setFlash(why); return; }
    setPicked([...picked, p.id]);
    setFlash(null);
  }

  async function save() {
    setSaving(true);
    setFlash(null);
    const { error } = await createClient().rpc("save_season_team", {
      p_tournament_id: props.tournamentId, p_player_ids: picked, p_captain_id: captain, p_vice_captain_id: vice,
      p_booster: power, p_twelfth_man_id: power === "twelfth_man" ? twelfth : null,
    });
    setSaving(false);
    if (error) { setFlash(error.message); return; }
    setSavedMsg(status.next ? `Team saved for ${status.next.label}. It carries on to later matches until you change it.` : "Team saved.");
    router.refresh();
  }

  const Stat = ({ label, value, warn }: { label: string; value: string; warn?: boolean }) => (
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-wider text-ink-2">{label}</p>
      <p className={`num text-xl ${warn ? "text-loss" : ""}`}>{value}</p>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-6">
      {/* Compact sticky counters on mobile */}
      <div className="sticky top-[52px] z-20 -mx-4 mb-2 flex items-center justify-between border-b border-line bg-bg/95 px-4 py-2 text-sm backdrop-blur md:hidden">
        <span><span className="num">{s.count}/{rules.squadSize}</span> <span className="text-ink-2">players</span></span>
        <span><span className={`num ${s.creditsLeft < 0 ? "text-loss" : "text-gold"}`}>{s.creditsLeft.toFixed(1)}</span> <span className="text-ink-2">cr left</span></span>
        <span><span className="num">{s.overseas}/{rules.maxOverseas}</span> <span className="text-ink-2">OS</span></span>
        {status.baseline && subsLeft !== null && <span><span className={`num ${subsLeft < 0 ? "text-loss" : "text-cyan"}`}>{subsLeft}</span> <span className="text-ink-2">subs</span></span>}
      </div>
      {/* Header + live counters */}
      <div className="card z-20 p-4 md:sticky md:top-[60px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-extrabold">My Team · IPL 2027</h1>
            <p className="text-xs text-ink-2">
              {locked ? "The season is over." : status.next
                ? `Next deadline: ${status.next.label} · ${status.next.start}${status.next.stageLabel ? ` · ${status.next.stageLabel}` : ""}`
                : "Fixtures aren't out yet. Build your team now; changes are free until Match 1."}
            </p>
            {lineup && (() => {
              const mine = selected.filter((p) => nextCodes.includes(p.franchiseCode));
              const out = mine.filter((p) => lineupState(p) === "out");
              return (
                <p className={`mt-1 text-xs font-semibold ${out.length ? "text-loss" : "text-win"}`}>
                  Toss done · lineups announced. {out.length
                    ? `${out.length} of your players ${out.length === 1 ? "isn't" : "aren't"} playing: ${out.map((p) => p.name).join(", ")}.`
                    : `All ${mine.length} of your players from this match are playing.`}
                </p>
              );
            })()}
          </div>
          <span className={`chip ${subsLeft !== null && subsLeft < 0 ? "!border-loss/50 !text-loss" : "!border-cyan/40 !text-cyan"}`}>
            {freeChanges && status.baseline
              ? `${POWER_LABEL[power!]}: ${changes} free change${changes === 1 ? "" : "s"}`
              : status.baseline && status.subs
              ? `${subsThis} sub${subsThis === 1 ? "" : "s"} now · ${Math.max(subsLeft ?? 0, 0)}/${status.subs.limit} left${status.phase === "playoff" ? " (playoffs)" : ""}`
              : "Unlimited changes before Match 1"}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-4">
          <Stat label="Players" value={`${s.count}/${rules.squadSize}`} />
          <Stat label="Credits left" value={s.creditsLeft.toFixed(1)} warn={s.creditsLeft < 0} />
          <Stat label="Indian" value={`${s.indian}`} />
          <Stat label="Overseas" value={`${s.overseas}/${rules.maxOverseas}`} />
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${(s.count / rules.squadSize) * 100}%` }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
          {ROLES.map((r) => (
            <span key={r} className={`chip !py-0.5 ${s.byRole[r] >= rules.minByRole[r] ? "!border-win/40 !text-win" : ""}`}>
              {r} {s.byRole[r]} (min {rules.minByRole[r]})
            </span>
          ))}
          {Object.entries(s.byFranchise).filter(([, n]) => n >= rules.maxFromOneTeam - 1).map(([c, n]) => (
            <span key={c} className={`chip !py-0.5 ${n > rules.maxFromOneTeam ? "!text-loss" : ""}`}>
              {c} {n}/{rules.maxFromOneTeam}
            </span>
          ))}
        </div>
      </div>

      {step === "pick" ? (
        <>
          {/* Filters */}
          <div className="mt-4 flex flex-col gap-2">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(["ALL", ...ROLES] as const).map((r) => (
                <button key={r} className="chip" data-on={role === r} onClick={() => setRole(r)}>
                  {r === "ALL" ? "All" : ROLE_LABEL[r]}
                </button>
              ))}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {["ALL", ...props.teamCodes].map((c) => (
                <button key={c} className="chip" data-on={team === c} onClick={() => setTeam(c)}>{c === "ALL" ? "All teams" : c}</button>
              ))}
              {(["ALL", "IND", "OS"] as const).map((o) => (
                <button key={o} className="chip" data-on={origin === o} onClick={() => setOrigin(o)}>
                  {o === "ALL" ? "Indian + overseas" : o === "IND" ? "Indian" : "Overseas"}
                </button>
              ))}
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search player"
                className="min-w-40 flex-1 rounded-full border border-line bg-transparent px-3 py-1 text-sm outline-none focus:border-cyan" />
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <label className="flex shrink-0 items-center gap-1.5 rounded-full border border-cyan/40 bg-cyan/[.08] px-3 py-1 text-sm text-cyan">
                <span aria-hidden>⇅</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort players"
                  className="bg-transparent text-sm text-cyan outline-none [&>option]:bg-[#0a1430] [&>option]:text-ink">
                  <option value="points">Points: high to low</option>
                  <option value="value">Value: points per credit</option>
                  <option value="credits_hi">Credits: high to low</option>
                  <option value="credits_lo">Credits: low to high</option>
                  <option value="name">Name: A to Z</option>
                </select>
              </label>
              {([["ALL", "All players"], ...(lineup ? [["LINEUP", "▶ Announced lineup"]] as const : []), ["NEXT", "Plays next match"], ["SCORED", "Has scored points"], ["PICKED", "My selection"]] as const).map(([k, l]) => (
                <button key={k} className="chip shrink-0" data-on={only === k} onClick={() => setOnly(k)}>{l}</button>
              ))}
            </div>
          </div>

          {/* Player list */}
          <ul className="mt-3 flex flex-col gap-2">
            {visible.map((p) => {
              const on = picked.includes(p.id);
              const why = on ? null : blockReason(selected, p, rules);
              return (
                <li key={p.id} className="relative">
                  <button onClick={() => toggle(p)} disabled={locked}
                    className={`card flex w-full items-center gap-3 p-3 text-left transition-all ${
                      on ? "!border-gold shadow-[0_0_0_1px_var(--color-gold),0_0_24px_-6px_var(--color-gold)]" : why ? "opacity-55" : "hover:!border-cyan/50"}`}>
                    <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate font-semibold">
                        <span className="truncate">{p.name}</span>
                        {lineupState(p) === "xi" && <span className="shrink-0 rounded-full bg-win/20 px-1.5 py-0.5 text-[10px] font-bold text-win">▶ PLAYING</span>}
                        {lineupState(p) === "sub" && <span className="shrink-0 rounded-full bg-cyan/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan">IMPACT SUB</span>}
                        {lineupState(p) === "out" && <span className="shrink-0 rounded-full bg-loss/15 px-1.5 py-0.5 text-[10px] font-bold text-loss">NOT PLAYING</span>}
                      </p>
                      <p className="truncate text-xs text-ink-2">
                        {p.franchiseCode} · {ROLE_LABEL[p.role]}{!p.roleVerified && " (unverified)"}
                        {p.isOverseas ? <span className="text-cyan"> · ✈ Overseas</span> : " · Indian"}
                        {nextCodes.includes(p.franchiseCode) && !lineup && <span className="text-win"> · plays next</span>}
                        {on && status.baseline && !status.baseline.includes(p.id) && <span className="text-gold"> · sub</span>}
                      </p>
                      {why && <p className="truncate text-[11px] text-muted">{why}</p>}
                    </div>
                    <div className="w-14 text-right">
                      <p className="num text-lg">{pts(p.id).toFixed(0)}</p>
                      <p className="text-[10px] uppercase text-ink-2">{props.totals[p.id]?.matches ?? 0} m · pts</p>
                    </div>
                    <div className="w-12 text-right">
                      <p className="num text-lg text-gold">{p.credits.toFixed(1)}</p>
                      <p className="text-[10px] uppercase text-ink-2">credits</p>
                    </div>
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full border text-lg ${on ? "border-gold bg-gold text-bg" : "border-line text-ink-2"}`}>
                      {on ? "✓" : "+"}
                    </span>
                  </button>
                  {/* Tap the photo for real stats and points, match by match */}
                  <button onClick={() => setStatsFor(p)} aria-label={`${p.name}: stats and points`}
                    className="press absolute left-3 top-1/2 h-11 w-11 -translate-y-1/2 rounded-full">
                    <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-cyan text-[9px] font-black text-bg">i</span>
                  </button>
                </li>
              );
            })}
            {visible.length === 0 && <li className="card p-5 text-sm text-ink-2">No players match these filters.</li>}
          </ul>

          {!locked && (
            <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 -mx-4 mt-4 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-xl md:border">
              {flash && <p role="alert" className="mb-2 rounded-lg bg-loss/15 px-3 py-2 text-sm text-loss">{flash}</p>}
              {savedMsg && <p role="status" className="mb-2 rounded-lg bg-win/15 px-3 py-2 text-sm font-semibold text-win">✓ {savedMsg}</p>}
              <div className="flex gap-2">
              <button className="btn btn-ghost shrink-0 px-4" disabled={picked.length === 0} onClick={() => setPreview(true)}>Preview XI</button>
              <button className="btn btn-gold min-w-0 flex-1 shadow-lg" disabled={!full || squadErrors.length > 0}
                onClick={() => { setStep("captain"); setFlash(null); setSavedMsg(null); }}>
                <span className="truncate">{full ? (squadErrors.length ? squadErrors[0] : "Next: C, VC & booster") : `Select ${rules.squadSize - s.count} more player${rules.squadSize - s.count === 1 ? "" : "s"}`}</span>
              </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mt-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">{locked ? "Your final XI" : "Captain (C) & vice-captain (VC)"}</h2>
            {!locked && <button className="btn btn-ghost text-sm" onClick={() => setStep("pick")}>Edit players</button>}
          </div>
          {!locked && props.multipliers && (
            <p className="mt-1 text-sm text-ink-2">
              Captain scores {props.multipliers.captain}x, vice-captain {props.multipliers.viceCaptain}x.
            </p>
          )}
          <ul className="mt-3 flex flex-col gap-2">
            {selected.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role)).map((p) => (
              <li key={p.id} className="card flex items-center gap-3 p-3">
                <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-semibold">
                    {p.name}
                    {power && eligibleFor(power, p, p.id === captain) && POWER_SHORT[power] && <span className={`boost-badge badge-${power}`}>{POWER_SHORT[power]}{nextCodes.includes(p.franchiseCode) ? "" : " · not playing next"}</span>}
                  </p>
                  <p className="text-xs text-ink-2">{p.franchiseCode} · {ROLE_LABEL[p.role]} · {p.credits.toFixed(1)} cr{nextCodes.includes(p.franchiseCode) ? " · plays next" : ""}</p>
                </div>
                {(["C", "VC"] as const).map((k) => {
                  const isOn = k === "C" ? captain === p.id : vice === p.id;
                  return (
                    <button key={k} disabled={locked} aria-pressed={isOn}
                      onClick={() => {
                        setSavedMsg(null);
                        if (k === "C") { setCaptain(p.id); if (vice === p.id) setVice(null); }
                        else { setVice(p.id); if (captain === p.id) setCaptain(null); }
                      }}
                      className={`num flex h-10 w-10 items-center justify-center rounded-full border text-sm ${
                        isOn ? (k === "C" ? "border-gold bg-gold text-bg" : "border-cyan bg-cyan text-bg") : "border-line text-ink-2"}`}>
                      {k}
                    </button>
                  );
                })}
              </li>
            ))}
          </ul>
          <section className="mt-6">
            <h2 className="font-display text-lg font-bold">Booster for {status.next?.label ?? "the next match"} <span className="text-sm font-normal text-ink-2">· optional</span></h2>
            <p className="mt-1 text-sm text-ink-2">
              {status.next
                ? "Each booster can be used once a season, one per match. It applies to the next match only. Used boosters aren't refunded if a match is abandoned. Once the match locks, everyone in your leagues sees your team in the booster's theme."
                : "Boosters unlock once the fixtures are out."}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button disabled={locked} onClick={() => { setPower(null); setSavedMsg(null); }}
                className={`card p-3 text-left ${power === null ? "glow-cyan" : ""}`}>
                <p className="font-semibold">No power</p>
                <p className="text-xs text-ink-2">Save your powers for a bigger match.</p>
              </button>
              {POWERS.map((pw) => {
                const b = status.boosters[pw];
                const open = !!status.next && !!b && b.used < b.allowed;
                const on = power === pw;
                return (
                  <button key={pw} disabled={locked || !open} onClick={() => { setPower(pw); setSavedMsg(null); }}
                    className={`card p-3 text-left transition ${on ? `boost theme-${pw}` : ""} ${open ? "" : "opacity-45"}`}>
                    <p className="flex items-center gap-2.5 font-semibold"><BoosterIcon power={pw} tile className={on ? "boost-icon" : ""} /> {POWER_LABEL[pw]}</p>
                    <p className="text-xs text-ink-2">{open ? POWER_BLURB[pw] : status.next ? "Already used this season." : "Available once fixtures are out."}</p>
                  </button>
                );
              })}
            </div>

            {power === "twelfth_man" && (
              <div className="card mt-3 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold"><BoosterIcon power="twelfth_man" /> Your secret 12TH MAN</p>
                <p className="text-xs text-ink-2">Anyone from {nextCodes.join(" or ")} who isn&apos;t in your XI. No credits needed. Only you can see this until the match ends.</p>
                {twelfthPlayer && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl bg-gold/10 p-2">
                    <PlayerAvatar name={twelfthPlayer.name} color={twelfthPlayer.franchiseColor} photo={twelfthPlayer.photo} size={40} />
                    <span className="flex-1 font-semibold">{twelfthPlayer.name} <span className="text-xs text-ink-2">{twelfthPlayer.franchiseCode} · {ROLE_LABEL[twelfthPlayer.role]}</span></span>
                    <span className="num text-gold">2x</span>
                  </div>
                )}
                {!locked && (
                  <>
                    <input value={twelfthQuery} onChange={(e) => setTwelfthQuery(e.target.value)} placeholder="Search players outside your XI"
                      className="input mt-3 py-1.5 text-sm" />
                    <ul className="mt-2 max-h-64 overflow-y-auto">
                      {twelfthOptions.map((p) => (
                        <li key={p.id}>
                          <button onClick={() => { setTwelfth(p.id); setSavedMsg(null); }}
                            className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left ${twelfth === p.id ? "bg-white/[.08]" : "hover:bg-white/[.04]"}`}>
                            <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={32} />
                            <span className="flex-1 truncate text-sm">{p.name}</span>
                            <span className="text-xs text-ink-2">{p.franchiseCode} · {ROLE_LABEL[p.role]}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </section>
          {!locked && (
            <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 -mx-4 mt-4 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-xl md:border">
              {flash && <p role="alert" className="mb-2 rounded-lg bg-loss/15 px-3 py-2 text-sm text-loss">{flash}</p>}
              {savedMsg && <p role="status" className="mb-2 rounded-lg bg-win/15 px-3 py-2 text-sm font-semibold text-win">✓ {savedMsg}</p>}
              <div className="flex gap-2">
              <button className="btn btn-ghost shrink-0 px-4" disabled={picked.length === 0} onClick={() => setPreview(true)}>Preview XI</button>
              <button className="btn btn-gold min-w-0 flex-1 shadow-lg" disabled={saving || finalErrors.length > 0} onClick={save}>
                <span className="truncate">{saving ? "Saving…" : finalErrors.length ? finalErrors[0] : props.saved ? (subsThis ? `Save · uses ${subsThis} sub${subsThis === 1 ? "" : "s"}` : "Save changes") : "Save team"}</span>
              </button>
              </div>
            </div>
          )}
        </>
      )}
      {statsFor && <PlayerStatsSheet p={statsFor} onClose={() => setStatsFor(null)} />}
      {preview && (
        <XIPreview players={selected} captain={captain} vice={vice}
          power={power} twelfth={twelfthPlayer} onClose={() => setPreview(false)} />
      )}
    </div>
  );
}
