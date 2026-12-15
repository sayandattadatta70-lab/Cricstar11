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
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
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
  await db.exec(readFileSync("supabase/migrations/20261215000002_player_photos.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261215000003_leagues.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261215000004_photo_cutouts.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261215000005_more_player_photos.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261215000007_super_powers.sql", "utf8"));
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

describe("player photos", () => {
  it("attaches 71 licensed photos with a credit and source page", async () => {
    const r = await db.query<{ n: number; bad: number }>(`select count(*)::int as n,
      count(*) filter (where image_license is null or image_source_url not like 'https://commons.wikimedia.org/wiki/File:%')::int as bad
      from public.players where image_path is not null`);
    expect(r.rows[0]).toEqual({ n: 71, bad: 0 });
  });
  it("lets only admins upload photos", async () => {
    await expect(as(A, () => db.query("insert into storage.objects (bucket_id, name) values ('player-photos', 'x.jpg')"))).rejects.toThrow();
    await as(ADMIN, () => db.query("insert into storage.objects (bucket_id, name) values ('player-photos', 'PLR-0001.jpg')"));
  });
});

describe("private leagues", () => {
  let leagueId = "";
  let code = "";
  it("creates a league with its owner as the first member", async () => {
    leagueId = (await as(A, () => db.query<{ create_league: string }>("select public.create_league('ipl-2027', 'Office XI')"))).rows[0].create_league;
    const l = await as(A, () => db.query<{ invite_code: string }>("select invite_code from public.leagues where id = $1", [leagueId]));
    code = l.rows[0].invite_code;
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  });
  it("hides the league from people who have not joined", async () => {
    const r = await as(B, () => db.query("select * from public.leagues where id = $1", [leagueId]));
    expect(r.rows).toHaveLength(0);
    const s = await as(B, () => db.query("select * from public.league_standings($1)", [leagueId]));
    expect(s.rows).toHaveLength(0);
  });
  it("blocks joining by writing to the table directly", async () => {
    await expect(as(B, () => db.query("insert into public.league_members (league_id, user_id) values ($1, $2)", [leagueId, B]))).rejects.toThrow();
  });
  it("previews and joins by code, case-insensitive, only once", async () => {
    const p = await as(B, () => db.query<{ name: string; member_count: number }>("select * from public.preview_league($1)", [code.toLowerCase()]));
    expect(p.rows[0].name).toBe("Office XI");
    await as(B, () => db.query("select public.join_league($1)", [` ${code.toLowerCase()} `]));
    await as(B, () => db.query("select public.join_league($1)", [code]));
    const m = await as(B, () => db.query("select * from public.league_members where league_id = $1", [leagueId]));
    expect(m.rows).toHaveLength(2);
  });
  it("rejects a wrong code and a signed-out caller", async () => {
    await expect(as(B, () => db.query("select public.join_league('ZZZZZZ')"))).rejects.toThrow(/No league/);
    await expect(as(null, () => db.query("select public.create_league('ipl-2027', 'Ghosts')"))).rejects.toThrow(/Sign in/);
  });
  it("ranks members by points, and members cannot change points", async () => {
    await db.exec(`update public.fantasy_teams set total_points = 87.5 where user_id = '${A}'`);
    await db.exec(`update public.matches set status = 'completed' where id = '${matchId}'`);
    const s = await as(B, () => db.query<{ user_id: string; total_points: string; rank: string; matches_played: string }>(
      "select * from public.league_standings($1)", [leagueId]));
    expect(s.rows.map((r) => [r.user_id, Number(r.total_points), Number(r.rank)])).toEqual([[A, 87.5, 1], [B, 0, 2]]);
    await as(A, () => db.query(`update public.fantasy_teams set total_points = 999 where user_id = '${A}'`));
    const t = await db.query<{ total_points: string }>(`select total_points from public.fantasy_teams where user_id = '${A}'`);
    expect(Number(t.rows[0].total_points)).toBe(87.5);
  });
  it("lets a member leave, but not the owner", async () => {
    await as(A, () => db.query("delete from public.league_members where league_id = $1 and user_id = $2", [leagueId, A]));
    await as(B, () => db.query("delete from public.league_members where league_id = $1 and user_id = $2", [leagueId, B]));
    const m = await db.query<{ user_id: string }>("select user_id from public.league_members where league_id = $1", [leagueId]);
    expect(m.rows.map((r) => r.user_id)).toEqual([A]);
  });
});


