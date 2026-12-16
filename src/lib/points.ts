// CRICSTAR 11 fantasy points system.
// Modelled on the scoring used by the big Indian fantasy platforms (Dream11's T20/ODI tables,
// the official IPL season-long game), plus CRICSTAR's own extras: winning-team bonus,
// Player of the Match and a hat-trick bonus. One table for T20 (IPL, T20 World Cup, BBL)
// and one for ODI (ODI World Cup, Champions Trophy).

export type Format = "T20" | "ODI";

export interface Band { label: string; min?: number; max?: number; pts: number }

export interface PointsTable {
  general: { playingXI: number; impactSub: number; winningTeam: number; playerOfMatch: number };
  batting: {
    run: number; four: number; six: number;
    milestones: { at: number; pts: number }[];       // only the highest one reached counts
    duck: number; duckForBowlers: boolean;            // whether bowlers also lose points for a duck
    srMinBalls: number; strikeRate: Band[];           // 0 = any number of balls
    srForBowlers: boolean;                            // whether bowlers are scored on strike rate too
  };
  bowling: {
    dotBallsPerPoint: number; wicket: number; lbwBowled: number;   // dotBallsPerPoint 0 = dot balls not scored
    hauls: { at: number; pts: number }[];             // only the highest haul counts
    maiden: number; hatTrick: number;
    ecoMinOvers: number; economy: Band[];             // 0 = no minimum overs
  };
  fielding: { catch: number; threeCatchBonus: number; stumping: number; runOutDirect: number; runOutShared: number };
  multipliers: { captain: number; viceCaptain: number };
}

export const POINTS: Record<Format, PointsTable> = {
  // T20 numbers set by the owner, 16 Dec 2026.
  T20: {
    general: { playingXI: 4, impactSub: 4, winningTeam: 4, playerOfMatch: 20 },
    batting: {
      run: 1, four: 4, six: 6,
      milestones: [{ at: 25, pts: 4 }, { at: 50, pts: 15 }, { at: 75, pts: 20 }, { at: 100, pts: 30 }],
      duck: -20, duckForBowlers: true,
      srMinBalls: 6, srForBowlers: true,
      strikeRate: [
        { label: "Above 170", min: 170.01, pts: 16 },
        { label: "150.01 – 170", min: 150.01, max: 170, pts: 14 },
        { label: "130 – 150", min: 130, max: 150, pts: 12 },
        { label: "60 – 70", min: 60, max: 70, pts: -12 },
        { label: "50 – 59.99", min: 50, max: 59.99, pts: -14 },
        { label: "Below 50", max: 49.99, pts: -16 },
      ],
    },
    bowling: {
      dotBallsPerPoint: 0, wicket: 30, lbwBowled: 8,   // dot balls: not scored (not in the free data)
      hauls: [{ at: 3, pts: 10 }, { at: 4, pts: 15 }, { at: 5, pts: 25 }],
      maiden: 25, hatTrick: 50,
      ecoMinOvers: 1,
      economy: [
        { label: "Below 5", max: 4.99, pts: 16 },
        { label: "5 – 5.99", min: 5, max: 5.99, pts: 14 },
        { label: "6 – 7", min: 6, max: 7, pts: 12 },
        { label: "10 – 11", min: 10, max: 11, pts: -12 },
        { label: "11.01 – 12", min: 11.01, max: 12, pts: -14 },
        { label: "Above 12", min: 12.01, pts: -16 },
      ],
    },
    fielding: { catch: 8, threeCatchBonus: 4, stumping: 12, runOutDirect: 12, runOutShared: 6 },
    multipliers: { captain: 2, viceCaptain: 1.5 },
  },
  ODI: {
    general: { playingXI: 4, impactSub: 4, winningTeam: 4, playerOfMatch: 20 },
    batting: {
      run: 1, four: 4, six: 6,
      milestones: [{ at: 25, pts: 4 }, { at: 50, pts: 8 }, { at: 75, pts: 12 }, { at: 100, pts: 16 }, { at: 125, pts: 20 }, { at: 150, pts: 24 }],
      duck: -3, duckForBowlers: false,
      srMinBalls: 20, srForBowlers: false,
      strikeRate: [
        { label: "Above 140", min: 140.01, pts: 6 },
        { label: "120.01 – 140", min: 120.01, max: 140, pts: 4 },
        { label: "100 – 120", min: 100, max: 120, pts: 2 },
        { label: "40 – 50", min: 40, max: 50, pts: -2 },
        { label: "30 – 39.99", min: 30, max: 39.99, pts: -4 },
        { label: "Below 30", max: 29.99, pts: -6 },
      ],
    },
    bowling: {
      dotBallsPerPoint: 0, wicket: 30, lbwBowled: 8,   // dot balls: not scored (not in the free data)
      hauls: [{ at: 4, pts: 4 }, { at: 5, pts: 8 }, { at: 6, pts: 12 }],
      maiden: 4, hatTrick: 20,
      ecoMinOvers: 5,
      economy: [
        { label: "Below 2.5", max: 2.49, pts: 6 },
        { label: "2.5 – 3.49", min: 2.5, max: 3.49, pts: 4 },
        { label: "3.5 – 4.5", min: 3.5, max: 4.5, pts: 2 },
        { label: "7 – 8", min: 7, max: 8, pts: -2 },
        { label: "8.01 – 9", min: 8.01, max: 9, pts: -4 },
        { label: "Above 9", min: 9.01, pts: -6 },
      ],
    },
    fielding: { catch: 8, threeCatchBonus: 4, stumping: 12, runOutDirect: 12, runOutShared: 6 },
    multipliers: { captain: 2, viceCaptain: 1.5 },
  },
};

