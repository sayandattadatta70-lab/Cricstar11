// CRICSTAR 11 squad rules.
// This module gives instant feedback in the browser. The database function
// save_fantasy_team() enforces the same rules again on the server, so the
// browser can never be trusted on its own.

export type Role = "WK" | "BAT" | "AR" | "BOWL";

export const ROLE_LABEL: Record<Role, string> = {
  WK: "Wicketkeeper",
  BAT: "Batter",
  AR: "All-rounder",
  BOWL: "Bowler",
};

export interface SquadRules {
  squadSize: number;
  creditBudget: number;
  maxOverseas: number;
  minIndian: number;
  maxFromOneTeam: number;
  minByRole: Record<Role, number>;
}

// Owner-confirmed rules, 14 Dec 2026.
export const IPL_2027_RULES: SquadRules = {
  squadSize: 11,
  creditBudget: 100,
  maxOverseas: 4,
  minIndian: 7,
  maxFromOneTeam: 6,
  minByRole: { WK: 1, BAT: 3, AR: 1, BOWL: 3 },
};

export interface RulePlayer {
  id: string;
  name: string;
  role: Role;
  isOverseas: boolean;
  credits: number;
  franchiseCode: string;
}

export interface SquadSummary {
  count: number;
  creditsUsed: number;
  creditsLeft: number;
  overseas: number;
  indian: number;
  byRole: Record<Role, number>;
  byFranchise: Record<string, number>;
}

export function summarise(players: RulePlayer[], rules: SquadRules): SquadSummary {
  const byRole: Record<Role, number> = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
  const byFranchise: Record<string, number> = {};
  let creditsUsed = 0;
  let overseas = 0;
  for (const p of players) {
    byRole[p.role] += 1;
    byFranchise[p.franchiseCode] = (byFranchise[p.franchiseCode] ?? 0) + 1;
    creditsUsed += p.credits;
    if (p.isOverseas) overseas += 1;
  }
  creditsUsed = Math.round(creditsUsed * 10) / 10;
  return {
    count: players.length,
    creditsUsed,
    creditsLeft: Math.round((rules.creditBudget - creditsUsed) * 10) / 10,
    overseas,
    indian: players.length - overseas,
    byRole,
    byFranchise,
  };
}

/** Errors that make a complete squad invalid. Empty array = valid. */
export function validateSquad(
  players: RulePlayer[],
  rules: SquadRules,
  captainId?: string | null,
  viceCaptainId?: string | null,
): string[] {
  const errors: string[] = [];
  const ids = new Set(players.map((p) => p.id));
  if (ids.size !== players.length) errors.push("The same player is selected twice.");
  const s = summarise(players, rules);
  if (s.count !== rules.squadSize) errors.push(`You must select exactly ${rules.squadSize} players (you have ${s.count}).`);
  if (s.creditsUsed > rules.creditBudget) errors.push(`You have exceeded the credit budget (${s.creditsUsed}/${rules.creditBudget}).`);
  if (s.overseas > rules.maxOverseas) errors.push(`You have exceeded the overseas player limit (max ${rules.maxOverseas}).`);
  if (s.indian < rules.minIndian) errors.push(`You need at least ${rules.minIndian} Indian players.`);
  for (const role of Object.keys(rules.minByRole) as Role[]) {
    const min = rules.minByRole[role];
    if (s.byRole[role] < min) errors.push(`You need at least ${min} ${ROLE_LABEL[role].toLowerCase()}${min > 1 ? "s" : ""}.`);
  }
  for (const [fr, n] of Object.entries(s.byFranchise)) {
    if (n > rules.maxFromOneTeam) errors.push(`You can pick at most ${rules.maxFromOneTeam} players from ${fr}.`);
  }
  if (captainId !== undefined || viceCaptainId !== undefined) {
    if (!captainId) errors.push("Choose a captain.");
    if (!viceCaptainId) errors.push("Choose a vice-captain.");
    if (captainId && !ids.has(captainId)) errors.push("Your captain must be in your XI.");
    if (viceCaptainId && !ids.has(viceCaptainId)) errors.push("Your vice-captain must be in your XI.");
    if (captainId && captainId === viceCaptainId) errors.push("Captain and vice-captain must be different players.");
  }
  return errors;
}

/**
 * Why a player can't be added to the current (partial) selection, or null if
 * adding is allowed. Also stops picks that would make the role minimums
 * impossible to reach with the slots left.
 */
export function blockReason(current: RulePlayer[], candidate: RulePlayer, rules: SquadRules): string | null {
  if (current.some((p) => p.id === candidate.id)) return null;
  if (current.length >= rules.squadSize) return `Your XI is full (${rules.squadSize}/${rules.squadSize}).`;
  const next = [...current, candidate];
  const s = summarise(next, rules);
  if (s.creditsUsed > rules.creditBudget) return `Not enough credits (${summarise(current, rules).creditsLeft} left).`;
  if (s.overseas > rules.maxOverseas) return `You have exceeded the overseas player limit (max ${rules.maxOverseas}).`;
  const slotsLeft = rules.squadSize - s.count;
  if (rules.minIndian - s.indian > slotsLeft) return `You need at least ${rules.minIndian} Indian players.`;
  if ((s.byFranchise[candidate.franchiseCode] ?? 0) > rules.maxFromOneTeam)
    return `Max ${rules.maxFromOneTeam} players from ${candidate.franchiseCode}.`;
  let rolesStillNeeded = 0;
  for (const role of Object.keys(rules.minByRole) as Role[]) {
    rolesStillNeeded += Math.max(0, rules.minByRole[role] - s.byRole[role]);
  }
  if (rolesStillNeeded > slotsLeft) return "Keep room for the minimum wicketkeeper, batters, all-rounder and bowlers.";
  return null;
}
