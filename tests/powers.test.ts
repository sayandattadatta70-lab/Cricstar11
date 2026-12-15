import { describe, expect, it } from "vitest";
import { multiplierFor, playerTotal, type Multipliers } from "../src/lib/powers";

const M: Multipliers = {
  captain: 2, viceCaptain: 1.5, double_power: 2, triple_captain_captain: 3,
  wk_2x: 2, batter_2x: 2, ar_2x: 2, bowler_2x: 2, foreign_2x: 2, indian_2x: 2, twelfth_man: 2, stacking: "multiply",
};
const os = { isOverseas: true, role: "BAT" as const };
const ind = { isOverseas: false, role: "BOWL" as const };

describe("multipliers", () => {
  it("captain 2x, vice-captain 1.5x, everyone else 1x", () => {
    expect(multiplierFor({ ...ind, isCaptain: true }, null, M)).toBe(2);
    expect(multiplierFor({ ...ind, isViceCaptain: true }, null, M)).toBe(1.5);
    expect(multiplierFor(os, null, M)).toBe(1);
  });
  it("Overseas 2X and Indian 2X boost only their players, and multiply with C/VC", () => {
    expect(multiplierFor(os, "foreign_2x", M)).toBe(2);
    expect(multiplierFor(ind, "foreign_2x", M)).toBe(1);
    expect(multiplierFor({ ...os, isCaptain: true }, "foreign_2x", M)).toBe(4);
    expect(multiplierFor({ ...ind, isViceCaptain: true }, "indian_2x", M)).toBe(3);
  });
  it("Double Power doubles everyone, captain included", () => {
    expect(multiplierFor(ind, "double_power", M)).toBe(2);
    expect(multiplierFor({ ...os, isCaptain: true }, "double_power", M)).toBe(4);
  });
  it("Triple Captain makes the captain 3x and leaves everyone else alone", () => {
    expect(multiplierFor({ ...ind, isCaptain: true }, "triple_captain", M)).toBe(3);
    expect(multiplierFor({ ...ind, isViceCaptain: true }, "triple_captain", M)).toBe(1.5);
    expect(multiplierFor(os, "triple_captain", M)).toBe(1);
  });
  it("role boosters double only that role", () => {
    expect(multiplierFor({ isOverseas: false, role: "WK" }, "wk_2x", M)).toBe(2);
    expect(multiplierFor(os, "batter_2x", M)).toBe(2);
    expect(multiplierFor(ind, "bowler_2x", M)).toBe(2);
    expect(multiplierFor(ind, "batter_2x", M)).toBe(1);
    expect(multiplierFor({ isOverseas: false, role: "AR" }, "bowler_2x", M)).toBe(1);
    expect(multiplierFor({ isOverseas: true, role: "AR" }, "ar_2x", M)).toBe(2);
    expect(multiplierFor({ isOverseas: false, role: "AR", isCaptain: true }, "ar_2x", M)).toBe(4);
    expect(multiplierFor(ind, "ar_2x", M)).toBe(1);
  });
  it("Wild Card and Free Hit change no multipliers", () => {
    expect(multiplierFor({ ...os, isCaptain: true }, "wild_card", M)).toBe(2);
    expect(multiplierFor(ind, "free_hit", M)).toBe(1);
  });
  it("12TH MAN scores exactly 2x, and only when the booster is on", () => {
    expect(multiplierFor({ ...os, isTwelfthMan: true }, "twelfth_man", M)).toBe(2);
    expect(multiplierFor({ ...os, isTwelfthMan: true }, null, M)).toBe(0);
  });
  it("never multiplies the winning-team bonus", () => {
    expect(playerTotal(30, 4, { ...os, isCaptain: true }, "foreign_2x", M).total).toBe(124);
    expect(playerTotal(10, 4, { ...ind, isTwelfthMan: true }, "twelfth_man", M).total).toBe(24);
  });
});
