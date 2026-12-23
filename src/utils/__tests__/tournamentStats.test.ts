import { legalBalls, oversDisplay, battingAverage, strikeRate, economy, bowlingAverage, bowlingStrikeRate, bestFigures, fifties, hundreds, ducks, filterRows, sortBatting, sortBowling, bowlingHauls, BatRow, BowlRow } from '../tournamentStats';

const bat = (p: Partial<BatRow> & { name: string }): BatRow => ({ key: p.name, teamName: 'A', runs: 0, balls: 0, fours: 0, sixes: 0, outs: 0, innings: 1, scores: [], ...p });
const bowl = (p: Partial<BowlRow> & { name: string }): BowlRow => ({ key: p.name, teamName: 'B', overs: 0, balls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0, maidens: 0, dots: 0, innings: 1, figures: [], ...p });

describe('overs are counted in legal balls', () => {
  it('3.5 + 4.4 is 8.3, never 7.9', () => {
    expect(oversDisplay(legalBalls(3, 5) + legalBalls(4, 4))).toBe('8.3');
  });
  it('whole overs and zero', () => {
    expect(oversDisplay(legalBalls(4, 0))).toBe('4.0');
    expect(oversDisplay(0)).toBe('0.0');
  });
  it('many innings add up exactly', () => {
    const legal = [[3, 5], [4, 4], [2, 3], [1, 2]].reduce((n, [o, b]) => n + legalBalls(o, b), 0);
    expect(legal).toBe(23 + 28 + 15 + 8);
    expect(oversDisplay(legal)).toBe('12.2');
  });
});

describe('undefined values never divide by zero', () => {
  it('average, strike rate, economy and bowling figures return null with nothing to divide by', () => {
    expect(battingAverage(45, 0)).toBeNull();
    expect(strikeRate(10, 0)).toBeNull();
    expect(economy(10, 0)).toBeNull();
    expect(bowlingAverage(30, 0)).toBeNull();
    expect(bowlingStrikeRate(24, 0)).toBeNull();
  });
  it('and the right number otherwise', () => {
    expect(battingAverage(45, 3)).toBe(15);
    expect(strikeRate(50, 40)).toBe(125);
    expect(economy(12, 12)).toBe(6);
    expect(bowlingAverage(30, 3)).toBe(10);
    expect(bowlingStrikeRate(24, 4)).toBe(6);
  });
});

describe('batting and bowling figures', () => {
  it('best figures: most wickets, then fewest runs', () => {
    expect(bestFigures([{ w: 2, r: 10 }, { w: 3, r: 30 }, { w: 3, r: 25 }])).toEqual({ w: 3, r: 25 });
    expect(bestFigures([])).toBeNull();
  });
  it('fifties, hundreds and ducks', () => {
    expect(fifties([50, 99, 100, 12])).toBe(2);
    expect(hundreds([50, 99, 100, 120])).toBe(2);
    expect(ducks([0, 0, 5], 2)).toBe(2);
    expect(ducks([0, 0], 1)).toBe(1); // a 0 that was not out is not a duck
  });
  it('three- and five-wicket hauls', () => {
    expect(bowlingHauls([{ w: 3, r: 1 }, { w: 5, r: 9 }, { w: 2, r: 0 }, { w: 6, r: 2 }])).toEqual({ threeW: 1, fiveW: 2 });
  });
});

describe('filter and sort', () => {
  const rows = [bat({ name: 'Raja', teamName: 'CK', runs: 120, outs: 2, balls: 80 }), bat({ name: 'Arun', teamName: 'MX', runs: 120, outs: 4, balls: 100 }), bat({ name: 'Bala', teamName: 'CK', runs: 90, outs: 0, balls: 60 })];
  it('filters by team, by name, and by minimum innings', () => {
    expect(filterRows(rows, { team: 'CK' }).map((r) => r.name)).toEqual(['Raja', 'Bala']);
    expect(filterRows(rows, { query: ' AR ' }).map((r) => r.name)).toEqual(['Arun']);
    expect(filterRows(rows, { minInnings: 2 })).toEqual([]);
    expect(filterRows(rows, {})).toHaveLength(3);
  });
  it('sorts by runs, breaking ties by name', () => {
    expect(sortBatting(rows, 'runs').map((r) => r.name)).toEqual(['Arun', 'Raja', 'Bala']);
  });
  it('an undefined average sorts last, not first', () => {
    expect(sortBatting(rows, 'average').map((r) => r.name)).toEqual(['Raja', 'Arun', 'Bala']);
  });
  it('sorts by highest score, strike rate and sixes', () => {
    const r = [bat({ name: 'A', scores: [10, 80], balls: 100, runs: 90, sixes: 1 }), bat({ name: 'B', scores: [50], balls: 25, runs: 50, sixes: 4 })];
    expect(sortBatting(r, 'highest')[0].name).toBe('A');
    expect(sortBatting(r, 'strikeRate')[0].name).toBe('B');
    expect(sortBatting(r, 'sixes')[0].name).toBe('B');
  });
  it('bowling: economy and average are lower-is-better, undefined last', () => {
    const b = [bowl({ name: 'X', overs: 4, runs: 40, wickets: 1 }), bowl({ name: 'Y', overs: 4, runs: 20, wickets: 2 }), bowl({ name: 'Z' })];
    expect(sortBowling(b, 'economy').map((r) => r.name)).toEqual(['Y', 'X', 'Z']);
    expect(sortBowling(b, 'average').map((r) => r.name)).toEqual(['Y', 'X', 'Z']);
    expect(sortBowling(b, 'wickets')[0].name).toBe('Y');
  });
  it('bowling: best figures ranks wickets first, then fewer runs', () => {
    const b = [bowl({ name: 'P', figures: [{ w: 3, r: 30 }] }), bowl({ name: 'Q', figures: [{ w: 3, r: 20 }] }), bowl({ name: 'R', figures: [{ w: 2, r: 5 }] })];
    expect(sortBowling(b, 'bestFigures').map((r) => r.name)).toEqual(['Q', 'P', 'R']);
  });
});
