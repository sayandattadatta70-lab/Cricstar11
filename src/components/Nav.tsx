"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const ICONS: Record<string, string> = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  trophy: "M8 4h8v4a4 4 0 0 1-8 0zM6 5H3v2a3 3 0 0 0 3 3M18 5h3v2a3 3 0 0 1-3 3M12 12v4m-4 4h8m-6-4h4",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0",
  shirt: "M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z",
};

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

export default function Nav({ isAdmin }: { isAdmin: boolean }) {
  const real = usePathname();
  // Highlight the tapped tab immediately, before the next screen arrives.
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(null), [real]);
  if ((real.startsWith("/login") || real.startsWith("/play/"))) return null;
  const path = pending ?? real;
  const items = [
    { href: "/", label: "Home", icon: "home" },
    { href: "/team", label: "My Team", icon: "shirt" },
    { href: "/tournaments", label: "Tournaments", icon: "trophy" },
    { href: "/leagues", label: "Leagues", icon: "users" },
    { href: "/profile", label: "Profile", icon: "user" },
    ...(isAdmin ? [{ href: "/admin", label: "Admin", icon: "shield" }] : []),
  ];
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col glass-strong border-r border-line p-5 md:flex">
        <p className="mono mb-6 mt-12 text-[11px] text-muted">● fantasy cricket</p>
        <nav className="flex flex-col gap-1">
          {items.map((it) => (
            <Link key={it.href} href={it.href} onClick={() => setPending(it.href)}
              className={`press flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active(it.href) ? "bg-white/[.07] text-ink glow-cyan" : "text-ink-2 hover:bg-white/[.05] hover:text-ink"}`}>
              <span className={active(it.href) ? "text-cyan" : ""}><Icon name={it.icon} /></span>
              {it.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 text-xs text-muted">
          <Link href="/rules" className={`hover:text-ink-2 ${path.startsWith("/rules") ? "text-cyan" : ""}`}>📖 Rules</Link>
          <Link href="/about" className={`hover:text-ink-2 ${path.startsWith("/about") ? "text-cyan" : ""}`}>ℹ️ About</Link>
        </div>
      </aside>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex glass-strong border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden">
        {items.map((it) => (
          <Link key={it.href} href={it.href} onClick={() => setPending(it.href)}
            className={`press flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] ${active(it.href) ? "text-cyan" : "text-ink-2"}`}>
            <Icon name={it.icon} />
            {it.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
