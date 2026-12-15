"use client";
import { useEffect, useRef } from "react";

// Soft flowing ribbons of light (cyan and gold) drifting behind the hero.
// Each ribbon is a bundle of thin strands following layered sine waves, drawn additively.
const RIBBONS = [
  { y: .58, amp: 90, f: .0042, s: .22, ph: 0, spread: 70, color: "45,226,255", alpha: .16 },
  { y: .48, amp: 70, f: .0031, s: -.16, ph: 2, spread: 55, color: "253,194,55", alpha: .13 },
  { y: .70, amp: 60, f: .0055, s: .12, ph: 4, spread: 45, color: "130,170,255", alpha: .09 },
];

export default function LightRibbons({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let raf = 0, visible = true, w = 0, h = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const resize = () => {
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w; cv.height = h;            // 1x on purpose: it's soft light, and cheaper on phones
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const step = Math.max(10, w / 90);
      for (const r of RIBBONS) {
        const N = 18;
        for (let i = 0; i < N; i++) {
          const k = i / (N - 1) - .5;
          const edge = 1 - Math.abs(k * 2);
          ctx.beginPath();
          for (let x = -40; x <= w + 40; x += step) {
            const twist = Math.sin(x * .0028 + t * .35 + r.ph);
            const y = h * r.y
              + r.amp * Math.sin(x * r.f + t * r.s + r.ph)
              + r.amp * .45 * Math.sin(x * r.f * 2.3 - t * r.s * 1.7 + r.ph * 1.3)
              + k * r.spread * (1.1 + .9 * twist);
            if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(${r.color},${r.alpha * (.25 + edge * .75)})`;
          ctx.lineWidth = edge > .9 ? 1.6 : 1;
          ctx.stroke();
        }
        // soft glow along the core
        ctx.beginPath();
        for (let x = -40; x <= w + 40; x += step) {
          const y = h * r.y + r.amp * Math.sin(x * r.f + t * r.s + r.ph) + r.amp * .45 * Math.sin(x * r.f * 2.3 - t * r.s * 1.7 + r.ph * 1.3);
          if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${r.color},.05)`; ctx.lineWidth = r.spread * 1.4; ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    };
    const start = performance.now();
    let lastT = 0;
    // ~30 fps is plenty for slow light, and halves the work on phones.
    const loop = (now: number) => { if (visible && now - lastT > 32) { lastT = now; draw((now - start) / 1000); } raf = requestAnimationFrame(loop); };
    resize();
    if (reduce) draw(4); else raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => { resize(); if (reduce) draw(4); });
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(cv);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);
  return <canvas ref={ref} aria-hidden className={`pointer-events-none block h-full w-full ${className}`} />;
}
