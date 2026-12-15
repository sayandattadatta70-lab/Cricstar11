// Portrait trading-card for a player: photo, team colour, role and credits,
// with the photographer and licence credited as the licences require.
import type { Role } from "@/lib/rules";

// Simple line icons for the no-photo card: bat, gloves, bat-and-ball, ball.
const ROLE_ICON: Record<Role, string> = {
  BAT: "M14.5 3.5l6 6-9.5 9.5-3-3zM8 16l-4.5 4.5M3 21l1.5-1.5",
  WK: "M7 11V6.5a1.5 1.5 0 0 1 3 0V10m0-4V4.5a1.5 1.5 0 0 1 3 0V10m0-4.5a1.5 1.5 0 0 1 3 0V11m0-3a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3.5L3 14a1.6 1.6 0 0 1 2.6-1.8L7 14",
  AR: "M13 3.5l5 5-8 8-2.5-2.5zM7.5 14L3.5 18M18.5 15.5a3 3 0 1 1-.01 0z",
  BOWL: "M12 3a9 9 0 1 0 .01 0zM8 4.5c2.5 4 2.5 11 0 15M16 4.5c-2.5 4-2.5 11 0 15",
};

const ROLE: Record<Role, string> = { WK: "Wicketkeeper", BAT: "Batter", AR: "All-rounder", BOWL: "Bowler" };

export interface FacePlayer {
  name: string; role: Role; isOverseas: boolean; credits?: number | null;
  franchiseCode: string; franchiseColor: string | null;
  photo?: string | null; photoCredit?: string | null; photoLicense?: string | null; photoSource?: string | null;
}

export default function FaceCard({ p, compact = false }: { p: FacePlayer; compact?: boolean }) {
  const c = p.franchiseColor ?? "#2de2ff";
  const isCutout = !!p.photo?.includes("/player-photos/cutouts/");
  const initials = p.name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <figure className="card group overflow-hidden p-0" style={{ borderColor: `${c}55` }}>
      <div className="relative aspect-[4/5] overflow-hidden"
        style={{ background: `radial-gradient(90% 70% at 50% 35%, ${c}cc, ${c}55 45%, #0a1530 85%), linear-gradient(180deg, ${c}33, #040916)` }}>
        {isCutout && (
          <div aria-hidden className="absolute inset-0 opacity-30"
            style={{ backgroundImage: `repeating-linear-gradient(135deg, ${c}55 0 2px, transparent 2px 14px)` }} />
        )}
        {p.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photo} alt={p.name} loading="lazy" decoding="async" referrerPolicy="no-referrer"
            className={`relative h-full w-full transition-transform duration-500 group-hover:scale-105 ${
              isCutout ? "object-contain object-bottom drop-shadow-[0_8px_18px_rgba(0,0,0,.55)]" : "object-cover object-[50%_18%]"}`} />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div aria-hidden className="absolute inset-0 opacity-25"
              style={{ backgroundImage: `repeating-linear-gradient(135deg, ${c}66 0 2px, transparent 2px 14px)` }} />
            <span aria-hidden className="absolute -right-3 top-6 font-display text-[7rem] font-extrabold leading-none tracking-tighter text-white/[.07]">
              {p.franchiseCode}
            </span>
            <span className="relative flex h-20 w-20 items-center justify-center rounded-full border border-white/25 bg-white/10 backdrop-blur"
              style={{ boxShadow: `0 0 30px -4px ${c}` }}>
              <svg viewBox="0 0 24 24" className="h-10 w-10 text-white/90" fill="none" stroke="currentColor" strokeWidth={1.5}
                strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={ROLE_ICON[p.role]} />
              </svg>
            </span>
            <span className="relative mt-3 font-display text-2xl font-extrabold tracking-wide text-white/85">{initials}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#040916] via-[#040916]/20 to-transparent" />
        <span className="absolute left-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white"
          style={{ background: `${c}cc` }}>{p.franchiseCode}</span>
        {p.isOverseas && (
          <span className="absolute right-2 top-2 rounded-md bg-cyan/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan" title="Overseas">✈ OS</span>
        )}
        <figcaption className="absolute inset-x-0 bottom-0 p-2.5">
          <div className={`font-display font-bold leading-tight ${compact ? "text-sm" : "text-base"}`}>{p.name}</div>
          <div className="mt-0.5 flex items-center justify-between text-[11px] text-ink-2">
            <span>{ROLE[p.role]}</span>
            {p.credits != null && <span className="num text-gold">{p.credits.toFixed(1)} cr</span>}
          </div>
        </figcaption>
      </div>
      {p.photo && p.photoSource && !compact && (
        <a href={p.photoSource} target="_blank" rel="noopener noreferrer"
          className="block truncate px-2.5 py-1.5 text-[10px] text-muted hover:text-ink-2">
          Photo: {p.photoCredit ?? "Wikimedia Commons"} · {p.photoLicense}
        </a>
      )}
    </figure>
  );
}
