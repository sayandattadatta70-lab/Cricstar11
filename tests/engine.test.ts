import { describe, expect, it } from "vitest";
import { checkpointStep, INFO_COST, matchesToPoll, matchPlayer, nextCheckpoint, parseScorecard, planAfterCheck, playerResults, progressFromScore, SCORECARD_COST, userMatchPoints, liveSummary, type ApiScorecard, type OurPlayer } from "../src/lib/engine";
import type { Multipliers } from "../src/lib/powers";

const M: Multipliers = { captain: 2, viceCaptain: 1.5, double_power: 2, triple_captain_captain: 3, wk_2x: 2, batter_2x: 2, ar_2x: 2, bowler_2x: 2, foreign_2x: 2, indian_2x: 2, twelfth_man: 2, stacking: "multiply" };

describe("free-plan schedule", () => {
  const now = new Date("2027-04-10T15:00:00Z");
  const m = (id: string, extra: Partial<Parameters<typeof matchesToPoll>[0][0]> = {}) =>
    ({ id, scheduled_start: "2027-04-10T14:00:00Z", ended_at: null, settled: false, last_polled_at: null, linked: true, ...extra });
  it("checkpoints every 5 overs on a single-match day, every 10 on a double-header", () => {
    expect(checkpointStep(["2027-04-10T14:00:00Z"])).toBe(5);
    expect(checkpointStep(["2027-04-10T10:00:00Z", "2027-04-10T14:00:00Z"])).toBe(10);
    expect(nextCheckpoint(0, 5)).toBe(5);
    expect(nextCheckpoint(10.2, 5)).toBe(15);
  });
  it("reads overs across innings from the score array", () => {
    expect(progressFromScore([{ o: 12.3, inning: "CSK Inning 1" }])).toBeCloseTo(12.5);
    expect(progressFromScore([{ o: 20, inning: "CSK Inning 1" }, { o: 4, inning: "MI Inning 1" }])).toBe(24);
    expect(progressFromScore([{ o: 20, inning: "A Inning 1" }, { o: 20, inning: "B Inning 1" }, { o: 1, inning: "B Super Over" }])).toBe(40);
  });
  it("fetches the full scorecard only at a checkpoint, and plans the next cheap check", () => {
    const a = planAfterCheck({ progress: 4.5, carded: 0, step: 5, ended: false, now });
    expect(a.card).toBe(false);
    expect(new Date(a.nextCheckAt).getTime() - now.getTime()).toBe(3 * 60_000);     // half an over away: minimum gap
    const far = planAfterCheck({ progress: 1, carded: 0, step: 5, ended: false, now });
    expect(new Date(far.nextCheckAt).getTime() - now.getTime()).toBe(14 * 60_000);  // 4 overs away: ~4 min/over − 2
    const b = planAfterCheck({ progress: 5.1, carded: 0, step: 5, ended: false, now });
    expect(b.card).toBe(true);
    expect(new Date(b.nextCheckAt).getTime() - now.getTime()).toBeGreaterThan(10 * 60_000);  // next one ~5 overs away
    expect(planAfterCheck({ progress: 17, carded: 15, step: 5, ended: true, now }).card).toBe(true);
  });
  it("only checks due, linked, started matches; one final card after the end", () => {
    expect(matchesToPoll([m("a", { next_check_at: "2027-04-10T15:02:00Z" })], [], now)).toEqual([]);
    expect(matchesToPoll([m("a", { next_check_at: "2027-04-10T14:59:00Z" })], [], now)).toEqual(["a"]);
    expect(matchesToPoll([m("u", { linked: false }), m("f", { scheduled_start: "2027-04-10T16:00:00Z" })], [], now)).toEqual([]);
    expect(matchesToPoll([m("e", { ended_at: "2027-04-10T14:55:00Z" })], [], now)).toEqual(["e"]);
    expect(matchesToPoll([m("e", { ended_at: "2027-04-10T14:55:00Z", settled: true })], [], now)).toEqual([]);
  });
  it("fits the free 100 requests: 8 scorecards + score checks on a single-match day", () => {
    expect(8 * SCORECARD_COST + 15 * INFO_COST).toBeLessThan(100);
    expect(2 * 4 * SCORECARD_COST + 15 * INFO_COST).toBeLessThan(100);
  });
});

