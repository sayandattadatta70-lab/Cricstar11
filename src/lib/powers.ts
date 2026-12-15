// Super Powers and multipliers (owner-confirmed 15 Dec 2026). The numbers come from
// the active rule version; this file only knows how they combine.
export type Power = "foreign_2x" | "indian_2x" | "twelfth_man";

export interface Multipliers {
  captain: number; viceCaptain: number;
  foreign_2x: number; indian_2x: number; twelfth_man: number;
  stacking: "multiply";
}

export const POWER_LABEL: Record<Power, string> = {
  foreign_2x: "Foreign Player 2X",
  indian_2x: "Indian Players 2X",
  twelfth_man: "Secret 12TH MAN",
};
export const POWER_BLURB: Record<Power, string> = {
  foreign_2x: "Every overseas player in your XI scores double.",
  indian_2x: "Every Indian player in your XI scores double.",
  twelfth_man: "Pick one extra player outside your XI, free of credits, who scores double. Hidden from everyone until the match ends.",
};

export const POWER_ICON: Record<Power, string> = { foreign_2x: "✈️", indian_2x: "🇮🇳", twelfth_man: "🤫" };
export const POWER_SHORT: Record<Power, string> = { foreign_2x: "OS 2X", indian_2x: "IND 2X", twelfth_man: "12TH 2X" };

/** Does this player get the booster's 2x? (The 12TH MAN is checked by id elsewhere.) */
export function eligibleFor(power: Power | null, p: { isOverseas: boolean }): boolean {
  if (power === "foreign_2x") return p.isOverseas;
  if (power === "indian_2x") return !p.isOverseas;
  return false;
}

export interface Slot { isCaptain?: boolean; isViceCaptain?: boolean; isOverseas: boolean; isTwelfthMan?: boolean }

/** Multiplier on a player's event points. The Winning Team Bonus is never multiplied. */
export function multiplierFor(slot: Slot, power: Power | null, m: Multipliers): number {
  if (slot.isTwelfthMan) return power === "twelfth_man" ? m.twelfth_man : 0;
  let x = 1;
  if (slot.isCaptain) x *= m.captain;
  else if (slot.isViceCaptain) x *= m.viceCaptain;
  if (power === "foreign_2x" && slot.isOverseas) x *= m.foreign_2x;
  if (power === "indian_2x" && !slot.isOverseas) x *= m.indian_2x;
  return x;
}

/** Fantasy points for one player: boosted event points plus the unboosted winning-team bonus. */
export function playerTotal(eventPoints: number, winningBonus: number, slot: Slot, power: Power | null, m: Multipliers) {
  const mult = multiplierFor(slot, power, m);
  return { base: eventPoints, multiplier: mult, boosted: eventPoints * mult, bonus: mult > 0 ? winningBonus : 0, total: eventPoints * mult + (mult > 0 ? winningBonus : 0) };
}
