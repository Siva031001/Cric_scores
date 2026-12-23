// Tournament batting and bowling statistics. Pure functions over the totals the Stats tab
// already collects from the tournament's completed matches.
//
// Overs are counted in LEGAL BALLS. Adding "3.5" and "4.4" as decimals gives an impossible
// "7.9"; counting balls gives 8 overs 3 balls, shown "8.3".

export type BatRow = {
  key: string; name: string; teamName: string;
  runs: number; balls: number; fours: number; sixes: number; outs: number; innings: number; scores: number[];
};
export type BowlRow = {
  key: string; name: string; teamName: string;
  overs: number; balls: number; runs: number; wickets: number; wides: number; noBalls: number;
  maidens: number; dots: number; innings: number; figures: Array<{ w: number; r: number }>;
};

export const legalBalls = (overs: number, balls: number) => (overs ?? 0) * 6 + (balls ?? 0);
export const oversDisplay = (legal: number) => `${Math.floor(legal / 6)}.${legal % 6}`;

// Undefined (no dismissals, no balls, no wickets) is null, shown as "-". Never a divide by zero.
export const battingAverage = (runs: number, outs: number): number | null => (outs > 0 ? runs / outs : null);
export const strikeRate = (runs: number, balls: number): number | null => (balls > 0 ? (runs / balls) * 100 : null);
export const economy = (runs: number, legal: number): number | null => (legal > 0 ? runs / (legal / 6) : null);
export const bowlingAverage = (runs: number, wickets: number): number | null => (wickets > 0 ? runs / wickets : null);
export const bowlingStrikeRate = (legal: number, wickets: number): number | null => (wickets > 0 ? legal / wickets : null);

/** Best figures: most wickets, then fewest runs. */
export function bestFigures(figs: Array<{ w: number; r: number }>): { w: number; r: number } | null {
  if (!figs.length) return null;
  return [...figs].sort((a, b) => b.w - a.w || a.r - b.r)[0];
}

export const fifties = (scores: number[]) => scores.filter((s) => s >= 50 && s < 100).length;
export const hundreds = (scores: number[]) => scores.filter((s) => s >= 100).length;
export const ducks = (scores: number[], outs: number) => Math.min(outs, scores.filter((s) => s === 0).length);
export const bowlingHauls = (figs: Array<{ w: number; r: number }>) => ({
  threeW: figs.filter((f) => f.w >= 3 && f.w < 5).length,
  fiveW: figs.filter((f) => f.w >= 5).length,
});

/** Team and player search; team '' means all teams; minInnings hides players with too few innings. */
export function filterRows<T extends { name: string; teamName: string; innings: number }>(rows: T[], opts: { team?: string; query?: string; minInnings?: number }): T[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  const min = opts.minInnings ?? 0;
  return rows.filter((r) => (!opts.team || r.teamName === opts.team) && (!q || r.name.toLowerCase().includes(q)) && r.innings >= min);
}

export type BatSort = 'runs' | 'highest' | 'average' | 'strikeRate' | 'fours' | 'sixes' | 'fifties' | 'hundreds';
export type BowlSort = 'wickets' | 'bestFigures' | 'economy' | 'average' | 'strikeRate' | 'dots' | 'maidens';

// Ties are broken by name so the order never jumps around. Undefined values always sort last.
const order = <T>(rows: T[], value: (r: T) => number | null, lowerBetter: boolean, name: (r: T) => string): T[] =>
  [...rows].sort((a, b) => {
    const x = value(a), y = value(b);
    if (x === null && y !== null) return 1;
    if (y === null && x !== null) return -1;
    if (x !== null && y !== null && x !== y) return lowerBetter ? x - y : y - x;
    return name(a).localeCompare(name(b));
  });

export function sortBatting(rows: BatRow[], by: BatSort): BatRow[] {
  const v = (r: BatRow): number | null => {
    switch (by) {
      case 'runs': return r.runs;
      case 'highest': return r.scores.length ? Math.max(...r.scores) : 0;
      case 'average': return battingAverage(r.runs, r.outs);
      case 'strikeRate': return strikeRate(r.runs, r.balls);
      case 'fours': return r.fours;
      case 'sixes': return r.sixes;
      case 'fifties': return fifties(r.scores);
      case 'hundreds': return hundreds(r.scores);
    }
  };
  return order(rows, v, false, (r) => r.name);
}

export function sortBowling(rows: BowlRow[], by: BowlSort): BowlRow[] {
  const lower = by === 'economy' || by === 'average' || by === 'strikeRate';
  const v = (r: BowlRow): number | null => {
    const legal = legalBalls(r.overs, r.balls);
    switch (by) {
      case 'wickets': return r.wickets;
      case 'bestFigures': { const b = bestFigures(r.figures); return b ? b.w * 1000 - b.r : null; }
      case 'economy': return economy(r.runs, legal);
      case 'average': return bowlingAverage(r.runs, r.wickets);
      case 'strikeRate': return bowlingStrikeRate(legal, r.wickets);
      case 'dots': return r.dots;
      case 'maidens': return r.maidens;
    }
  };
  return order(rows, v, lower, (r) => r.name);
}