/** One player's real match numbers, as the scoring feed will provide them. */
export interface MatchStats {
  role: "WK" | "BAT" | "AR" | "BOWL";
  inPlayingXI?: boolean; impactSub?: boolean;
  runs?: number; balls?: number; fours?: number; sixes?: number; out?: boolean;
  ballsBowled?: number; runsConceded?: number; dots?: number; maidens?: number;
  wickets?: number; lbwBowledWickets?: number; hatTricks?: number;
  catches?: number; stumpings?: number; runOutsDirect?: number; runOutsShared?: number;
  playerOfMatch?: boolean;
}

const inBand = (v: number, b: Band) => (b.min === undefined || v >= b.min) && (b.max === undefined || v <= b.max);
const top = (n: number, steps: { at: number; pts: number }[]) => steps.filter((s) => n >= s.at).at(-1)?.pts ?? 0;
const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Base fantasy points for one player in one match, before captain/vice-captain and boosters.
 * Counts the normal match only: the scoring feed must leave Super Over deliveries out of MatchStats.
 * Excludes the winning-team bonus, which is added once per player outside multipliers.
 */
export function basePoints(s: MatchStats, format: Format): number {
  const t = POINTS[format];
  let p = 0;
  if (s.inPlayingXI) p += t.general.playingXI;
  else if (s.impactSub) p += t.general.impactSub;
  if (s.playerOfMatch) p += t.general.playerOfMatch;

  // Batting
  const runs = s.runs ?? 0, balls = s.balls ?? 0;
  p += runs * t.batting.run + (s.fours ?? 0) * t.batting.four + (s.sixes ?? 0) * t.batting.six;
  p += top(runs, t.batting.milestones);
  const duck = !!s.out && runs === 0;
  if (duck && (s.role !== "BOWL" || t.batting.duckForBowlers)) p += t.batting.duck;
  // A duck costs the duck penalty only: no strike-rate penalty on top.
  if (!duck && (s.role !== "BOWL" || t.batting.srForBowlers) && balls > 0 && balls >= t.batting.srMinBalls) {
    const sr = r2((runs / balls) * 100);
    p += t.batting.strikeRate.find((b) => inBand(sr, b))?.pts ?? 0;
  }

  // Bowling
  const wk = s.wickets ?? 0;
  if (t.bowling.dotBallsPerPoint > 0) p += Math.floor((s.dots ?? 0) / t.bowling.dotBallsPerPoint);
  p += wk * t.bowling.wicket + (s.lbwBowledWickets ?? 0) * t.bowling.lbwBowled;
  p += top(wk, t.bowling.hauls);
  p += (s.maidens ?? 0) * t.bowling.maiden + (s.hatTricks ?? 0) * t.bowling.hatTrick;
  const bb = s.ballsBowled ?? 0;
  if (bb > 0 && bb >= t.bowling.ecoMinOvers * 6) {
    const eco = r2(((s.runsConceded ?? 0) / bb) * 6);
    p += t.bowling.economy.find((b) => inBand(eco, b))?.pts ?? 0;
  }

  // Fielding
  const c = s.catches ?? 0;
  p += c * t.fielding.catch + (c >= 3 ? t.fielding.threeCatchBonus : 0);
  p += (s.stumpings ?? 0) * t.fielding.stumping;
  p += (s.runOutsDirect ?? 0) * t.fielding.runOutDirect + (s.runOutsShared ?? 0) * t.fielding.runOutShared;
  return p;
}