describe("super powers and the secret 12TH MAN", () => {
  const newMatch = async (n: number, stage = "league") => (await db.query<{ id: string }>(
    `insert into public.matches (tournament_id, match_number, team1_id, team2_id, scheduled_start, stage)
     values ('ipl-2027', $1, 'ipl-2027-csk', 'ipl-2027-mi', now() + interval '3 days', $2) returning id`, [n, stage])).rows[0].id;
  const savePower = (m: string, power: string | null, twelfth: string | null = null) =>
    db.query("select public.save_fantasy_team($1, $2, $3, $4, $5, $6)",
      [m, VALID.map((n) => ids.get(n)!), ids.get("Sanju Samson")!, ids.get("Rohit Sharma")!, power, twelfth]);
  const TWELFTH = "Jasprit Bumrah";
  let m1 = "", m2 = "", playoff = "";

  beforeAll(async () => {
    m1 = await newMatch(10); m2 = await newMatch(11); playoff = await newMatch(71, "qualifier_1");
  });

  it("uses a power once a season, and refuses it a second time", async () => {
    await as(A, () => savePower(m1, "foreign_2x"));
    await expect(as(A, () => savePower(m2, "foreign_2x"))).rejects.toThrow(/already used/);
    await as(A, () => savePower(m2, "indian_2x"));
    const r = await as(A, () => db.query<{ power: string; used: number }>("select power, used from public.my_powers('ipl-2027') order by power"));
    expect(r.rows).toEqual([{ power: "foreign_2x", used: 1 }, { power: "indian_2x", used: 1 }, { power: "twelfth_man", used: 0 }]);
  });
  it("gives a power back when the match is abandoned", async () => {
    await db.exec(`update public.matches set status = 'abandoned' where id = '${m1}'`);
    await as(A, () => savePower(m2, "foreign_2x"));
  });
  it("blocks powers in the playoffs", async () => {
    await expect(as(B, () => savePower(playoff, "twelfth_man", ids.get(TWELFTH)!))).rejects.toThrow(/league matches/);
  });
  it("needs a 12TH MAN outside the XI, only with the power on", async () => {
    await expect(as(B, () => savePower(m2, "twelfth_man"))).rejects.toThrow(/Choose your 12TH MAN/);
    await expect(as(B, () => savePower(m2, "twelfth_man", ids.get("Rohit Sharma")!))).rejects.toThrow(/outside your XI/);
    await expect(as(B, () => savePower(m2, null, ids.get(TWELFTH)!))).rejects.toThrow(/Turn on/);
    await as(B, () => savePower(m2, "twelfth_man", ids.get(TWELFTH)!));
  });
  it("hides the 12TH MAN from other players, admins and the audit log", async () => {
    const own = await as(B, () => db.query("select * from public.fantasy_team_twelfth_man"));
    expect(own.rows).toHaveLength(1);
    expect((await as(A, () => db.query("select * from public.fantasy_team_twelfth_man"))).rows).toHaveLength(0);
    expect((await as(ADMIN, () => db.query("select * from public.fantasy_team_twelfth_man"))).rows).toHaveLength(0);
    const audit = await as(ADMIN, () => db.query<{ details: unknown }>("select details from public.audit_logs where action = 'save_team'"));
    expect(JSON.stringify(audit.rows)).not.toContain(ids.get(TWELFTH)!);
    expect(JSON.stringify(audit.rows)).not.toContain("twelfth_man");
    await expect(as(B, () => db.query(`insert into public.fantasy_team_twelfth_man values ((select id from public.fantasy_teams limit 1), 'PLR-0001')`))).rejects.toThrow();
  });
  it("reveals the 12TH MAN to league-mates only after the match is completed", async () => {
    const lid = (await as(A, () => db.query<{ create_league: string }>("select public.create_league('ipl-2027', 'Reveal League')"))).rows[0].create_league;
    const code = (await as(A, () => db.query<{ invite_code: string }>("select invite_code from public.leagues where id = $1", [lid]))).rows[0].invite_code;
    await as(B, () => db.query("select public.join_league($1)", [code]));
    expect((await as(A, () => db.query("select * from public.twelfth_man_reveals($1)", [m2]))).rows).toHaveLength(0);
    await db.exec(`update public.matches set status = 'completed' where id = '${m2}'`);
    const r = await as(A, () => db.query<{ user_id: string; player_name: string }>("select * from public.twelfth_man_reveals($1)", [m2]));
    expect(r.rows.map((x) => [x.user_id, x.player_name])).toEqual([[B, TWELFTH]]);
    expect((await as(ADMIN, () => db.query("select * from public.twelfth_man_reveals($1)", [m2]))).rows).toHaveLength(0);
  });
});
