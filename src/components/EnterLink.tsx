"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Opens a tournament with a smooth hand-off: the front page fades and zooms out, then the tournament page rises in.
export default function EnterLink({ href, className = "", children }: { href: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  useEffect(() => { router.prefetch(href); }, [href, router]);
  return (
    <a href={href} className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        const root = document.documentElement;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { router.push(href); return; }
        root.classList.add("leaving");
        setTimeout(() => { router.push(href); setTimeout(() => root.classList.remove("leaving"), 450); }, 380);
      }}>
      {children}
    </a>
  );
}
