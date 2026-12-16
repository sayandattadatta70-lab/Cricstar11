import { describe, expect, it } from "vitest";
import { basePoints } from "../src/lib/points";

describe("fantasy points · T20 (owner's numbers)", () => {
  it("batting cameo: boundaries, 50 bonus and strike rate", () => {
    // 52 off 30: 52 + 5 fours(20) + 3 sixes(18) + fifty(15) + SR 173.33 (+16) + XI(4)
    expect(basePoints({ role: "BAT", inPlayingXI: true, runs: 52, balls: 30, fours: 5, sixes: 3, out: true }, "T20")).toBe(52 + 20 + 18 + 15 + 16 + 4);
  });
  it("only the highest milestone counts: 75 → +20, 100 → +30", () => {
    expect(basePoints({ role: "BAT", runs: 75, balls: 50 }, "T20")).toBe(75 + 20 + 12); // SR exactly 150 → 130–150 band (+12)
  });
  it("century: +30 and strike-rate band", () => {
    expect(basePoints({ role: "BAT", runs: 100, balls: 60 }, "T20")).toBe(100 + 30 + 14); // SR 166.67
  });
  it("a duck is -20 for every player and nothing more", () => {
    expect(basePoints({ role: "BAT", runs: 0, balls: 3, out: true }, "T20")).toBe(-20);
    expect(basePoints({ role: "BOWL", runs: 0, balls: 1, out: true }, "T20")).toBe(-20);
  });
  it("bowlers are scored on strike rate in T20", () => {
    expect(basePoints({ role: "BOWL", runs: 12, balls: 6 }, "T20")).toBe(12 + 16);  // SR 200
    expect(basePoints({ role: "BOWL", runs: 2, balls: 6 }, "T20")).toBe(2 - 16);    // SR 33
    expect(basePoints({ role: "BOWL", runs: 2, balls: 5 }, "T20")).toBe(2);         // under 6 balls
  });
  it("not out on 0 is not a duck, so strike rate applies", () => {
    expect(basePoints({ role: "BAT", runs: 0, balls: 6, out: false }, "T20")).toBe(-16);
  });
  it("strike rate needs at least 6 balls", () => {
    expect(basePoints({ role: "BAT", runs: 10, balls: 5 }, "T20")).toBe(10);       // 5 balls: no SR points
    expect(basePoints({ role: "BAT", runs: 12, balls: 6 }, "T20")).toBe(12 + 16);  // SR 200
    expect(basePoints({ role: "BAT", runs: 0, balls: 0 }, "T20")).toBe(0);
  });
  it("bowling: hauls 10/15/25, maiden 25, economy bands ±10 more", () => {
    // 4 overs, 20 runs (eco 5.0 → +14), 12 dots, 4 wkts (2 lbw/bowled), 1 maiden, XI
    const p = basePoints({ role: "BOWL", inPlayingXI: true, ballsBowled: 24, runsConceded: 20, dots: 12, wickets: 4, lbwBowledWickets: 2, maidens: 1 }, "T20");
    expect(p).toBe(4 + 12 + 120 + 16 + 15 + 25 + 14);
  });
  it("economy needs at least 2 overs", () => {
    expect(basePoints({ role: "BOWL", ballsBowled: 6, runsConceded: 20 }, "T20")).toBe(0);              // 1 over: none
    expect(basePoints({ role: "BOWL", ballsBowled: 11, runsConceded: 30 }, "T20")).toBe(0);             // 1.5 overs: none
    expect(basePoints({ role: "BOWL", ballsBowled: 12, runsConceded: 30 }, "T20")).toBe(-16);           // 15 rpo
    expect(basePoints({ role: "BOWL", ballsBowled: 12, runsConceded: 6, dots: 8 }, "T20")).toBe(8 + 16);
  });
  it("5-wicket haul with a hat-trick", () => {
    expect(basePoints({ role: "BOWL", wickets: 5, hatTricks: 1 }, "T20")).toBe(150 + 25 + 50);
  });
  it("fielding unchanged", () => {
    expect(basePoints({ role: "WK", catches: 3, stumpings: 1, runOutsDirect: 1, runOutsShared: 1 }, "T20")).toBe(24 + 4 + 12 + 12 + 6);
  });
});

describe("fantasy points · ODI (unchanged)", () => {
  it("uses its own milestones, dot rate and economy bands", () => {
    expect(basePoints({ role: "BAT", runs: 150, balls: 120 }, "ODI")).toBe(178);
    expect(basePoints({ role: "BOWL", ballsBowled: 60, runsConceded: 30, dots: 30, wickets: 5 }, "ODI")).toBe(4 + 10 + 150 + 8);
    expect(basePoints({ role: "BOWL", runs: 0, balls: 2, out: true }, "ODI")).toBe(0);
  });
});
