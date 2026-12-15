// Boosters (owner-confirmed 15 Dec 2026): each once per season, one per match,
// league and playoffs, no refund if a match is abandoned.
import type { Role } from "./rules";

export type Power =
  | "double_power" | "triple_captain" | "wk_2x" | "batter_2x" | "ar_2x" | "bowler_2x"
  | "foreign_2x" | "indian_2x" | "wild_card" | "free_hit" | "twelfth_man";

export const POWERS: Power[] = [
  "double_power", "triple_captain", "foreign_2x", "indian_2x", "wk_2x", "batter_2x", "ar_2x", "bowler_2x",
  "wild_card", "free_hit", "twelfth_man",
];

export const POWER_LABEL: Record<Power, string> = {
  double_power: "Double Power",
  triple_captain: "Triple Captain",
  wk_2x: "Wicketkeeper 2X",
  batter_2x: "Batter 2X",
  ar_2x: "All-rounder 2X",
  bowler_2x: "Bowler 2X",
  foreign_2x: "Overseas 2X",
  indian_2x: "Indian Players 2X",
  wild_card: "Wild Card",
  free_hit: "Free Hit",
  twelfth_man: "Secret 12TH MAN",
};

export const POWER_BLURB: Record<Power, string> = {
  double_power: "Your whole XI scores double.",
  triple_captain: "Your captain scores 3x instead of 2x.",
  wk_2x: "Every wicketkeeper in your XI scores double.",
  batter_2x: "Every batter in your XI scores double.",
  ar_2x: "Every all-rounder in your XI scores double.",
  bowler_2x: "Every bowler in your XI scores double.",
  foreign_2x: "Every overseas player in your XI scores double.",
  indian_2x: "Every Indian player in your XI scores double.",
  wild_card: "Unlimited free changes before one match. Your new team stays.",
  free_hit: "Unlimited free changes for one match. Your old team comes back after it.",
  twelfth_man: "Pick one extra player outside your XI, free of credits, who scores double. Hidden from everyone until the match ends.",
};

export const POWER_ICON: Record<Power, string> = {
  double_power: "⚡", triple_captain: "👑", wk_2x: "🧤", batter_2x: "🏏", ar_2x: "🔄", bowler_2x: "🎯",
  foreign_2x: "✈️", indian_2x: "IN", wild_card: "🃏", free_hit: "🎁", twelfth_man: "🤫",
};

/** Badge on a boosted player. Team-level boosters (Wild Card, Free Hit) have none. */
export const POWER_SHORT: Record<Power, string> = {
  double_power: "2X", triple_captain: "3X C", wk_2x: "WK 2X", batter_2x: "BAT 2X", ar_2x: "AR 2X", bowler_2x: "BOWL 2X",
  foreign_2x: "OS 2X", indian_2x: "IND 2X", wild_card: "", free_hit: "", twelfth_man: "12TH 2X",
};

export interface Multipliers {
  captain: number; viceCaptain: number;
  double_power: number; triple_captain_captain: number;
  wk_2x: number; batter_2x: number; ar_2x: number; bowler_2x: number;
  foreign_2x: number; indian_2x: number; twelfth_man: number;
  stacking: "multiply";
}

export interface Slot { isCaptain?: boolean; isViceCaptain?: boolean; isOverseas: boolean; role: Role; isTwelfthMan?: boolean }

/** Does this booster boost this player? (The 12TH MAN is matched by id elsewhere.) */
export function eligibleFor(power: Power | null, p: { isOverseas: boolean; role: Role }, isCaptain = false): boolean {
  switch (power) {
    case "double_power": return true;
    case "triple_captain": return isCaptain;
    case "wk_2x": return p.role === "WK";
    case "batter_2x": return p.role === "BAT";
    case "ar_2x": return p.role === "AR";
    case "bowler_2x": return p.role === "BOWL";
    case "foreign_2x": return p.isOverseas;
    case "indian_2x": return !p.isOverseas;
    default: return false;
  }
}

/** Multiplier on a player's event points. The winning-team bonus is never multiplied. */
export function multiplierFor(slot: Slot, power: Power | null, m: Multipliers): number {
  if (slot.isTwelfthMan) return power === "twelfth_man" ? m.twelfth_man : 0;
  let x = 1;
  if (slot.isCaptain) x *= power === "triple_captain" ? m.triple_captain_captain : m.captain;
  else if (slot.isViceCaptain) x *= m.viceCaptain;
  if (power && power !== "triple_captain" && eligibleFor(power, slot)) x *= m[power as "double_power"];
  return x;
}

/** Fantasy points for one player: boosted event points plus the unboosted winning-team bonus. */
export function playerTotal(eventPoints: number, winningBonus: number, slot: Slot, power: Power | null, m: Multipliers) {
  const mult = multiplierFor(slot, power, m);
  const bonus = mult > 0 ? winningBonus : 0;
  return { base: eventPoints, multiplier: mult, boosted: eventPoints * mult, bonus, total: eventPoints * mult + bonus };
}
