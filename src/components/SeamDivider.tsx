"use client";
import { useEffect, useRef } from "react";

// A cricket-ball seam (two lines with stitches) that stitches itself across the page as it scrolls into view.
export default function SeamDivider({ className = "" }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("sewn"); io.disconnect(); } }, { threshold: .4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <svg ref={ref} viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden className={`seam block h-8 w-full ${className}`}>
      <path className="seam-line" d="M0 14 C300 2 900 2 1200 14" />
      <path className="seam-line" d="M0 26 C300 38 900 38 1200 26" />
      <path className="seam-stitch" d="M0 20 C300 20 900 20 1200 20" />
    </svg>
  );
}