const SC: ApiScorecard = {
  matchStarted: true, matchEnded: true, status: "Chennai Super Kings won by 10 runs", matchWinner: "Chennai Super Kings",
  score: [{ r: 180, w: 5, o: 20, inning: "Chennai Super Kings Inning 1" }, { r: 170, w: 8, o: 20, inning: "Mumbai Indians Inning 1" },
          { r: 12, w: 1, o: 1, inning: "Mumbai Indians Super Over" }],
  scorecard: [
    { inning: "Chennai Super Kings Inning 1",
      batting: [
        { batsman: { id: "x1", name: "Ruturaj Gaikwad" }, r: 62, b: 40, "4s": 6, "6s": 2, "dismissal-text": "c Tilak Varma b Jasprit Bumrah", dismissal: "catch" },
        { batsman: { id: "x2", name: "Shivam Dube" }, r: 0, b: 1, "dismissal-text": "lbw b Jasprit Bumrah", dismissal: "lbw", bowler: { id: "y1", name: "Jasprit Bumrah" } },
        { batsman: { id: "x3", name: "MS Dhoni" }, r: 10, b: 4, "dismissal-text": "not out" },
      ],
      bowling: [{ bowler: { id: "y1", name: "Jasprit Bumrah" }, o: 4, m: 1, r: 20, w: 2, "0s": 12 }],
      catching: [{ catcher: { id: "y2", name: "Tilak Varma" }, catch: 1, cb: 0, lbw: 0, bowled: 0 }, { catcher: { id: "y1", name: "Jasprit Bumrah" }, catch: 0, cb: 1, lbw: 1, bowled: 0 }] },
    { inning: "Mumbai Indians Inning 1",
      batting: [{ batsman: { id: "y2", name: "Tilak Varma" }, r: 30, b: 20, "4s": 2, "6s": 1, "dismissal-text": "run out (Ravindra Jadeja)" }],
      bowling: [{ bowler: { id: "x4", name: "Ravindra Jadeja" }, o: "3.4", r: 30, w: 1 }] },
    { inning: "Mumbai Indians Super Over", batting: [{ batsman: { id: "y2", name: "Tilak Varma" }, r: 12, b: 6 }] },
  ],
};

describe("scorecard parsing", () => {
  const { players, superOverDropped } = parseScorecard(SC);
  it("drops the Super Over", () => {
    expect(superOverDropped).toBe(1);
    expect(players.get("y2")!.s.runs).toBe(30);
  });
  it("reads batting, bowling, catches (incl. caught & bowled), LBW/bowled and run outs", () => {
    expect(players.get("x1")!.s).toMatchObject({ runs: 62, balls: 40, fours: 6, sixes: 2, out: true });
    expect(players.get("x2")!.s).toMatchObject({ runs: 0, balls: 1, out: true });
    expect(players.get("x3")!.s.out).toBeUndefined();
    expect(players.get("y1")!.s).toMatchObject({ ballsBowled: 24, maidens: 1, runsConceded: 20, wickets: 2, lbwBowledWickets: 1, catches: 1 });   // c&b counts as a catch
    expect(players.get("y2")!.s.catches).toBe(1);
    expect(players.get("x4")!.s).toMatchObject({ ballsBowled: 22, runOutsDirect: 1 });
  });
  it("live summary uses team codes and leaves out the Super Over", () => {
    const l = liveSummary(SC, (n) => ({ "Chennai Super Kings": "CSK", "Mumbai Indians": "MI" } as Record<string, string>)[n] ?? null);
    expect(l.innings).toEqual([{ team: "CSK", runs: 180, wickets: 5, overs: "20" }, { team: "MI", runs: 170, wickets: 8, overs: "20" }]);
  });
});

