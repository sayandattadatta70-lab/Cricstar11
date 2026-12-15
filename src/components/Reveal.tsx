"use client";
import { useEffect, useRef } from "react";

// Fades its children up into place the first time they scroll into view.
export default function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("in"); io.disconnect(); } }, { threshold: .15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`sr ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}
