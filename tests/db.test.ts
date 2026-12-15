// Runs the real migration + seed in an in-memory Postgres (PGlite) with a
// minimal stand-in for Supabase's auth schema, then attacks the rules and RLS.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
`;
const GRANTS = `
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
`;
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const ADMIN = "33333333-3333-3333-3333-333333333333";

let db: PGlite;
const ids = new Map<string, string>();
let matchId = "";
let lockedMatchId = "";

async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role;"); }
}
const save = (players: string[], c: string, vc: string, m = matchId) =>
  db.query<{ save_fantasy_team: string }>("select public.save_fantasy_team($1, $2, $3, $4)", [
    m, players.map((n) => ids.get(n)!), ids.get(c)!, ids.get(vc)!,
  ]);

const VALID = ["Sanju Samson", "Ruturaj Gaikwad", "Shivam Dube", "Anshul Kamboj", "Noor Ahmad",
  "Rohit Sharma", "Tilak Varma", "Ashwani Kumar", "Will Jacks", "Naman Dhir", "Mitchell Santner"];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  await db.exec(readFileSync("supabase/migrations/20261214000001_foundation.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261215000001_harden_functions.sql", "utf8"));
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  await db.exec(GRANTS);
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
    ('${A}', 'a@gmail.com', '{"full_name":"Asha"}'), ('${B}', 'b@gmail.com', '{}'), ('${ADMIN}', 'admin@gmail.com', '{}');
    update public.profiles set is_admin = true where id = '${ADMIN}';`);
  const r = await db.query<{ id: string; full_name: string }>("select id, full_name from public.players");
  r.rows.forEach((x) => ids.set(x.full_name, x.id));
  const m = await db.query<{ id: string }>(`insert into public.matches (tournament_id, match_number, team1_id, team2_id, scheduled_start)
    values ('ipl-2027', 1, 'ipl-2027-csk', 'ipl-2027-mi', now() + interval '2 days') returning id`);
  matchId = m.rows[0].id;
  const l = await db.query<{ id: string }>(`insert into public.matches (tournament_id, match_number, team1_id, team2_id, scheduled_start)
    values ('ipl-2027', 2, 'ipl-2027-csk', 'ipl-2027-mi', now() - interval '1 minute') returning id`);
  lockedMatchId = l.rows[0].id;
}, 60000);

describe("seed", () => {
  it("loads the 184-player baseline", async () => {
    const r = await db.query<{ n: number; os: number }>(
      "select count(*)::int n, count(*) filter (where is_overseas)::int os from public.players");
    expect(r.rows[0]).toEqual({ n: 184, os: 55 });
  });
  it("creates a profile on sign-up", async () => {
    const r = await db.query<{ display_name: string }>(`select display_name from public.profiles where id = '${A}'`);
    expect(r.rows[0].display_name).toBe("Asha");
  });
});

describe("save_fantasy_team", () => {
  it("saves a valid XI and lets the owner edit it before lock", async () => {
    const id = await as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma"));
    expect(id.rows[0].save_fantasy_team).toMatch(/[0-9a-f-]{36}/);
    const again = await as(A, () => save(VALID, "Tilak Varma", "Rohit Sharma"));
    expect(again.rows[0].save_fantasy_team).toBe(id.rows[0].save_fantasy_team);
  });
  it("rejects a signed-out caller", async () => {
    await expect(as(null, () => save(VALID, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/sign in/);
  });
  it("rejects after the scheduled start", async () => {
    await expect(as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma", lockedMatchId))).rejects.toThrow(/locked/);
  });
  it("rejects 10 players", async () => {
    await expect(as(A, () => save(VALID.slice(0, 10), "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/exactly 11/);
  });
  it("rejects a fifth overseas player", async () => {
    const xi = VALID.map((n) => (n === "Naman Dhir" ? "Quinton de Kock" : n)); // 4 overseas, 100.0 credits: ok
    await as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"));
    const five = xi.map((n) => (n === "Ruturaj Gaikwad" ? "Dewald Brevis" : n));
    await expect(as(A, () => save(five, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/overseas/);
  });
  it("rejects going over 100 credits", async () => {
    const xi = VALID.map((n) => (n === "Ashwani Kumar" ? "Jasprit Bumrah" : n)); // 102.5
    await expect(as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/credit budget/);
  });
  it("rejects fewer than 3 bowlers", async () => {
    const xi = VALID.map((n) => (n === "Ashwani Kumar" ? "Shardul Thakur" : n)); // AR, not BOWL
    await expect(as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/role BOWL/);
  });
  it("rejects 7 players from one team", async () => {
    const xi = VALID.map((n) => (n === "Noor Ahmad" ? "Raghu Sharma" : n)); // MI now 7
    await expect(as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/at most 6 players from MI/);
  });
  it("rejects a player whose team is not playing", async () => {
    const xi = VALID.map((n) => (n === "Ashwani Kumar" ? "Rashid Khan" : n));
    await expect(as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/not available/);
  });
  it("rejects the same captain and vice-captain", async () => {
    await expect(as(A, () => save(VALID, "Sanju Samson", "Sanju Samson"))).rejects.toThrow(/different/);
  });
});

describe("row level security", () => {
  it("hides one user's team from another", async () => {
    const mine = await as(A, () => db.query("select * from public.fantasy_teams"));
    const theirs = await as(B, () => db.query("select * from public.fantasy_teams"));
    const players = await as(B, () => db.query("select * from public.fantasy_team_players"));
    expect(mine.rows.length).toBe(1);
    expect(theirs.rows.length).toBe(0);
    expect(players.rows.length).toBe(0);
  });
  it("blocks direct writes to fantasy teams (must use the validated function)", async () => {
    await expect(as(B, () => db.query(
      `insert into public.fantasy_teams (user_id, match_id, captain_id, vice_captain_id, rule_version)
       values ('${B}', '${matchId}', 'PLR-0001', 'PLR-0002', 1)`))).rejects.toThrow(/row-level security/);
  });
  it("stops a user editing credits, fixtures or making themselves admin", async () => {
    const upd = await as(B, () => db.query("update public.tournament_players set credits = 4 where player_id = 'PLR-0001'"));
    expect(upd.affectedRows).toBe(0);
    await expect(as(B, () => db.query(`insert into public.matches (tournament_id, team1_id, team2_id, scheduled_start)
      values ('ipl-2027', 'ipl-2027-csk', 'ipl-2027-mi', now())`))).rejects.toThrow(/row-level security/);
    await expect(as(B, () => db.query(`update public.profiles set is_admin = true where id = '${B}'`))).rejects.toThrow(/admin/);
  });
  it("lets an admin create a fixture, and audits it", async () => {
    await as(ADMIN, () => db.query(`insert into public.matches (tournament_id, match_number, team1_id, team2_id, scheduled_start)
      values ('ipl-2027', 3, 'ipl-2027-rcb', 'ipl-2027-kkr', now() + interval '3 days')`));
    const log = await db.query<{ n: number }>("select count(*)::int n from public.audit_logs where entity = 'match' and actor_id = $1", [ADMIN]);
    expect(log.rows[0].n).toBe(1);
  });
});
