import type { SupabaseClient } from "@supabase/supabase-js";

export interface MyLeague { id: string; name: string; invite_code: string; owner_id: string; member_count: number }
export interface Standing { user_id: string; display_name: string; avatar_url: string | null; total_points: number; matches_played: number; rank: number; movement: number | null }

export async function myLeagues(sb: SupabaseClient, userId: string): Promise<MyLeague[]> {
  const { data } = await sb.from("league_members")
    .select("league:leagues(id, name, invite_code, owner_id, created_at, league_members(count))")
    .eq("user_id", userId);
  type Row = { league: { id: string; name: string; invite_code: string; owner_id: string; created_at: string; league_members: { count: number }[] } };
  return ((data ?? []) as unknown as Row[]).map(({ league: l }) => ({
    id: l.id, name: l.name, invite_code: l.invite_code, owner_id: l.owner_id, member_count: l.league_members[0]?.count ?? 1,
  })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function standings(sb: SupabaseClient, leagueId: string): Promise<Standing[]> {
  const { data } = await sb.rpc("league_standings", { p_league_id: leagueId });
  return ((data ?? []) as Standing[]).map((s) => ({ ...s, total_points: Number(s.total_points), matches_played: Number(s.matches_played), rank: Number(s.rank) }));
}

// Turn Postgres "raise exception" text into the message we show.
export function friendly(msg: string) {
  return msg.replace(/^.*?ERROR:\s*/, "").slice(0, 120);
}
