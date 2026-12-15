"use client";
import { useEffect, useState } from "react";

// Landing hero: our night-cricket shots (fireworks, stadiums, aerial overview, crowd, trophy)
// play in a random order, each with a slow, full zoom so it feels like a live broadcast.
const DEFAULT_SHOTS = ["fireworks", "stadium", "aerial", "crowd-lights", "crowd", "trophy"];
const HOLD = 6500;               // ms each shot is on screen before the crossfade starts
const ZOOM = "10s";              // the move runs through the crossfade so the camera never stops

function shuffle(a: number[], avoidFirst?: number) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  if (avoidFirst !== undefined && r[0] === avoidFirst) [r[0], r[1]] = [r[1], r[0]];
  return r;
}
// Camera moves: [start scale, end scale, pan x, pan y, tilt, focus x, focus y]
type Move = [number, number, string, string, string, string, string];
const MOVES: Move[] = [
  [1.0, 1.45, "-2%", "-2%", "0deg", "55%", "40%"],     // slow push-in toward the floodlights
  [1.0, 1.5, "2%", "-1%", "-1.2deg", "45%", "45%"],    // push-in with a gentle tilt
  [1.48, 1.06, "0%", "0%", "0deg", "50%", "50%"],      // pull-back reveal
  [1.25, 1.35, "-6%", "-1%", "0deg", "50%", "50%"],    // sideways tracking pan
  [1.25, 1.35, "6%", "-1%", "0.8deg", "50%", "50%"],   // tracking pan the other way
  [1.05, 1.42, "0%", "-4%", "0deg", "50%", "30%"],     // crane up into the sky
];

export default function HeroBackdrop({ shots: SHOTS = DEFAULT_SHOTS }: { shots?: string[] }) {
  const [cur, setCur] = useState<number | null>(null);
  const [prev, setPrev] = useState<number | null>(null);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const [move, setMove] = useState<Record<number, Move>>({});

  useEffect(() => {
    let order = shuffle(SHOTS.map((_, i) => i));
    let k = 0, last: number | null = null;
    const show = (i: number) => {
      setPrev(last); setCur(i); last = i;
      setMove((d) => ({ ...d, [i]: MOVES[Math.floor(Math.random() * MOVES.length)] }));
      // Load this shot and the next one only.
      const nxt = order[k + 1] ?? order[0];
      setSeen((s) => new Set(s).add(i).add(nxt));
    };
    show(order[0]);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      k++;
      if (k >= order.length) { order = shuffle(order, last ?? undefined); k = 0; }
      show(order[k]);
    }, HOLD);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [SHOTS.join(",")]);

  return (
    <div aria-hidden className="hero-backdrop absolute inset-0 overflow-hidden bg-[#03060f]">
      {SHOTS.map((s, i) => {
        const cls = i === cur ? "on" : i === prev ? "on out" : "";
        const [s0, s1, dx, dy, rot, ox, oy] = move[i] ?? MOVES[0];
        return (
          <picture key={s} className={`hero-shot ${cls}`}
            style={{ "--zoom": ZOOM, "--s0": s0, "--s1": s1, "--dx": dx, "--dy": dy, "--rot": rot, "--ox": ox, "--oy": oy } as React.CSSProperties}>
            {seen.has(i) && (<>
              <source media="(max-width: 640px)" srcSet={`/hero/${s}-sm.webp`} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/hero/${s}.webp`} alt="" decoding="async" fetchPriority={i === cur ? "high" : "low"} />
            </>)}
          </picture>
        );
      })}
      <div className="reel-glare" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,6,15,.42)_0%,rgba(3,6,15,.15)_45%,rgba(3,6,15,.3)_100%)] md:bg-[linear-gradient(90deg,rgba(3,6,15,.75)_0%,rgba(3,6,15,.45)_38%,rgba(3,6,15,.05)_70%,rgba(3,6,15,.15)_100%)]" />
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#03060f] to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent to-[#03060f]" />
    </div>
  );
}
