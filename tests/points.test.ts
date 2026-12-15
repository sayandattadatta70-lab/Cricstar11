import { describe, expect, it } from "vitest";
import { basePoints } from "../src/lib/points";

describe("fantasy points", () => {
  it("scores a T20 batting cameo with boundaries, milestone and strike rate", () => {
    // 52 off 30: 52 runs + 5 fours(20) + 3 sixes(18) + half-century(8) + SR 173.33 (+6) + XI(4)
    expect(basePoints({ role: "BAT", inPlayingXI: true, runs: 52, balls: 30, fours: 5, sixes: 3, out: true }, "T20")).toBe(52 + 20 + 18 + 8 + 6 + 4);
  });
  it("only the highest milestone counts", () => {
    // 100 off 60 (SR 166.67 → +4): 100 + 16 + 4
    expect(basePoints({ role: "BAT", runs: 100, balls: 60 }, "T20")).toBe(120);
  });
  it("ducks cost batters but not bowlers", () => {
    expect(basePoints({ role: "BAT", runs: 0, balls: 3, out: true }, "T20")).toBe(-2);
    expect(basePoints({ role: "BOWL", runs: 0, balls: 3, out: true }, "T20")).toBe(0);
  });
  it("strike-rate penalties need the minimum balls", () => {
    expect(basePoints({ role: "BAT", runs: 5, balls: 9 }, "T20")).toBe(5);       // only 9 balls: no SR points
    expect(basePoints({ role: "BAT", runs: 5, balls: 12 }, "T20")).toBe(5 - 6);  // SR 41.67
  });
  it("scores a T20 four-for with a maiden and good economy", () => {
    // 4 overs, 20 runs (eco 5.0 → +4), 12 dots, 4 wkts (2 lbw/bowled), 1 maiden, XI
    const p = basePoints({ role: "BOWL", inPlayingXI: true, ballsBowled: 24, runsConceded: 20, dots: 12, wickets: 4, lbwBowledWickets: 2, maidens: 1 }, "T20");
    expect(p).toBe(4 + 12 + 120 + 16 + 8 + 12 + 4);
  });
  it("economy needs 2 overs in T20 and is penalised when expensive", () => {
    expect(basePoints({ role: "BOWL", ballsBowled: 6, runsConceded: 20 }, "T20")).toBe(0);
    expect(basePoints({ role: "BOWL", ballsBowled: 24, runsConceded: 50 }, "T20")).toBe(-6); // 12.5 rpo
  });
  it("fielding: catches, 3-catch bonus, stumping, run outs", () => {
    expect(basePoints({ role: "WK", catches: 3, stumpings: 1, runOutsDirect: 1, runOutsShared: 1 }, "T20")).toBe(24 + 4 + 12 + 12 + 6);
  });
  it("hat-trick and Player of the Match", () => {
    expect(basePoints({ role: "BOWL", wickets: 3, hatTricks: 1, playerOfMatch: true }, "T20")).toBe(90 + 4 + 20 + 20);
  });
  it("ODI uses its own milestones, dot rate and economy bands", () => {
    // 150 off 120 (SR 125 → +4): 150 + 24 + 4
    expect(basePoints({ role: "BAT", runs: 150, balls: 120 }, "ODI")).toBe(178);
    // 10 overs, 30 runs (eco 3.0 → +4), 30 dots (→ 10), 5 wkts (+8 haul)
    expect(basePoints({ role: "BOWL", ballsBowled: 60, runsConceded: 30, dots: 30, wickets: 5 }, "ODI")).toBe(4 + 10 + 150 + 8);
  });
});
