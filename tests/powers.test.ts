import { describe, expect, it } from "vitest";
import { multiplierFor, playerTotal, type Multipliers } from "../src/lib/powers";

const M: Multipliers = { captain: 2, viceCaptain: 1.5, foreign_2x: 2, indian_2x: 2, twelfth_man: 2, stacking: "multiply" };

describe("multipliers", () => {
  it("captain 2x, vice-captain 1.5x, everyone else 1x", () => {
    expect(multiplierFor({ isCaptain: true, isOverseas: false }, null, M)).toBe(2);
    expect(multiplierFor({ isViceCaptain: true, isOverseas: false }, null, M)).toBe(1.5);
    expect(multiplierFor({ isOverseas: true }, null, M)).toBe(1);
  });
  it("Foreign 2X doubles only overseas players, and multiplies with captain", () => {
    expect(multiplierFor({ isOverseas: true }, "foreign_2x", M)).toBe(2);
    expect(multiplierFor({ isOverseas: false }, "foreign_2x", M)).toBe(1);
    expect(multiplierFor({ isCaptain: true, isOverseas: true }, "foreign_2x", M)).toBe(4);
    expect(multiplierFor({ isViceCaptain: true, isOverseas: true }, "foreign_2x", M)).toBe(3);
  });
  it("Indian 2X doubles only Indian players", () => {
    expect(multiplierFor({ isOverseas: false }, "indian_2x", M)).toBe(2);
    expect(multiplierFor({ isOverseas: true }, "indian_2x", M)).toBe(1);
    expect(multiplierFor({ isCaptain: true, isOverseas: false }, "indian_2x", M)).toBe(4);
  });
  it("12TH MAN scores exactly 2x, and only when the power is on", () => {
    expect(multiplierFor({ isTwelfthMan: true, isOverseas: true }, "twelfth_man", M)).toBe(2);
    expect(multiplierFor({ isTwelfthMan: true, isOverseas: true }, null, M)).toBe(0);
  });
  it("never multiplies the winning-team bonus", () => {
    expect(playerTotal(30, 6, { isCaptain: true, isOverseas: true }, "foreign_2x", M).total).toBe(126);
    expect(playerTotal(10, 6, { isTwelfthMan: true, isOverseas: false }, "twelfth_man", M).total).toBe(26);
  });
});
