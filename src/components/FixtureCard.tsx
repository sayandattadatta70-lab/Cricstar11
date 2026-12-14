import Link from "next/link";
import { formatStart, isLocked, type Match } from "@/lib/data";

function Badge({ code, color }: { code: string; color: string | null }) {
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-full border border-line font-display text-xs font-extrabold"
      style={{ background: `${color ?? "#26354B"}33`, boxShadow: `inset 0 0 0 2px ${color ?? "#26354B"}` }}>
      {code}
    </span>
  );
}

export default function FixtureCard({ match, hasTeam }: { match: Match; hasTeam?: boolean }) {
  const locked = isLocked(match);
  const label = match.status === "upcoming" ? (locked ? "Locked" : "Upcoming") : match.status[0].toUpperCase() + match.status.slice(1);
  return (
    <div className="card rise flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-center gap-3">
        <Badge code={match.team1.code} color={match.team1.primary_color} />
        <span className="text-xs font-semibold text-muted">VS</span>
        <Badge code={match.team2.code} color={match.team2.primary_color} />
        <div className="ml-2 min-w-0">
          <p className="truncate text-sm font-semibold">
            {match.match_number ? `Match ${match.match_number} · ` : ""}{match.team1.code} vs {match.team2.code}
          </p>
          <p className="truncate text-xs text-ink-2">{formatStart(match.scheduled_start)}{match.venue ? ` · ${match.venue}` : ""}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <span className={`chip ${locked ? "" : "!border-cyan/40 !text-cyan"}`}>{label}</span>
        <Link href={`/match/${match.id}`} className={`btn ${locked ? "btn-ghost" : "btn-gold"} text-sm`}>
          {locked ? (hasTeam ? "View team" : "View") : hasTeam ? "Edit team" : "Create team"}
        </Link>
      </div>
    </div>
  );
}
