import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role, SquadRules } from "./rules";

export type Stage = "league" | "qualifier_1" | "eliminator" | "qualifier_2" | "final";
export const STAGE_LABEL: Record<Stage, string> = {
  league: "League", qualifier_1: "Qualifier 1", eliminator: "Eliminator", qualifier_2: "Qualifier 2", final: "Final",
};
export interface Franchise { id: string; code: string; name: string; primary_color: string | null }
export interface Match {
  id: string;
  match_number: number | null;
  venue: string | null;
  scheduled_start: string;
  status: "upcoming" | "live" | "completed" | "abandoned";
  stage: Stage;
  team1: Franchise;
  team2: Franchise;
  live?: { innings?: { team: string; runs: number; wickets: number; overs: string }[]; status?: string; updated_at?: string } | null;
  playing_xi?: string[] | null; impact_subs?: string[] | null; lineup_at?: string | null;
}
export interface PoolPlayer {
  id: string;
  name: string;
  role: Role;
  roleVerified: boolean;
  isOverseas: boolean;
  credits: number;
  creditBasis: string | null;
  franchiseCode: string;
  franchiseColor: string | null;
  photo: string | null;
  photoCredit: string | null;
  photoLicense: string | null;
  photoSource: string | null;
}

const MATCH_COLS = `id, match_number, venue, scheduled_start, status, stage, live, playing_xi, impact_subs, lineup_at,
  team1:franchises!matches_team1_id_fkey(id, code, name, primary_color),
  team2:franchises!matches_team2_id_fkey(id, code, name, primary_color)`;

export async function listMatches(sb: SupabaseClient, tournamentId: string, opts: { upcomingOnly?: boolean; limit?: number } = {}) {
  let q = sb.from("matches").select(MATCH_COLS).eq("tournament_id", tournamentId).order("scheduled_start");
  if (opts.upcomingOnly) q = q.gt("scheduled_start", new Date().toISOString()).eq("status", "upcoming");
  if (opts.limit) q = q.limit(opts.limit);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as Match[];
}

export async function getMatch(sb: SupabaseClient, id: string) {
  const { data } = await sb.from("matches").select(`tournament_id, ${MATCH_COLS}`).eq("id", id).maybeSingle();
  return data as unknown as (Match & { tournament_id: string }) | null;
}

export async function getActiveRules(sb: SupabaseClient, tournamentId: string) {
  const { data } = await sb.from("tournament_rule_versions").select("version, rules")
    .eq("tournament_id", tournamentId).eq("is_active", true).maybeSingle();
  return data ? { version: data.version as number, rules: data.rules as SquadRules } : null;
}

export async function getPool(sb: SupabaseClient, tournamentId: string, franchiseIds: string[]): Promise<PoolPlayer[]> {
  const { data, error } = await sb.from("tournament_players")
    .select("credits, credit_basis, franchise:franchises(code, primary_color), player:players(id, display_name, primary_role, role_verified, is_overseas, image_path, image_credit, image_license, image_source_url)")
    .eq("tournament_id", tournamentId).in("franchise_id", franchiseIds).eq("is_available", true)
    .not("acquisition", "in", "(released,unsold)");
  if (error) throw error;
  type Row = { credits: number; credit_basis: string | null;
    franchise: { code: string; primary_color: string | null };
    player: { id: string; display_name: string; primary_role: Role; role_verified: boolean; is_overseas: boolean;
      image_path: string | null; image_credit: string | null; image_license: string | null; image_source_url: string | null } };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.player.id, name: r.player.display_name, role: r.player.primary_role, roleVerified: r.player.role_verified,
    isOverseas: r.player.is_overseas, credits: Number(r.credits), creditBasis: r.credit_basis,
    franchiseCode: r.franchise.code, franchiseColor: r.franchise.primary_color,
    photo: r.player.image_path, photoCredit: r.player.image_credit,
    photoLicense: r.player.image_license, photoSource: r.player.image_source_url,
  })).sort((a, b) => b.credits - a.credits || a.name.localeCompare(b.name));
}

export function isLocked(m: Pick<Match, "status" | "scheduled_start">) {
  return m.status !== "upcoming" || Date.now() >= new Date(m.scheduled_start).getTime();
}

export function formatStart(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
  }).format(new Date(iso)) + " IST";
}
