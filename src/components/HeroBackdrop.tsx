"use client";
import { useEffect, useState } from "react";

// Landing hero: our night-cricket shots (fireworks, stadiums, aerial overview, crowd, trophy)
// play in a random order, each with a slow, full zoom so it feels like a live broadcast.
const SHOTS = ["fireworks", "stadium", "aerial", "crowd-lights", "crowd", "trophy"];
const HOLD = 7000;               // ms each shot is on screen before the crossfade starts
const ZOOM = "9.5s";             // zoom runs through the crossfade so motion never stops

function shuffle(a: number[], avoidFirst?: number) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  if (avoidFirst !== undefined && r[0] === avoidFirst) [r[0], r[1]] = [r[1], r[0]];
  return r;
}
const DRIFT = [["-3%", "-2%"], ["3%", "-2%"], ["-2%", "2%"], ["2%", "1.5%"], ["0%", "-3%"], ["-3%", "0%"]];

export default function HeroBackdrop() {
  const [cur, setCur] = useState<number | null>(null);
  const [prev, setPrev] = useState<number | null>(null);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const [drift, setDrift] = useState<Record<number, string[]>>({});

  useEffect(() => {
    let order = shuffle(SHOTS.map((_, i) => i));
    let k = 0, last: number | null = null;
    const show = (i: number) => {
      setPrev(last); setCur(i); last = i;
      setDrift((d) => ({ ...d, [i]: DRIFT[Math.floor(Math.random() * DRIFT.length)] }));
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
  }, []);

  return (
    <div aria-hidden className="hero-backdrop absolute inset-0 overflow-hidden bg-[#03060f]">
      {SHOTS.map((s, i) => {
        const cls = i === cur ? "on" : i === prev ? "on out" : "";
        const [dx, dy] = drift[i] ?? ["-2%", "-1%"];
        return (
          <picture key={s} className={`hero-shot ${cls}`} style={{ "--zoom": ZOOM, "--dx": dx, "--dy": dy } as React.CSSProperties}>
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
