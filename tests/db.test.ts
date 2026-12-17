// Runs the real migration + seed in an in-memory Postgres (PGlite) with a
// minimal stand-in for Supabase's auth schema, then attacks the rules and RLS.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin;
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
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
`;
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const ADMIN = "33333333-3333-3333-3333-333333333333";
const T = "ipl-2027";

let db: PGlite;
const ids = new Map<string, string>();

async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role;"); }
}
const pid = (n: string) => { const v = ids.get(n); if (!v) throw new Error(`no player ${n}`); return v; };
const save = (players: string[], c: string, vc: string, booster: string | null = null, twelfth: string | null = null) =>
  db.query<{ save_season_team: string }>("select public.save_season_team($1, $2, $3, $4, $5, $6)",
    [T, players.map(pid), pid(c), pid(vc), booster, twelfth ? pid(twelfth) : null]);
const season = async (uid: string) =>
  (await as(uid, () => db.query<{ s: Record<string, any> }>("select public.my_season($1) as s", [T]))).rows[0].s;
const newMatch = async (n: number, inHours: number, t1 = "csk", t2 = "mi", stage = "league") =>
  (await db.query<{ id: string }>(`insert into public.matches (tournament_id, match_number, team1_id, team2_id, scheduled_start, stage)
    values ($1, $2, $3, $4, now() + make_interval(hours => $5), $6) returning id`,
    [T, n, `ipl-2027-${t1}`, `ipl-2027-${t2}`, inHours, stage])).rows[0].id;
// Simulate time passing: everything saved so far happened an hour ago, and this match has now started.
const kickOff = async (matchId: string) => {
  await db.exec(`update public.team_versions set saved_at = saved_at - interval '2 hours'`);
  await db.query("update public.matches set scheduled_start = now() - interval '1 hour', status = 'live' where id = $1", [matchId]);
};

const VALID = ["Sanju Samson", "Ruturaj Gaikwad", "Shivam Dube", "Anshul Kamboj", "Noor Ahmad",
  "Rohit Sharma", "Tilak Varma", "Ashwani Kumar", "Will Jacks", "Naman Dhir", "Mitchell Santner"];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const dir = "supabase/migrations";
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files.slice(0, 2)) await db.exec(readFileSync(`${dir}/${f}`, "utf8"));
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  for (const f of files.slice(2)) await db.exec(readFileSync(`${dir}/${f}`, "utf8"));
  await db.exec(GRANTS);
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
    ('${A}', 'a@gmail.com', '{"full_name":"Asha"}'), ('${B}', 'b@gmail.com', '{}'), ('${ADMIN}', 'admin@gmail.com', '{}');
    update public.profiles set is_admin = true where id = '${ADMIN}';`);
  const r = await db.query<{ id: string; full_name: string }>("select id, full_name from public.players");
  r.rows.forEach((x) => ids.set(x.full_name, x.id));
}, 60000);

describe("seed", () => {
  it("loads the 184 retained players plus the 68 auction buys", async () => {
    const r = await db.query<{ n: number; os: number }>(
      "select count(*)::int n, count(*) filter (where is_overseas)::int os from public.players");
    expect(r.rows[0]).toEqual({ n: 252, os: 76 });
  });
  it("leaves every franchise with a legal post-auction squad", async () => {
    const r = await db.query<{ code: string; n: number; os: number }>(
      `select f.code, count(*)::int n, count(*) filter (where p.is_overseas)::int os
       from public.tournament_players tp join public.players p on p.id = tp.player_id
       join public.franchises f on f.id = tp.franchise_id
       where tp.tournament_id = 'ipl-2027' and tp.is_available and tp.acquisition not in ('released', 'unsold')
       group by f.code order by f.code`);
    expect(r.rows.map((x) => [x.code, x.n])).toEqual([["CSK", 25], ["DC", 25], ["GT", 25], ["KKR", 25], ["LSG", 25],
      ["MI", 24], ["PBKS", 25], ["RCB", 25], ["RR", 25], ["SRH", 25]]);
    expect(r.rows.every((x) => x.os <= 8)).toBe(true);
  });
  it("creates a profile on sign-up", async () => {
    const r = await db.query<{ display_name: string }>(`select display_name from public.profiles where id = '${A}'`);
    expect(r.rows[0].display_name).toBe("Asha");
  });
});