describe("name matching", () => {
  const ours = [{ id: "P1", name: "Ruturaj Gaikwad" }, { id: "P2", name: "MS Dhoni" }, { id: "P3", name: "Rohit Sharma" }, { id: "P4", name: "Abhishek Sharma" }];
  it("matches exact names and surname + initial, but never guesses between two", () => {
    expect(matchPlayer("Ruturaj Gaikwad", ours)).toBe("P1");
    expect(matchPlayer("M.S. Dhoni", ours)).toBe("P2");
    expect(matchPlayer("R Sharma", ours)).toBe("P3");
    expect(matchPlayer("Sharma", [{ id: "a", name: "Rohit Sharma" }, { id: "b", name: "Rahul Sharma" }])).toBeNull();
  });
});

describe("points and user totals", () => {
  const P = new Map<string, OurPlayer>([
    ["RG", { id: "RG", name: "Ruturaj Gaikwad", role: "BAT", isOverseas: false, teamCode: "CSK" }],
    ["JB", { id: "JB", name: "Jasprit Bumrah", role: "BOWL", isOverseas: false, teamCode: "MI" }],
    ["NA", { id: "NA", name: "Noor Ahmad", role: "BOWL", isOverseas: true, teamCode: "CSK" }],
  ]);
  const stats = new Map([["RG", { runs: 62, balls: 40, fours: 6, sixes: 2, out: true }], ["JB", { ballsBowled: 24, maidens: 1, runsConceded: 20, wickets: 2, lbwBowledWickets: 1 }]]);
  const res = playerResults({ stats, players: P, xi: new Set(["RG", "JB", "NA"]), potm: "RG", winnerCode: "CSK", format: "T20" });
  const by = new Map(res.map((r) => [r.player_id, r]));
  it("scores each player and gives the winning-team bonus to the winners' XI only", () => {
    // RG: XI 4 + POTM 20 + 62 + 24 + 12 + 50-bonus 15 + SR 155 (+14)
    expect(by.get("RG")!.points).toBe(4 + 20 + 62 + 24 + 12 + 15 + 14);
    expect(by.get("RG")!.win_bonus).toBe(4);
    expect(by.get("JB")!.win_bonus).toBe(0);
    expect(by.get("NA")).toMatchObject({ points: 4, win_bonus: 4, in_xi: true });   // in the XI, did nothing else
  });
  it("applies captain, vice-captain and boosters, never multiplying the win bonus", () => {
    const team = { user_id: "u", player_ids: ["RG", "JB", "NA"], captain_id: "RG", vice_captain_id: "JB", booster: "foreign_2x" as const, twelfth_man_id: null };
    const u = userMatchPoints(team, by, P, M);
    const rg = by.get("RG")!.points, jb = by.get("JB")!.points;
    expect(u.breakdown.RG).toMatchObject({ mult: 2, bonus: 4, total: rg * 2 + 4 });
    expect(u.breakdown.JB.total).toBe(jb * 1.5);
    expect(u.breakdown.NA).toMatchObject({ mult: 2, total: 4 * 2 + 4 });         // overseas 2X
    expect(u.total).toBe(rg * 2 + 4 + jb * 1.5 + 12);
  });
  it("keeps the 12TH MAN out of the team total until the match ends", () => {
    const team = { user_id: "u", player_ids: ["JB"], captain_id: "JB", vice_captain_id: "x", booster: "twelfth_man" as const, twelfth_man_id: "RG" };
    const live = userMatchPoints(team, by, P, M, false);
    const done = userMatchPoints(team, by, P, M, true);
    expect(live.total).toBe(live.withoutTwelfth);
    expect(live.breakdown.RG.total).toBeGreaterThan(0);                 // owner still sees his points
    expect(done.total).toBe(Math.round((live.withoutTwelfth + live.twelfth) * 10) / 10);
  });
  it("counts the 12TH MAN at 2x only with that booster", () => {
    const team = { user_id: "u", player_ids: ["JB"], captain_id: "JB", vice_captain_id: "x", booster: "twelfth_man" as const, twelfth_man_id: "RG" };
    const u = userMatchPoints(team, by, P, M);
    expect(u.breakdown.RG.mult).toBe(2);
    const noBoost = userMatchPoints({ ...team, booster: null }, by, P, M);
    expect(noBoost.breakdown.RG).toBeUndefined();
  });
});
