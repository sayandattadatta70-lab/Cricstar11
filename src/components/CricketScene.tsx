"use client";
import { useEffect, useRef, useState } from "react";

// A looping night-match scene drawn on canvas (coordinates in an 800×420 world):
//   Scene A (0–6s):  delivery → bat cracks it → ball sails over the rope and out of the stadium → SIX! + fireworks
//   Scene B (6–11s): delivery → batter swings early → ball hits the stumps, bails fly → BOWLED!
// Pauses when off-screen; shows a still frame for people who prefer reduced motion.

const W = 800, H = 420, LOOP = 11;
const PIVOT = { x: 196, y: 232 };       // batter's hands
const STUMPS_X = [138, 146, 154], STUMP_TOP = 252, STUMP_BASE = 310;

type V = { x: number; y: number };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const easeIn = (t: number) => t * t;
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const quad = (p0: V, c: V, p1: V, t: number): V => ({
  x: (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * c.x + t * t * p1.x,
  y: (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * c.y + t * t * p1.y,
});
// Deterministic "random" so every loop looks the same.
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const BURSTS = [
  { t: 2.15, x: 330, y: 70, c: "#fdc237" }, { t: 2.5, x: 565, y: 55, c: "#2de2ff" }, { t: 2.9, x: 440, y: 38, c: "#ff5fa2" },
  { t: 3.35, x: 250, y: 92, c: "#7cfc9a" }, { t: 3.75, x: 630, y: 96, c: "#fdc237" }, { t: 4.25, x: 470, y: 62, c: "#c084fc" },
];

function drawStatic(ctx: CanvasRenderingContext2D) {
  // Night sky with a few stars.
  const sky = ctx.createLinearGradient(0, 0, 0, 260);
  sky.addColorStop(0, "#020611"); sky.addColorStop(1, "#0a1838");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(255,255,255,${.25 + rnd(i + 5000) * .5})`;
    ctx.fillRect(rnd(i + 3000) * W, rnd(i + 4000) * 120, 1.2, 1.2);
  }
  // Stands: a dark bowl with tiers and a crowd.
  const stand = ctx.createLinearGradient(0, 80, 0, 260);
  stand.addColorStop(0, "#0b1736"); stand.addColorStop(1, "#050b1c");
  ctx.fillStyle = stand;
  ctx.beginPath(); ctx.moveTo(0, 200); ctx.quadraticCurveTo(400, 70, 800, 200); ctx.lineTo(800, 262); ctx.lineTo(0, 262); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(143,184,255,.10)"; ctx.lineWidth = 1;
  for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(0, 212 + k * 10); ctx.quadraticCurveTo(400, 92 + k * 26, 800, 212 + k * 10); ctx.stroke(); }
  for (let i = 0; i < 520; i++) {
    const x = rnd(i) * 800, row = rnd(i + 999);
    const yTop = 200 - (1 - Math.pow((x - 400) / 400, 2)) * 65;
    const y = lerp(yTop + 6, 250, row);
    ctx.fillStyle = ["rgba(253,194,55,.35)", "rgba(45,226,255,.3)", "rgba(255,255,255,.22)", "rgba(255,95,162,.28)"][i % 4];
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  // Floodlight towers.
  for (const x of [70, 730]) {
    const g = ctx.createRadialGradient(x, 52, 4, x, 52, 190);
    g.addColorStop(0, "rgba(220,240,255,.55)"); g.addColorStop(.25, "rgba(45,226,255,.12)"); g.addColorStop(1, "rgba(45,226,255,0)");
    ctx.fillStyle = g; ctx.fillRect(x - 200, 0, 400, 260);
    ctx.fillStyle = "#16233f"; ctx.fillRect(x - 2.5, 60, 5, 200);
    ctx.fillStyle = "#e9f6ff";
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) ctx.fillRect(x - 22 + c * 9, 38 + r * 7, 7, 5);
  }
  // Outfield with mowing stripes.
  ctx.save();
  ctx.beginPath(); ctx.ellipse(400, 352, 480, 120, 0, 0, Math.PI * 2); ctx.clip();
  const grass = ctx.createLinearGradient(0, 240, 0, 420);
  grass.addColorStop(0, "#0f6b34"); grass.addColorStop(1, "#063a1c");
  ctx.fillStyle = grass; ctx.fillRect(0, 230, 800, 200);
  for (let i = 0; i < 12; i++) { if (i % 2) continue; ctx.fillStyle = "rgba(255,255,255,.035)"; ctx.fillRect(i * 70, 230, 70, 200); }
  ctx.restore();
  // Boundary rope.
  ctx.setLineDash([10, 6]); ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(400, 336, 392, 78, 0, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke(); ctx.setLineDash([]);
  // Pitch and creases.
  ctx.fillStyle = "rgba(205,178,120,.85)"; ctx.fillRect(118, 302, 560, 18);
  ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.fillRect(176, 300, 2, 22); ctx.fillRect(628, 300, 2, 22);
}

function drawBall(ctx: CanvasRenderingContext2D, p: V, r: number, glow: boolean) {
  if (glow) {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 5);
    g.addColorStop(0, "rgba(255,90,90,.45)"); g.addColorStop(1, "rgba(255,90,90,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 5, 0, Math.PI * 2); ctx.fill();
  }
  const b = ctx.createRadialGradient(p.x - r * .35, p.y - r * .35, r * .1, p.x, p.y, r);
  b.addColorStop(0, "#ff8a8a"); b.addColorStop(.5, "#d4202c"); b.addColorStop(1, "#7a0d14");
  ctx.fillStyle = b; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = Math.max(.6, r * .18);
  ctx.beginPath(); ctx.arc(p.x, p.y, r * .62, -1, 1); ctx.stroke();
}

function drawBatter(ctx: CanvasRenderingContext2D, angleDeg: number) {
  ctx.lineCap = "round";
  // Pads and legs.
  ctx.strokeStyle = "#eef3fb"; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(210, 262); ctx.lineTo(198, 306); ctx.moveTo(214, 262); ctx.lineTo(226, 306); ctx.stroke();
  // Torso (team kit) and helmet.
  ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.moveTo(214, 212); ctx.lineTo(211, 258); ctx.stroke();
  ctx.fillStyle = "#0b1f4d"; ctx.beginPath(); ctx.arc(216, 194, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#2de2ff"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(219, 192); ctx.lineTo(227, 196); ctx.stroke();
  // Arms to the hands.
  ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(213, 214); ctx.lineTo(PIVOT.x, PIVOT.y); ctx.stroke();
  // Bat, rotating about the hands. 0° = straight down, + toward the bowler.
  const a = (angleDeg * Math.PI) / 180, d = { x: Math.sin(a), y: Math.cos(a) };
  const n = { x: -d.y, y: d.x };
  const h0 = PIVOT, h1 = { x: PIVOT.x + d.x * 16, y: PIVOT.y + d.y * 16 }, tip = { x: PIVOT.x + d.x * 74, y: PIVOT.y + d.y * 74 };
  ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(h0.x, h0.y); ctx.lineTo(h1.x, h1.y); ctx.stroke();
  const blade = ctx.createLinearGradient(h1.x + n.x * 5, h1.y + n.y * 5, h1.x - n.x * 5, h1.y - n.y * 5);
  blade.addColorStop(0, "#fff1cf"); blade.addColorStop(1, "#d9b26a");
  ctx.fillStyle = blade;
  ctx.beginPath();
  ctx.moveTo(h1.x + n.x * 4.5, h1.y + n.y * 4.5); ctx.lineTo(tip.x + n.x * 5, tip.y + n.y * 5);
  ctx.lineTo(tip.x - n.x * 5, tip.y - n.y * 5); ctx.lineTo(h1.x - n.x * 4.5, h1.y - n.y * 4.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fdc237"; ctx.beginPath(); ctx.arc(PIVOT.x, PIVOT.y, 4.5, 0, Math.PI * 2); ctx.fill(); // gloves
}

function drawStumps(ctx: CanvasRenderingContext2D, hit: number /* seconds since impact, <0 = standing */) {
  ctx.lineCap = "round";
  STUMPS_X.forEach((x, i) => {
    const tilt = hit < 0 ? 0 : -easeOut(clamp(hit / .3)) * [10, 28, 16][i] * Math.PI / 180;
    ctx.save(); ctx.translate(x, STUMP_BASE); ctx.rotate(tilt);
    ctx.strokeStyle = "#f5e6c4"; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, STUMP_TOP - STUMP_BASE); ctx.stroke();
    ctx.restore();
  });
  // Bails: sit on top, then fly.
  const bails = [{ x: 142, vx: -150, vy: -260, spin: -9 }, { x: 150, vx: -70, vy: -320, spin: 12 }];
  for (const b of bails) {
    let px = b.x, py = STUMP_TOP - 2, rot = 0;
    if (hit >= 0) { px += b.vx * hit; py += b.vy * hit + 520 * hit * hit; rot = b.spin * hit; }
    if (py > STUMP_BASE + 4) continue;
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
    ctx.fillStyle = "#fdc237"; ctx.fillRect(-4.5, -1.5, 9, 3);
    ctx.restore();
  }
}

function drawBurst(ctx: CanvasRenderingContext2D, t: number, b: typeof BURSTS[number], k: number) {
  const up = t - (b.t - .45);
  if (up < 0) return;
  if (t < b.t) {          // rocket rising
    const p = { x: b.x + (rnd(k) - .5) * 20, y: lerp(250, b.y, easeOut(up / .45)) };
    ctx.fillStyle = "rgba(255,240,200,.9)"; ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,220,150,.35)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y + 18); ctx.stroke();
    return;
  }
  const age = t - b.t, life = 1.8;
  if (age > life) return;
  const fade = 1 - age / life;
  if (age < .12) {        // flash
    const f = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 80);
    f.addColorStop(0, `rgba(255,255,255,${.7 * (1 - age / .12)})`); f.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = f; ctx.beginPath(); ctx.arc(b.x, b.y, 80, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2 + rnd(k * 50 + i) * .25, sp = 95 + rnd(k * 70 + i) * 75;
    const pos = (s: number) => ({ x: b.x + Math.cos(ang) * sp * s, y: b.y + Math.sin(ang) * sp * s + 42 * s * s });
    const p = pos(age), q = pos(Math.max(0, age - .14));
    const tw = rnd(i + Math.floor(t * 20)) > .2 ? 1 : .35;
    const col = i % 6 === 0 ? "#ffffff" : b.c;
    ctx.globalAlpha = fade * .55 * tw;
    ctx.strokeStyle = col; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(p.x, p.y); ctx.stroke();      // streak
    ctx.globalAlpha = fade * tw;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

export default function CricketScene() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [caption, setCaption] = useState<"" | "six" | "bowled">("");

  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const bg = document.createElement("canvas");
    let scale = 1, raf = 0, visible = true, last = "";
    const start = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = cv.clientWidth;
      scale = (w / W) * dpr;
      cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
      bg.width = cv.width; bg.height = cv.height;
      const b = bg.getContext("2d")!; b.setTransform(scale, 0, 0, scale, 0, 0); drawStatic(b);
    };
    const trail: V[] = [];

    const frame = (tAbs: number) => {
      const t = tAbs % LOOP;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(bg, 0, 0);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      // Crowd camera flashes.
      for (let i = 0; i < 6; i++) {
        const k = Math.floor(tAbs * 3) * 7 + i;
        if (rnd(k) > .55) continue;
        const x = rnd(k + 1) * 800, y = 150 + rnd(k + 2) * 90 - (1 - Math.pow((x - 400) / 400, 2)) * 50;
        ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill();
      }

      let ball: V | null = null, r = 5.5, bat = -20, stumpsHit = -1, glow = false;
      let cap: "" | "six" | "bowled" = "";
      const release: V = { x: 660, y: 238 };

      if (t < 6) {
        // ---- Scene A: SIX
        if (t < .55) ball = quad(release, { x: 500, y: 230 }, { x: 330, y: 312 }, seg(t, 0, .55));
        else if (t < .9) ball = quad({ x: 330, y: 312 }, { x: 270, y: 280 }, { x: 205, y: 280 }, seg(t, .55, .9));
        else if (t < 2.9) {
          const u = easeIn(seg(t, .9, 2.9)) * .55 + seg(t, .9, 2.9) * .45;
          ball = quad({ x: 205, y: 280 }, { x: 430, y: -190 }, { x: 930, y: -40 }, u);
          r = lerp(5.5, 2.2, u); glow = true;
        }
        if (t < .3) bat = -20;
        else if (t < .7) bat = lerp(-20, -130, easeOut(seg(t, .3, .7)));
        else if (t < .98) bat = lerp(-130, 110, easeIn(seg(t, .7, .98)));
        else if (t < 1.6) bat = 110;
        else bat = lerp(110, -20, easeOut(seg(t, 1.6, 2.3)));
        if (t > 1.85 && t < 5.4) cap = "six";
        BURSTS.forEach((b, k) => drawBurst(ctx, t, b, k));
        // Contact flash.
        if (t > .9 && t < 1.15) {
          const a = seg(t, .9, 1.15);
          ctx.strokeStyle = `rgba(255,240,180,${1 - a})`; ctx.lineWidth = 2;
          for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            ctx.beginPath(); ctx.moveTo(205 + Math.cos(ang) * (6 + a * 10), 280 + Math.sin(ang) * (6 + a * 10));
            ctx.lineTo(205 + Math.cos(ang) * (14 + a * 26), 280 + Math.sin(ang) * (14 + a * 26)); ctx.stroke();
          }
        }
      } else {
        // ---- Scene B: BOWLED
        const u = t - 6;
        if (u < .6) ball = quad(release, { x: 480, y: 228 }, { x: 300, y: 312 }, seg(u, 0, .6));
        else if (u < .95) ball = quad({ x: 300, y: 312 }, { x: 230, y: 282 }, { x: 156, y: 284 }, seg(u, .6, .95));
        else if (u < 1.8) { const k = u - .95; ball = { x: 156 + 60 * k, y: 284 - 40 * k + 90 * k * k }; r = 5.5; }
        if (u >= .95) stumpsHit = u - .95;
        if (u < .2) bat = -20;
        else if (u < .45) bat = lerp(-20, -130, easeOut(seg(u, .2, .45)));
        else if (u < .7) bat = lerp(-130, 110, easeIn(seg(u, .45, .7)));      // swung too early
        else if (u < 1.4) bat = 110;
        else bat = lerp(110, -20, easeOut(seg(u, 1.4, 2.1)));
        if (u > 1.05 && u < 4.6) cap = "bowled";
        if (u > .95 && u < 1.35) {           // sparks off the stumps
          const a = u - .95;
          for (let i = 0; i < 16; i++) {
            const ang = -Math.PI / 2 + (rnd(i) - .5) * 2.6, sp = 90 + rnd(i + 30) * 80;
            ctx.globalAlpha = 1 - a / .4; ctx.fillStyle = i % 3 ? "#fdc237" : "#ffffff";
            ctx.beginPath(); ctx.arc(150 + Math.cos(ang) * sp * a, 270 + Math.sin(ang) * sp * a + 200 * a * a, 1.5, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      drawStumps(ctx, stumpsHit);
      drawBatter(ctx, bat);
      if (ball) {
        trail.push(ball); if (trail.length > 16) trail.shift();
        if (glow && trail.length > 2) {
          for (let i = 1; i < trail.length; i++) {
            ctx.strokeStyle = `rgba(255,120,120,${(i / trail.length) * .55})`; ctx.lineWidth = (i / trail.length) * r * 1.4;
            ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
          }
        }
        drawBall(ctx, ball, r, glow);
      } else trail.length = 0;

      if (cap !== last) { last = cap; setCaption(cap); }
    };

    const loop = (now: number) => {
      if (visible) frame((now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    resize();
    if (reduce) { frame(3.1); setCaption("six"); }
    else raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => { resize(); if (reduce) frame(3.1); });
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting && !document.hidden; });
    io.observe(cv);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#040916] shadow-[0_30px_80px_-30px_rgba(45,226,255,.45)]">
      <canvas ref={canvas} className="block aspect-[800/420] w-full" role="img"
        aria-label="Animated cricket: a six sails out of the stadium with fireworks, then the stumps are bowled over" />
      <div className="pointer-events-none absolute inset-x-0 top-[16%] flex justify-center">
        {caption === "six" && <span key="six" className="scene-caption text-gold">SIX!</span>}
        {caption === "bowled" && <span key="bowled" className="scene-caption text-white">BOWLED!</span>}
      </div>
      <div className="pointer-events-none absolute inset-0 rounded-[1.75rem] ring-1 ring-inset ring-white/10" />
    </div>
  );
}
