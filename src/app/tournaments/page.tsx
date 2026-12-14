import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const ART: Record<string, string> = {
  "ipl-2027": "from-[#F5C542]/25 via-[#38BDF8]/10 to-transparent",
  "icc-odi-wc": "from-[#38BDF8]/25 via-[#1B2940]/40 to-transparent",
  "icc-t20-wc": "from-[#a855f7]/25 via-[#1B2940]/40 to-transparent",
  "icc-ct": "from-[#22C55E]/20 via-[#1B2940]/40 to-transparent",
};
const STATUS: Record<string, string> = { coming_soon: "Coming soon", upcoming: "Upcoming", active: "Live", completed: "Completed" };

export default async function Tournaments() {
  const sb = await createClient();
  const { data } = await sb.from("tournaments").select("id, name, format, season, status, starts_on, ends_on").order("sort_order");
  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Tournaments</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {(data ?? []).map((t) => {
          const playable = t.status !== "coming_soon";
          const body = (
            <div className={`card relative h-48 overflow-hidden p-6 transition-transform ${playable ? "hover:-translate-y-0.5" : "opacity-80"}`}>
              <div className={`absolute inset-0 bg-gradient-to-br ${ART[t.id] ?? ""}`} aria-hidden />
              <div className="relative flex h-full flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="chip">{t.format} · {t.season}</span>
                  <span className={`chip ${t.status === "active" ? "!border-win !text-win" : ""}`}>{STATUS[t.status]}</span>
                </div>
                <div>
                  <h2 className="font-display text-xl font-extrabold">{t.name}</h2>
                  <p className="mt-1 text-sm text-ink-2">
                    {t.starts_on ? `${t.starts_on} – ${t.ends_on ?? "TBA"}` : "Dates to be confirmed"}
                  </p>
                </div>
              </div>
            </div>
          );
          return playable ? <Link key={t.id} href={`/tournaments/${t.id}`}>{body}</Link> : <div key={t.id}>{body}</div>;
        })}
      </div>
    </div>
  );
}
