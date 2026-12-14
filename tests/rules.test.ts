import { describe, expect, it } from "vitest";
import { blockReason, IPL_2027_RULES as R, RulePlayer, validateSquad } from "../src/lib/rules";

let n = 0;
const p = (role: RulePlayer["role"], over = false, credits = 8, fr = "CSK"): RulePlayer => ({
  id: `p${++n}`, name: `P${n}`, role, isOverseas: over, credits, franchiseCode: fr,
});
// A valid XI: 1 WK, 4 BAT, 2 AR, 4 BOWL; 4 overseas; 88 credits; max 4 per team.
const valid = () => [
  p("WK", false, 8, "CSK"), p("BAT", false, 8, "CSK"), p("BAT", true, 8, "MI"), p("BAT", false, 8, "MI"),
  p("BAT", false, 8, "RCB"), p("AR", true, 8, "RCB"), p("AR", false, 8, "GT"), p("BOWL", true, 8, "GT"),
  p("BOWL", false, 8, "DC"), p("BOWL", true, 8, "DC"), p("BOWL", false, 8, "KKR"),
];

describe("squad rules", () => {
  it("accepts a valid XI", () => {
    const xi = valid();
    expect(validateSquad(xi, R, xi[0].id, xi[1].id)).toEqual([]);
  });
  it("requires exactly 11", () => {
    expect(validateSquad(valid().slice(0, 10), R).join()).toMatch(/exactly 11/);
  });
  it("rejects a fifth overseas player", () => {
    const xi = valid();
    xi[1] = p("BAT", true, 8, "CSK");
    expect(validateSquad(xi, R).join()).toMatch(/overseas/);
    expect(validateSquad(xi, R).join()).toMatch(/at least 7 Indian/);
  });
  it("enforces the 100-credit budget", () => {
    const xi = valid();
    xi[0] = p("WK", false, 20.5, "CSK");
    expect(validateSquad(xi, R).join()).toMatch(/credit budget/);
  });
  it("enforces role minimums", () => {
    const xi = valid();
    xi[0] = p("BAT", false, 8, "CSK"); // no wicketkeeper
    expect(validateSquad(xi, R).join()).toMatch(/1 wicketkeeper/);
    const xi2 = valid();
    xi2[10] = p("AR", false, 8, "KKR"); // only 3 bowlers -> still fine
    expect(validateSquad(xi2, R)).toEqual([]);
    xi2[9] = p("AR", true, 8, "DC"); // 2 bowlers
    expect(validateSquad(xi2, R).join()).toMatch(/3 bowlers/);
  });
  it("caps players from one real team at 6", () => {
    const xi = valid().map((x) => ({ ...x, franchiseCode: "CSK" }));
    expect(validateSquad(xi, R).join()).toMatch(/at most 6 players from CSK/);
  });
  it("checks captain and vice-captain", () => {
    const xi = valid();
    expect(validateSquad(xi, R, xi[0].id, xi[0].id).join()).toMatch(/different/);
    expect(validateSquad(xi, R, null, xi[0].id).join()).toMatch(/captain/);
    expect(validateSquad(xi, R, "outsider", xi[1].id).join()).toMatch(/in your XI/);
  });
  it("blocks a pick that would make role minimums impossible", () => {
    const eight = Array.from({ length: 8 }, (_, i) => p("BAT", false, 8, ["CSK", "MI", "RCB"][i % 3]));
    // 3 slots left, still need WK + AR + 3 BOWL = 5 -> any pick blocked already
    expect(blockReason(eight, p("BOWL"), R)).toMatch(/Keep room/);
  });
  it("blocks a fifth overseas pick live", () => {
    const four = [p("BAT", true, 8, "MI"), p("BAT", true, 8, "RCB"), p("BOWL", true, 8, "GT"), p("AR", true, 8, "DC")];
    expect(blockReason(four, p("BOWL", true, 8, "KKR"), R)).toMatch(/overseas/);
    expect(blockReason(four, p("WK", false, 8, "KKR"), R)).toBeNull();
  });
});
