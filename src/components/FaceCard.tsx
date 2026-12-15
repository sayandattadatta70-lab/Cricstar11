// Portrait trading-card for a player: photo, team colour, role and credits,
// with the photographer and licence credited as the licences require.
import type { Role } from "@/lib/rules";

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
          <div className="flex h-full items-center justify-center font-display text-5xl font-extrabold text-white/80">{initials}</div>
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
