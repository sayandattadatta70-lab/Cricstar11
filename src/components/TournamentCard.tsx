import Link from "next/link";
import { T_ART, T_STATUS, T_TINT, isPlayable, type Tournament } from "@/lib/tournaments";

export default function TournamentCard({ t, compact = false }: { t: Tournament; compact?: boolean }) {
  const playable = isPlayable(t);
  const art = T_ART[t.id] ?? "stadium";
  const body = (
    <div className={`tcard relative overflow-hidden rounded-2xl border border-white/10 ${compact ? "h-40" : "h-48"} ${playable ? "" : "saturate-[.6]"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/bg/${art}-sm.webp`} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-70" />
      <div className={`absolute inset-0 bg-gradient-to-tr ${T_TINT[t.id] ?? "from-[#040916]/40"} to-transparent`} />
      <div className="absolute inset-0 bg-gradient-to-t from-[#040916]/95 via-[#040916]/40 to-transparent" />
      <div className="relative flex h-full flex-col justify-between p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="chip !bg-black/40">{t.format}{t.season && t.season !== "TBA" ? ` · ${t.season}` : ""}</span>
          <span className={`chip !bg-black/40 ${t.status === "active" ? "!border-win !text-win" : playable ? "!border-gold/60 !text-gold" : ""}`}>{T_STATUS[t.status] ?? t.status}</span>
        </div>
        <div>
          <h3 className={`font-display font-extrabold leading-tight ${compact ? "text-lg" : "text-xl"}`}>{t.name}</h3>
          <p className="mt-1 text-xs text-ink-2">
            {playable ? (t.starts_on ? `${t.starts_on} – ${t.ends_on ?? "TBA"}` : "Team building open · dates TBC") : "We'll open it when the schedule is out"}
          </p>
        </div>
      </div>
    </div>
  );
  return playable
    ? <Link href={`/tournaments/${t.id}`} className="press block">{body}</Link>
    : <div aria-disabled>{body}</div>;
}
