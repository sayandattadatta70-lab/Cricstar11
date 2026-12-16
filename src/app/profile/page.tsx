import Link from "next/link";
import BoosterIcon from "@/components/BoosterIcon";
import InstallApp from "@/components/InstallApp";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/supabase/server";
import { POWER_BLURB, POWER_LABEL, type Power } from "@/lib/powers";

async function rename(formData: FormData) {
  "use server";
  const name = String(formData.get("display_name") ?? "").trim().slice(0, 40);
  if (!name) return;
  const { supabase, user } = await getSessionUser();
  if (!user) return;
  const { error } = await supabase.from("profiles").update({ display_name: name }).eq("id", user.id);
  revalidatePath("/", "layout");
  redirect(error ? `/profile?name_error=${encodeURIComponent(error.message)}` : "/profile?name_saved=1");
}

export default async function Profile({ searchParams }: { searchParams: Promise<{ name_error?: string; name_saved?: string }> }) {
  const { name_error, name_saved } = await searchParams;
  const { profile, supabase } = await getSessionUser();
  const { data: seasonT } = await supabase.from("tournaments").select("id, name").in("status", ["active", "upcoming"]).order("sort_order").limit(1);
  const currentSeason = seasonT?.[0];
  const usedChange = !!currentSeason && profile?.name_changed_season === currentSeason.id;
  const { data: ms } = await supabase.rpc("my_season", { p_tournament_id: "ipl-2027" });
  const season = ms as { phase: string; subs: Record<string, { limit: number; used: number }>; boosters: { key: Power; allowed: number; used: number }[] } | null;
  const rows = (season?.boosters ?? []).map((b) => ({ power: b.key, allowed: b.allowed, used: b.used }));
  return (
    <div className="mx-auto max-w-xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Profile</h1>
      <div className="card mt-6 p-6">
        <p className="text-sm text-ink-2">Signed in with Google as</p>
        <p className="flex items-center gap-2 font-semibold">{profile?.email} <span className="text-xs font-normal text-muted" title="Your email comes from Google and can't be changed">🔒 can&apos;t be changed</span></p>
        <form action={rename} className="mt-6 flex flex-col gap-2">
          <label htmlFor="dn" className="text-sm text-ink-2">Display name (shown on leaderboards)</label>
          <div className="flex gap-2">
            <input id="dn" name="display_name" defaultValue={profile?.display_name ?? ""} maxLength={40} minLength={2} required
              disabled={usedChange} className="flex-1 input disabled:opacity-60" />
            <button className="btn btn-gold" disabled={usedChange}>Save</button>
          </div>
          <p className="text-xs text-ink-2">
            {usedChange
              ? `You've used your one name change for ${currentSeason?.name}. You can change it again next season.`
              : `You can change your display name once per season${currentSeason ? ` (${currentSeason.name})` : ""}. Choose carefully.`}
          </p>
          {name_saved && <p role="status" className="rounded-lg bg-win/15 px-3 py-2 text-sm text-win">✓ Display name updated.</p>}
          {name_error && <p role="alert" className="rounded-lg bg-loss/15 px-3 py-2 text-sm text-loss">{name_error}</p>}
        </form>
        <h2 className="mt-8 font-display text-lg font-bold">IPL 2027 season</h2>
        {season && (
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl border border-line p-3">
              <p className="text-xs text-ink-2">League-stage subs left</p>
              <p className="num text-xl">{season.subs.league.limit - season.subs.league.used}<span className="text-sm text-ink-2"> / {season.subs.league.limit}</span></p>
            </div>
            <div className="rounded-xl border border-line p-3">
              <p className="text-xs text-ink-2">Playoff subs (10 + unused league subs)</p>
              <p className="num text-xl">{season.subs.playoff.limit - season.subs.playoff.used}<span className="text-sm text-ink-2"> / {season.subs.playoff.limit}</span></p>
            </div>
          </div>
        )}
        <Link href="/season/me" className="press mt-3 flex items-center justify-between rounded-xl border border-gold/40 bg-gold/[.06] p-3 text-sm">
          <span><b className="text-gold">My matchdays</b><span className="block text-xs text-ink-2">Every match: team used, points per player, subs and boosters</span></span>
          <span aria-hidden>›</span>
        </Link>
        <h3 className="mt-5 font-display font-bold">Boosters</h3>
        <p className="text-xs text-ink-2">Once each per season, one per match, league or playoffs. Turn one on when you save My Team.</p>
        <ul className="mt-3 grid gap-2">
          {rows.map((r) => {
            const left = Math.max(0, r.allowed - r.used);
            return (
              <li key={r.power} className={`flex items-center gap-3 rounded-xl border border-line p-3 ${left ? "" : "opacity-50"}`}>
                <BoosterIcon power={r.power} tile />
                <span className="flex-1">
                  <span className="block text-sm font-semibold">{POWER_LABEL[r.power]}</span>
                  <span className="block text-xs text-ink-2">{POWER_BLURB[r.power]}</span>
                </span>
                <span className={`num ${left ? "text-gold" : "text-ink-2"}`}>{left ? "Ready" : "Used"}</span>
              </li>
            );
          })}
        </ul>
        <InstallApp />
        <a href="/rules" className="mt-8 block rounded-xl border border-line p-3 text-sm text-ink-2 hover:text-ink">
          📖 Full rules: team, substitutions, boosters, points →
        </a>
        <a href="/about" className="mt-2 block rounded-xl border border-line p-3 text-sm text-ink-2 hover:text-ink">
          ℹ️ About CRICSTAR 11 →
        </a>
        <form action="/auth/signout" method="post" className="mt-8">
          <button className="btn btn-ghost w-full">Sign out</button>
        </form>
      </div>
    </div>
  );
}
