"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

// Top bar on every screen: back button (anywhere but Home) and the CRICSTAR 11 logo, which goes Home.
export default function TopBar() {
  const path = usePathname();
  const router = useRouter();
  if ((path.startsWith("/login") || path.startsWith("/play/"))) return null;
  const isHome = path === "/";

  const back = () => {
    // Go back inside the app if we came from it; otherwise go Home.
    const sameSite = document.referrer && new URL(document.referrer).origin === window.location.origin;
    if (sameSite && window.history.length > 1) router.back();
    else router.push("/");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/[.06] bg-[#040916]/75 backdrop-blur-xl">
      <div className="flex h-[52px] items-center gap-2 px-3 md:px-6">
        {!isHome && (
          <button onClick={back} aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 transition hover:bg-white/[.07] hover:text-ink">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        )}
        <Link href="/" aria-label="CRICSTAR 11 home" className="flex items-center gap-2 rounded-xl px-1.5 py-1 transition hover:bg-white/[.05]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="h-7 w-7 rounded-lg shadow-[0_0_14px_-3px_rgba(253,194,55,.6)]" />
          <span className="font-display text-[15px] font-extrabold tracking-wide">CRICSTAR <span className="text-gold">11</span></span>
        </Link>
      </div>
    </header>
  );
}