describe("row level security", () => {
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
  it("attaches 73 licensed photos with a credit and source page", async () => {
    const r = await db.query<{ n: number; bad: number }>(`select count(*)::int as n,
      count(*) filter (where image_license is null or image_source_url not like 'https://commons.wikimedia.org/wiki/File:%')::int as bad
      from public.players where image_path is not null`);
    expect(r.rows[0]).toEqual({ n: 73, bad: 0 });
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
  it("ranks members by points, and members cannot write points", async () => {
    const m = await newMatch(90, 5000, "rcb", "kkr");
    await db.query("insert into public.match_points (user_id, match_id, points) values ($1, $2, 87.5)", [A, m]);
    const s = await as(B, () => db.query<{ user_id: string; total_points: string; rank: string }>(
      "select * from public.league_standings($1)", [leagueId]));
    expect(s.rows.map((r) => [r.user_id, Number(r.total_points), Number(r.rank)])).toEqual([[A, 87.5, 1], [B, 0, 2]]);
    await expect(as(A, () => db.query("insert into public.match_points (user_id, match_id, points) values ($1, $2, 999)", [B, m]))).rejects.toThrow();
    await db.query("delete from public.match_points");
    await db.query("delete from public.matches where id = $1", [m]);
  });
  it("lets a member leave, but not the owner", async () => {
    await as(A, () => db.query("delete from public.league_members where league_id = $1 and user_id = $2", [leagueId, A]));
    await as(B, () => db.query("delete from public.league_members where league_id = $1 and user_id = $2", [leagueId, B]));
    const m = await db.query<{ user_id: string }>("select user_id from public.league_members where league_id = $1", [leagueId]);
    expect(m.rows.map((r) => r.user_id)).toEqual([A]);
  });
});



describe("profile rules", () => {
  it("lets you change your display name once per season and never your email", async () => {
    const upd = (sql: string, v: unknown[]) => as(B, () => db.query(sql, v));
    await expect(upd("update public.profiles set email = 'x@evil.test' where id = $1", [B])).rejects.toThrow(/can't be changed/);
    await upd("update public.profiles set display_name = 'Bobby' where id = $1", [B]);
    await expect(upd("update public.profiles set display_name = 'Robert' where id = $1", [B])).rejects.toThrow(/once per season/);
    await expect(upd("update public.profiles set name_changed_season = null, display_name = 'Robert' where id = $1", [B])).rejects.toThrow(/once per season/);
    const r = await db.query<{ display_name: string }>("select display_name from public.profiles where id = $1", [B]);
    expect(r.rows[0].display_name).toBe("Bobby");
  });
});

describe("player stats and live scores", () => {
  it("lets everyone read per-player match stats and season totals, but only admins write them", async () => {
    const mid = (await db.query<{ id: string }>(`insert into public.matches (tournament_id, match_number, team1_id, team2_id, scheduled_start)
      values ($1, 901, 'ipl-2027-csk', 'ipl-2027-mi', now() - interval '3 hours') returning id`, [T])).rows[0].id;
    await expect(as(A, () => db.query("insert into public.player_match_stats (match_id, player_id, points) values ($1, $2, 50)", [mid, pid("Sanju Samson")])))
      .rejects.toThrow();
    await as(ADMIN, () => db.query(`insert into public.player_match_stats (match_id, player_id, stats, points, win_bonus) values
      ($1, $2, '{"runs": 52, "balls": 30}', 101, 4), ($1, $3, '{"wickets": 3}', 128, 0)`, [mid, pid("Sanju Samson"), pid("Jasprit Bumrah")]));
    await as(ADMIN, () => db.query(`update public.matches set live = '{"innings":[{"team":"CSK","runs":182,"wickets":6,"overs":"20.0"}],"status":"MI 40/1"}' where id = $1`, [mid]));
    const t = await as(A, () => db.query<{ player_id: string; points: string; runs: number; matches: number }>(
      "select * from public.player_season_totals where tournament_id = $1 order by points desc", [T]));
    expect(t.rows.map((r) => [r.player_id, Number(r.points)])).toEqual([[pid("Jasprit Bumrah"), 128], [pid("Sanju Samson"), 105]]);
    expect(t.rows[1].runs).toBe(52);
    await as(ADMIN, () => db.query("update public.matches set playing_xi = $2, impact_subs = $3, lineup_at = now() where id = $1", [mid, [pid("Sanju Samson")], [pid("Jasprit Bumrah")]]));
    await expect(as(A, () => db.query("update public.matches set playing_xi = '{}' where id = $1 returning id", [mid]))).resolves.toMatchObject({ rows: [] });
    const lu = await as(A, () => db.query<{ playing_xi: string[]; impact_subs: string[] }>("select playing_xi, impact_subs from public.matches where id = $1", [mid]));
    expect([lu.rows[0].playing_xi, lu.rows[0].impact_subs]).toEqual([[pid("Sanju Samson")], [pid("Jasprit Bumrah")]]);
    const live = await as(A, () => db.query<{ live: { status: string } }>("select live from public.matches where id = $1", [mid]));
    expect(live.rows[0].live.status).toBe("MI 40/1");
    await db.query("delete from public.matches where id = $1", [mid]);
  });
});

describe("season-long team: squad rules", () => {
  beforeAll(async () => { await db.exec("delete from public.matches"); });
  it("saves before any fixture exists, for free, with no booster", async () => {
    await as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma"));
    const s = await season(A);
    expect(s.phase).toBe("pre");
    expect(s.current.player_ids).toHaveLength(11);
    await expect(as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma", "foreign_2x"))).rejects.toThrow(/fixtures/);
  });
  it("rejects a signed-out caller", async () => {
    await expect(as(null, () => save(VALID, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/sign in/);
  });
  it("rejects 10 players", async () => {
    await expect(as(A, () => save(VALID.slice(0, 10), "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/exactly 11/);
  });
  it("rejects a fifth overseas player", async () => {
    const xi = VALID.map((n) => (n === "Naman Dhir" ? "Quinton de Kock" : n)).map((n) => (n === "Ruturaj Gaikwad" ? "Dewald Brevis" : n));
    await expect(as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/overseas/);
  });
  it("rejects going over 100 credits", async () => {
    const xi = VALID.map((n) => (n === "Ashwani Kumar" ? "Jasprit Bumrah" : n));
    await expect(as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/credit budget/);
  });
  it("rejects fewer than 3 bowlers", async () => {
    const xi = VALID.map((n) => (n === "Ashwani Kumar" ? "Shardul Thakur" : n));
    await expect(as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/role BOWL/);
  });
  it("rejects 7 players from one team", async () => {
    const xi = VALID.map((n) => (n === "Noor Ahmad" ? "Raghu Sharma" : n));
    await expect(as(A, () => save(xi, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/at most 6 players from MI/);
  });
  it("allows players from any team, not just the next match", async () => {
    await as(A, () => save(VALID.map((n) => (n === "Ashwani Kumar" ? "Auqib Dar" : n)), "Sanju Samson", "Rohit Sharma"));
  });
  it("rejects the same captain and vice-captain", async () => {
    await expect(as(A, () => save(VALID, "Sanju Samson", "Sanju Samson"))).rejects.toThrow(/different/);
  });
  it("keeps each team private and writable only through the function", async () => {
    expect((await as(B, () => db.query("select * from public.team_versions"))).rows).toHaveLength(0);
    await expect(as(B, () => db.query(`insert into public.team_versions (user_id, tournament_id, window_key, phase, player_ids,
      captain_id, vice_captain_id, rule_version) values ('${B}', 'ipl-2027', 'x', 'league', '{}', 'PLR-0001', 'PLR-0002', 3)`)))
      .rejects.toThrow(/row-level security/);
  });
});

describe("season-long team: substitutions and boosters", () => {
  let m1 = "", m2 = "", m3 = "", p1 = "";
  const swap = (from: string, to: string, xi = VALID) => xi.map((n) => (n === from ? to : n));

  beforeAll(async () => {
    await db.exec("delete from public.matches; delete from public.team_versions;");
    m1 = await newMatch(1, 24); m2 = await newMatch(2, 48, "csk", "mi");
    m3 = await newMatch(3, 72, "rcb", "kkr"); p1 = await newMatch(71, 96, "csk", "rcb", "qualifier_1");
  });

  it("is unlimited before Match 1", async () => {
    await as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma"));
    await as(A, () => save(swap("Tilak Varma", "Prithvi Shaw", swap("Ashwani Kumar", "Auqib Dar")), "Sanju Samson", "Rohit Sharma"));
    await as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma"));
    const s = await season(A);
    expect(s.subs.league).toEqual({ limit: 120, used: 0 });
    expect(s.next_match.id).toBe(m1);
  });

  it("counts only the net change at each deadline", async () => {
    await kickOff(m1);
    await as(A, () => save(swap("Ashwani Kumar", "Auqib Dar"), "Sanju Samson", "Rohit Sharma"));
    await as(A, () => save(swap("Naman Dhir", "Madhav Tiwari", swap("Ashwani Kumar", "Auqib Dar")), "Sanju Samson", "Rohit Sharma"));
    let r = await as(A, () => db.query<{ subs_used: number }>("select subs_used from public.team_versions where window_key = $1", [m2]));
    expect(r.rows[0].subs_used).toBe(2);
    await as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma"));            // back to the locked team: free
    r = await as(A, () => db.query<{ subs_used: number }>("select subs_used from public.team_versions where window_key = $1", [m2]));
    expect(r.rows[0].subs_used).toBe(0);
    expect((await season(A)).baseline).toHaveLength(11);
  });

  it("uses a booster for one match only, and never twice", async () => {
    await as(A, () => save(swap("Ashwani Kumar", "Auqib Dar"), "Sanju Samson", "Rohit Sharma", "foreign_2x"));
    expect((await season(A)).current.booster).toBe("foreign_2x");
    await db.exec(`update public.team_versions set subs_used = 119 where window_key = '${m2}'`);
    await kickOff(m2);
    const s = await season(A);
    expect(s.current.booster).toBeNull();                                        // doesn't carry to the next match
    expect(s.boosters.find((b: { key: string }) => b.key === "foreign_2x").used).toBe(1);
    await expect(as(A, () => save(swap("Ashwani Kumar", "Auqib Dar"), "Sanju Samson", "Rohit Sharma", "foreign_2x"))).rejects.toThrow(/already used/);
  });

  it("stops at 120 league substitutions", async () => {
    const base = swap("Ashwani Kumar", "Auqib Dar");
    await expect(as(A, () => save(swap("Tilak Varma", "Prithvi Shaw", swap("Naman Dhir", "Madhav Tiwari", base)), "Sanju Samson", "Rohit Sharma")))
      .rejects.toThrow(/needs 2, you have 1 left/);
    await as(A, () => save(swap("Tilak Varma", "Prithvi Shaw", base), "Sanju Samson", "Rohit Sharma"));
  });

  it("gives late joiners the full allowance", async () => {
    await as(B, () => save(VALID, "Sanju Samson", "Rohit Sharma"));
    const s = await season(B);
    expect(s.subs.league).toEqual({ limit: 120, used: 0 });
    const r = await as(B, () => db.query<{ subs_used: number }>("select subs_used from public.team_versions"));
    expect(r.rows[0].subs_used).toBe(0);
  });

  it("checks the 12TH MAN: outside the XI and playing in the next match", async () => {
    await expect(as(B, () => save(VALID, "Sanju Samson", "Rohit Sharma", "twelfth_man", "Rohit Sharma"))).rejects.toThrow(/outside your XI/);
    await expect(as(B, () => save(VALID, "Sanju Samson", "Rohit Sharma", "twelfth_man", "Jasprit Bumrah"))).rejects.toThrow(/next match/);
    await expect(as(B, () => save(VALID, "Sanju Samson", "Rohit Sharma", null, "Virat Kohli"))).rejects.toThrow(/Turn on/);
    await as(B, () => save(VALID, "Sanju Samson", "Rohit Sharma", "twelfth_man", "Virat Kohli"));
  });

  it("hides the 12TH MAN from everyone else, admins and the audit log included", async () => {
    expect((await as(B, () => db.query("select * from public.team_version_twelfth_man"))).rows).toHaveLength(1);
    expect((await as(A, () => db.query("select * from public.team_version_twelfth_man"))).rows).toHaveLength(0);
    expect((await as(ADMIN, () => db.query("select * from public.team_version_twelfth_man"))).rows).toHaveLength(0);
    expect((await as(ADMIN, () => db.query("select * from public.team_versions"))).rows).toHaveLength(0);
    const audit = JSON.stringify((await as(ADMIN, () => db.query("select details from public.audit_logs where action = 'save_team'"))).rows);
    expect(audit).not.toContain(pid("Virat Kohli"));
    expect(audit).not.toContain("twelfth_man");
  });

  it("reveals the 12TH MAN to league-mates only after the match is completed", async () => {
    const lid = (await as(A, () => db.query<{ create_league: string }>("select public.create_league('ipl-2027', 'Reveal League')"))).rows[0].create_league;
    const code = (await as(A, () => db.query<{ invite_code: string }>("select invite_code from public.leagues where id = $1", [lid]))).rows[0].invite_code;
    await as(B, () => db.query("select public.join_league($1)", [code]));
    await kickOff(m3);
    expect((await as(A, () => db.query("select * from public.twelfth_man_reveals($1)", [m3]))).rows).toHaveLength(0);
    await db.query("update public.matches set status = 'completed' where id = $1", [m3]);
    const r = await as(A, () => db.query<{ user_id: string; player_name: string }>("select * from public.twelfth_man_reveals($1)", [m3]));
    expect(r.rows.map((x) => [x.user_id, x.player_name])).toEqual([[B, "Virat Kohli"]]);
  });

  it("resets to 10 for the playoffs, allows boosters there, and refunds nothing for an abandoned match", async () => {
    await db.query("update public.matches set status = 'abandoned' where id = $1", [m2]);
    const s = await season(A);
    expect(s.phase).toBe("playoff");
    expect(s.subs.playoff).toMatchObject({ limit: 10, base: 10, used: 0 });     // A used all 120: nothing to carry
    const sb = await season(B);
    expect(sb.subs.playoff).toMatchObject({ limit: 130, base: 10 });           // B used none: 10 + 120 carried forward
    expect(s.subs.league.used).toBe(120);
    expect(s.boosters.find((b: { key: string }) => b.key === "foreign_2x").used).toBe(1);
    await as(A, () => save(swap("Tilak Varma", "Prithvi Shaw", swap("Naman Dhir", "Madhav Tiwari", swap("Ashwani Kumar", "Auqib Dar"))),
      "Sanju Samson", "Rohit Sharma", "indian_2x"));
  });

  it("shows league-mates' teams only after the lock, with the 12TH MAN hidden until completion", async () => {
    // P1 hasn't started: A sees only their own team.
    let r = await as(A, () => db.query<{ user_id: string; booster: string | null }>("select * from public.match_teams($1)", [p1]));
    expect(r.rows.map((x) => x.user_id)).toEqual([A]);
    // M3 is completed: A sees B's team, and B's 12TH MAN.
    r = await as(A, () => db.query("select * from public.match_teams($1)", [m3]));
    const b = (r.rows as { user_id: string; booster: string | null; twelfth_man_id: string | null }[]).find((x) => x.user_id === B)!;
    expect(b.booster).toBe("twelfth_man");
    expect(b.twelfth_man_id).toBe(pid("Virat Kohli"));
    // Each team says which of A's leagues it shares with A, for per-league picks.
    const lid = (await as(A, () => db.query<{ id: string }>("select l.id from public.leagues l where l.name = 'Reveal League'"))).rows[0].id;
    expect((r.rows as unknown as { league_ids: string[] }[]).every((x) => x.league_ids.includes(lid))).toBe(true);
    // Put M3 back to live: the 12TH MAN disappears for A but not for B.
    await db.query("update public.matches set status = 'live' where id = $1", [m3]);
    r = await as(A, () => db.query("select * from public.match_teams($1)", [m3]));
    const hidden = (r.rows as { user_id: string; booster: string | null; twelfth_man_id: string | null }[]).find((x) => x.user_id === B)!;
    expect([hidden.booster, hidden.twelfth_man_id]).toEqual([null, null]);
    const own = (await as(B, () => db.query<{ user_id: string; twelfth_man_id: string | null }>("select * from public.match_teams($1)", [m3]))).rows.find((x) => x.user_id === B)!;
    expect(own.twelfth_man_id).toBe(pid("Virat Kohli"));
    await db.query("update public.matches set status = 'completed' where id = $1", [m3]);
  });

  it("shows rank movement between the last two snapshots", async () => {
    const lid = (await as(A, () => db.query<{ id: string }>("select l.id from public.leagues l where l.name = 'Reveal League'"))).rows[0].id;
    await db.query("insert into public.match_points (user_id, match_id, points) values ($1, $2, 50), ($3, $2, 10)", [A, m3, B]);
    await expect(as(B, () => db.query("select public.take_points_snapshot($1, 'innings_1')", [m3]))).rejects.toThrow(/Admins/);
    await as(ADMIN, () => db.query("select public.take_points_snapshot($1, 'innings_1')", [m3]));
    await db.query("update public.match_points set points = 90 where user_id = $1 and match_id = $2", [B, m3]);
    await as(ADMIN, () => db.query("select public.take_points_snapshot($1, 'final')", [m3]));
    const s = await as(A, () => db.query<{ user_id: string; rank: string; movement: number }>("select * from public.league_standings($1)", [lid]));
    expect(s.rows.map((x) => [x.user_id, Number(x.rank), x.movement])).toEqual([[B, 1, 1], [A, 2, -1]]);
    await db.query("delete from public.match_points");
  });

  it("after a 12TH MAN match, the team goes back to the plain 11 with no booster", async () => {
    const ms = await as(B, () => db.query<{ my_season: { current: { player_ids: string[]; booster: string | null; twelfth_man_id: string | null } } }>(
      "select public.my_season($1)", [T]));
    const cur = ms.rows[0].my_season.current;
    expect(cur.player_ids).toHaveLength(11);
    expect(cur.player_ids).not.toContain(pid("Virat Kohli"));            // the 12TH MAN never joined the XI
    expect([cur.booster, cur.twelfth_man_id]).toEqual([null, null]);
  });

  it("shows a matchday-by-matchday season log to you and your league-mates only", async () => {
    type Row = { match_id: string; subs_used: number; phase: string; phase_used: number; phase_limit: number; booster: string | null;
      twelfth_man_id: string | null; points: string | null; breakdown: Record<string, unknown> | null; player_ids: string[] };
    const log = (viewer: string, of: string) => as(viewer, () => db.query<Row>("select * from public.season_log($1, $2)", [T, of]));
    const mine = (await log(A, A)).rows;
    expect(mine.map((r) => r.match_id)).toEqual([m1, m2, m3]);                 // only matches that have started
    expect(mine.every((r) => r.player_ids.length === 11)).toBe(true);
    expect(mine.at(-1)!.phase_used).toBe(mine.filter((r) => r.phase === "league").reduce((a, r) => a + r.subs_used, 0));
    expect(mine[0].phase_limit).toBe(120);
    // A league-mate can read it; someone outside A's leagues cannot.
    expect((await log(B, A)).rows).toHaveLength(3);
    await expect(log(ADMIN, A)).rejects.toThrow(/your leagues/);
    // B's 12TH MAN (match 3) is hidden from A while the match is live, points included.
    await db.query(`insert into public.match_points (user_id, match_id, points, breakdown) values ($1, $2, 99,
      jsonb_build_object($3::text, jsonb_build_object('total', 40), $4::text, jsonb_build_object('total', 59)))`,
      [B, m3, pid("Virat Kohli"), pid("Sanju Samson")]);
    await db.query("update public.matches set status = 'live' where id = $1", [m3]);
    let b3 = (await log(A, B)).rows.find((r) => r.match_id === m3)!;
    expect([b3.booster, b3.twelfth_man_id]).toEqual([null, null]);
    expect(Object.keys(b3.breakdown!)).toEqual([pid("Sanju Samson")]);
    const own = (await log(B, B)).rows.find((r) => r.match_id === m3)!;
    expect(own.twelfth_man_id).toBe(pid("Virat Kohli"));
    await db.query("update public.matches set status = 'completed' where id = $1", [m3]);
    b3 = (await log(A, B)).rows.find((r) => r.match_id === m3)!;
    expect(b3.twelfth_man_id).toBe(pid("Virat Kohli"));
    expect(Number(b3.points)).toBe(99);
    await db.query("delete from public.match_points");
  });

  it("lets only the engine read everyone's locked teams and take snapshots", async () => {
    await expect(as(A, () => db.query("select * from public.engine_teams($1)", [m3]))).rejects.toThrow(/permission denied/);
    await expect(as(ADMIN, () => db.query("select public.engine_snapshot($1, 'final')", [m3]))).rejects.toThrow(/permission denied/);
    await db.exec("set role service_role;");
    try {
      const t = await db.query<{ user_id: string; booster: string | null; twelfth_man_id: string | null }>("select * from public.engine_teams($1)", [m3]);
      expect(t.rows.map((r) => r.user_id).sort()).toEqual([A, B].sort());
      expect(t.rows.find((r) => r.user_id === B)!.twelfth_man_id).toBe(pid("Virat Kohli"));
      const n = await db.query<{ engine_snapshot: number }>("select public.engine_snapshot($1, 'final')", [m3]);
      expect(n.rows[0].engine_snapshot).toBeGreaterThan(0);
    } finally { await db.exec("reset role;"); }
  });

  it("closes the team once every match has started", async () => {
    await kickOff(p1);
    await expect(as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma"))).rejects.toThrow(/no more matches/);
  });
});

describe("all ten boosters", () => {
  let m1 = "", m2 = "", m3 = "";
  const swap = (from: string, to: string, xi = VALID) => xi.map((n) => (n === from ? to : n));
  const SUBS3 = swap("Tilak Varma", "Prithvi Shaw", swap("Naman Dhir", "Madhav Tiwari", swap("Ashwani Kumar", "Auqib Dar")));

  beforeAll(async () => {
    await db.exec("delete from public.matches; delete from public.team_versions;");
    m1 = await newMatch(1, 24); m2 = await newMatch(2, 48, "rcb", "kkr"); m3 = await newMatch(3, 72, "csk", "mi");
  });

  it("knows every booster, and keeps Wild Card and Free Hit for after Match 1", async () => {
    const s = await season(A);
    expect(s.boosters.map((b: { key: string }) => b.key).sort()).toEqual(
      ["ar_2x", "batter_2x", "bowler_2x", "double_power", "foreign_2x", "free_hit", "indian_2x", "triple_captain", "twelfth_man", "wild_card", "wk_2x"]);
    await expect(as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma", "wild_card"))).rejects.toThrow(/already unlimited/);
    await as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma", "double_power"));
    await expect(as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma", "mega_power"))).rejects.toThrow(/Unknown booster/);
  });

  it("Free Hit: changes are free for one match, then the old team comes back", async () => {
    await kickOff(m1);
    await as(A, () => save(SUBS3, "Sanju Samson", "Rohit Sharma", "free_hit"));
    let r = await as(A, () => db.query<{ subs_used: number }>("select subs_used from public.team_versions where window_key = $1", [m2]));
    expect(r.rows[0].subs_used).toBe(0);
    await kickOff(m2);
    const s = await season(A);
    expect(s.current.player_ids).toEqual(VALID.map(pid));           // back to the pre-Free Hit team
    expect([...s.baseline].sort()).toEqual(VALID.map(pid).sort());
    const t = (await as(A, () => db.query<{ player_ids: string[] }>("select player_ids from public.match_teams($1)", [m2]))).rows[0];
    expect(t.player_ids).toEqual(SUBS3.map(pid));                    // the Free Hit team played match 2
    const t3 = (await as(A, () => db.query<{ player_ids: string[] }>("select player_ids from public.match_teams($1)", [m3]))).rows[0];
    expect(t3.player_ids).toEqual(VALID.map(pid));                   // and is gone for match 3
  });

  it("Wild Card: changes are free and the new team stays", async () => {
    await as(A, () => save(SUBS3, "Sanju Samson", "Rohit Sharma", "wild_card"));
    const r = await as(A, () => db.query<{ subs_used: number }>("select subs_used from public.team_versions where window_key = $1", [m3]));
    expect(r.rows[0].subs_used).toBe(0);
    expect((await season(A)).current.player_ids).toEqual(SUBS3.map(pid));
    await expect(as(A, () => save(SUBS3, "Sanju Samson", "Rohit Sharma", "free_hit"))).rejects.toThrow(/already used/); // Free Hit went on match 2
    await as(A, () => save(SUBS3, "Sanju Samson", "Rohit Sharma", "bowler_2x"));           // switching to an unused booster is fine
    await expect(as(A, () => save(VALID, "Sanju Samson", "Rohit Sharma", "double_power"))).rejects.toThrow(/already used/);
  });
});
