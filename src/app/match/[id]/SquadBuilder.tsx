"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { PoolPlayer } from "@/lib/data";
import { POWER_BLURB, POWER_LABEL, type Power } from "@/lib/powers";
import { blockReason, ROLE_LABEL, summarise, validateSquad, type Role, type SquadRules } from "@/lib/rules";
import { createClient } from "@/lib/supabase/client";

const ROLES: Role[] = ["WK", "BAT", "AR", "BOWL"];

interface Props {
  matchId: string;
  title: string;
  subtitle: string;
  scheduledStart: string;
  locked: boolean;
  rules: SquadRules;
  pool: PoolPlayer[];
  teamCodes: [string, string];
  saved: { playerIds: string[]; captainId: string; viceCaptainId: string; power: Power | null; twelfthManId: string | null } | null;
  /** Powers still available for this match (already excludes ones spent in other matches). */
  powersOpen: Record<Power, boolean>;
  powersAllowedHere: boolean;
  multipliers: { captain: number; viceCaptain: number } | null;
}

const POWERS: Power[] = ["foreign_2x", "indian_2x", "twelfth_man"];

export default function SquadBuilder(props: Props) {
  const { rules, pool, locked } = props;
  const router = useRouter();
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);
  const [picked, setPicked] = useState<string[]>(props.saved?.playerIds ?? []);
  const [captain, setCaptain] = useState<string | null>(props.saved?.captainId ?? null);
  const [vice, setVice] = useState<string | null>(props.saved?.viceCaptainId ?? null);
  const [power, setPower] = useState<Power | null>(props.saved?.power ?? null);
  const [twelfth, setTwelfth] = useState<string | null>(props.saved?.twelfthManId ?? null);
  const [twelfthQuery, setTwelfthQuery] = useState("");
  const [step, setStep] = useState<"pick" | "captain">(props.saved && !locked ? "pick" : props.saved ? "captain" : "pick");
  const [role, setRole] = useState<Role | "ALL">("ALL");
  const [team, setTeam] = useState<string>("ALL");
  const [origin, setOrigin] = useState<"ALL" | "IND" | "OS">("ALL");
  const [query, setQuery] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const selected = picked.map((id) => byId.get(id)!).filter(Boolean);
  const s = summarise(selected, rules);
  const full = s.count === rules.squadSize;
  const squadErrors = validateSquad(selected, rules);
  const finalErrors = [
    ...validateSquad(selected, rules, captain, vice),
    ...(power === "twelfth_man" && !twelfth ? ["Choose your 12TH MAN"] : []),
  ];
  const twelfthPlayer = twelfth ? byId.get(twelfth) ?? null : null;
  const twelfthOptions = pool.filter((p) => !picked.includes(p.id) &&
    (!twelfthQuery || p.name.toLowerCase().includes(twelfthQuery.toLowerCase())));

  const visible = pool.filter((p) =>
    (role === "ALL" || p.role === role) &&
    (team === "ALL" || p.franchiseCode === team) &&
    (origin === "ALL" || (origin === "OS" ? p.isOverseas : !p.isOverseas)) &&
    (!query || p.name.toLowerCase().includes(query.toLowerCase())));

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
    const { error } = await createClient().rpc("save_fantasy_team", {
      p_match_id: props.matchId, p_player_ids: picked, p_captain_id: captain, p_vice_captain_id: vice,
      p_power: power, p_twelfth_man_id: power === "twelfth_man" ? twelfth : null,
    });
    setSaving(false);
    if (error) { setFlash(error.message); return; }
    setSavedMsg("Team saved. You can edit it until the scheduled start.");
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
      <div className="sticky top-0 z-20 -mx-4 mb-2 flex items-center justify-between border-b border-line bg-bg/95 px-4 py-2 text-sm backdrop-blur md:hidden">
        <span><span className="num">{s.count}/{rules.squadSize}</span> <span className="text-ink-2">players</span></span>
        <span><span className={`num ${s.creditsLeft < 0 ? "text-loss" : "text-gold"}`}>{s.creditsLeft.toFixed(1)}</span> <span className="text-ink-2">cr left</span></span>
        <span><span className="num">{s.overseas}/{rules.maxOverseas}</span> <span className="text-ink-2">OS</span></span>
      </div>
      {/* Header + live counters */}
      <div className="card z-20 p-4 md:sticky md:top-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-extrabold">{props.title}</h1>
            <p className="text-xs text-ink-2">{props.subtitle}</p>
          </div>
          <span className={`chip ${locked ? "!border-loss/50 !text-loss" : "!border-cyan/40 !text-cyan"}`}>
            {locked ? "Locked" : "Locks at scheduled start"}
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
          {props.teamCodes.map((c) => (
            <span key={c} className={`chip !py-0.5 ${(s.byFranchise[c] ?? 0) > rules.maxFromOneTeam ? "!text-loss" : ""}`}>
              {c} {s.byFranchise[c] ?? 0}/{rules.maxFromOneTeam}
            </span>
          ))}
        </div>
        {flash && <p role="alert" className="mt-3 rounded-lg bg-loss/10 px-3 py-2 text-sm text-loss">{flash}</p>}
        {savedMsg && <p className="mt-3 rounded-lg bg-win/10 px-3 py-2 text-sm text-win">{savedMsg}</p>}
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
                <button key={c} className="chip" data-on={team === c} onClick={() => setTeam(c)}>{c === "ALL" ? "Both teams" : c}</button>
              ))}
              {(["ALL", "IND", "OS"] as const).map((o) => (
                <button key={o} className="chip" data-on={origin === o} onClick={() => setOrigin(o)}>
                  {o === "ALL" ? "Indian + overseas" : o === "IND" ? "Indian" : "Overseas"}
                </button>
              ))}
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search player"
                className="min-w-40 flex-1 rounded-full border border-line bg-transparent px-3 py-1 text-sm outline-none focus:border-cyan" />
            </div>
          </div>

          {/* Player list */}
          <ul className="mt-3 flex flex-col gap-2">
            {visible.map((p) => {
              const on = picked.includes(p.id);
              const why = on ? null : blockReason(selected, p, rules);
              return (
                <li key={p.id}>
                  <button onClick={() => toggle(p)} disabled={locked}
                    className={`card flex w-full items-center gap-3 p-3 text-left transition-all ${
                      on ? "!border-gold shadow-[0_0_0_1px_var(--color-gold),0_0_24px_-6px_var(--color-gold)]" : why ? "opacity-55" : "hover:!border-cyan/50"}`}>
                    <PlayerAvatar name={p.name} color={p.franchiseColor} photo={p.photo} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="truncate text-xs text-ink-2">
                        {p.franchiseCode} · {ROLE_LABEL[p.role]}{!p.roleVerified && " (unverified)"}
                        {p.isOverseas ? <span className="text-cyan"> · ✈ Overseas</span> : " · Indian"}
                      </p>
                      {why && <p className="truncate text-[11px] text-muted">{why}</p>}
                    </div>
                    <div className="text-right">
                      <p className="num text-lg text-gold">{p.credits.toFixed(1)}</p>
                      <p className="text-[10px] uppercase text-ink-2">credits</p>
                    </div>
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full border text-lg ${on ? "border-gold bg-gold text-bg" : "border-line text-ink-2"}`}>
                      {on ? "✓" : "+"}
                    </span>
                  </button>
                </li>
              );
            })}
            {visible.length === 0 && <li className="card p-5 text-sm text-ink-2">No players match these filters.</li>}
          </ul>

          {!locked && (
            <div className="sticky bottom-[4.5rem] z-20 -mx-4 mt-4 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-xl md:border">
              <button className="btn btn-gold w-full shadow-lg" disabled={!full || squadErrors.length > 0}
                onClick={() => { setStep("captain"); setFlash(null); }}>
                {full ? (squadErrors.length ? squadErrors[0] : "Next: choose captain & vice-captain") : `Select ${rules.squadSize - s.count} more player${rules.squadSize - s.count === 1 ? "" : "s"}`}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mt-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">{locked ? "Your locked XI" : "Captain (C) & vice-captain (VC)"}</h2>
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
                  <p className="truncate font-semibold">{p.name}</p>
                  <p className="text-xs text-ink-2">{p.franchiseCode} · {ROLE_LABEL[p.role]} · {p.credits.toFixed(1)} cr</p>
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
            <h2 className="font-display text-lg font-bold">Super Power <span className="text-sm font-normal text-ink-2">· optional</span></h2>
            <p className="mt-1 text-sm text-ink-2">
              {props.powersAllowedHere
                ? "Each power can be used once a season, in league matches only. One power per match."
                : "Powers can't be used in the playoffs."}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button disabled={locked} onClick={() => { setPower(null); setSavedMsg(null); }}
                className={`card p-3 text-left ${power === null ? "glow-cyan" : ""}`}>
                <p className="font-semibold">No power</p>
                <p className="text-xs text-ink-2">Save your powers for a bigger match.</p>
              </button>
              {POWERS.map((pw) => {
                const open = props.powersAllowedHere && (props.powersOpen[pw] || props.saved?.power === pw);
                const on = power === pw;
                return (
                  <button key={pw} disabled={locked || !open} onClick={() => { setPower(pw); setSavedMsg(null); }}
                    className={`card p-3 text-left transition ${on ? "glow-gold" : ""} ${open ? "" : "opacity-45"}`}>
                    <p className="font-semibold">{pw === "twelfth_man" ? "🤫 " : "⚡ "}{POWER_LABEL[pw]}</p>
                    <p className="text-xs text-ink-2">{open ? POWER_BLURB[pw] : props.powersAllowedHere ? "Already used this season." : "Not available in the playoffs."}</p>
                  </button>
                );
              })}
            </div>

            {power === "twelfth_man" && (
              <div className="card mt-3 p-4">
                <p className="text-sm font-semibold">Your secret 12TH MAN</p>
                <p className="text-xs text-ink-2">Anyone from either team who isn&apos;t in your XI. No credits needed. Only you can see this until the match ends.</p>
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
            <div className="sticky bottom-[4.5rem] z-20 -mx-4 mt-4 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-xl md:border">
              <button className="btn btn-gold w-full shadow-lg" disabled={saving || finalErrors.length > 0} onClick={save}>
                {saving ? "Saving…" : finalErrors.length ? finalErrors[0] : props.saved ? "Save changes" : "Save team"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
