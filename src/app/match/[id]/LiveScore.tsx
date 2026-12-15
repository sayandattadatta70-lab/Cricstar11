"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Match } from "@/lib/data";

// Live scoreboard. While the match is live the page refreshes itself every minute,
// so scores, points and picks stay current without pulling to refresh.
export default function LiveScore({ match }: { match: Match }) {
  const router = useRouter();
  const live = match.status === "live";
  const [ago, setAgo] = useState<string>("");
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(id);
  }, [live, router]);
  useEffect(() => {
    const at = match.live?.updated_at;
    if (!at) return;
    const tick = () => { const s = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 1000)); setAgo(s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`); };
    tick(); const id = setInterval(tick, 10_000); return () => clearInterval(id);
  }, [match.live?.updated_at]);

  const inns = match.live?.innings ?? [];
  if (match.status === "upcoming" && !inns.length) return null;
  const row = (code: string, color: string | null) => {
    const i = inns.find((x) => x.team === code);
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-display text-lg font-extrabold">
          <span className="h-3 w-3 rounded-full" style={{ background: color ?? "#26354B" }} />{code}
        </span>
        <span className="font-display text-2xl font-extrabold tabular-nums">
          {i ? <>{i.runs}/{i.wickets} <span className="text-sm font-semibold text-ink-2">({i.overs})</span></> : <span className="text-base text-ink-2">yet to bat</span>}
        </span>
      </div>
    );
  };
  return (
    <section className="card mt-5 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className={`text-xs font-bold uppercase tracking-[.2em] ${live ? "text-win" : "text-ink-2"}`}>
          {live ? <><span className="live-dot mr-1.5 inline-block h-2 w-2 rounded-full bg-win" />Live</> : match.status === "completed" ? "Result" : match.status === "abandoned" ? "Abandoned" : "Score"}
        </span>
        {ago && <span className="text-[11px] text-ink-2">updated {ago}</span>}
      </div>
      <div className="space-y-1.5">
        {row(match.team1.code, match.team1.primary_color)}
        {row(match.team2.code, match.team2.primary_color)}
      </div>
      {match.live?.status && <p className="mt-3 text-sm text-gold">{match.live.status}</p>}
      {live && !inns.length && <p className="mt-2 text-sm text-ink-2">Live score will appear here within a few minutes of the first ball.</p>}
    </section>
  );
}
