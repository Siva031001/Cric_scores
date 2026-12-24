import { buildTournamentStats, oversText, sortBowling, fmt } from '../tournamentStats';

const match = (id: string, runsA: number, outA: boolean) => ({
  matchId: id, team1: 'Lions', team2: 'Tigers',
  team1Players: [{ id: 0, name: 'Ravi', globalPlayerId: 'G1' }],
  team2Players: [{ id: 0, name: 'Kumar', globalPlayerId: 'G2' }],
  innings1: {
    batsmanStats: { p0: { playerId: 0, globalPlayerId: 'G1', runs: runsA, balls: 20, fours: 2, sixes: 1, isOut: outA } },
    bowlerStats: {},
  },
  innings2: {
    batsmanStats: {},
    bowlerStats: { p0: { playerId: 0, globalPlayerId: 'G2', overs: 2, balls: 4, runs: 20, wickets: 3, wides: 1, noBalls: 0, maidens: 0, dots: 5 } },
  },
});

describe('tournamentStats', () => {
  it('aggregates batting across matches with not-outs, 50s and ducks', () => {
    const { batting } = buildTournamentStats([match('a', 55, true), match('b', 0, true), match('c', 30, false)]);
    const r = batting[0];
    expect(r.matches).toBe(3); expect(r.innings).toBe(3); expect(r.notOuts).toBe(1);
    expect(r.runs).toBe(85); expect(r.fifties).toBe(1); expect(r.ducks).toBe(1);
    expect(r.highest).toBe(55);
    expect(r.average).toBeCloseTo(42.5);
  });
  it('average is undefined when never dismissed; strike rate undefined with no balls', () => {
    const { batting } = buildTournamentStats([match('a', 10, false)]);
    expect(batting[0].average).toBeNull();
    expect(fmt(batting[0].average)).toBe('-');
  });
  it('bowling uses legal balls, not decimal overs', () => {
    const { bowling } = buildTournamentStats([match('a', 1, true), match('b', 1, true)]);
    const r = bowling[0];
    expect(r.legalBalls).toBe(32);
    expect(oversText(r.legalBalls)).toBe('5.2');
    expect(r.wickets).toBe(6); expect(r.threeW).toBe(2);
    expect(r.economy).toBeCloseTo(40 * 6 / 32);
    expect(r.strikeRate).toBeCloseTo(32 / 6);
    expect(r.bestW).toBe(3);
  });
  it('sorts economy ascending with unknown values last', () => {
    const rows: any[] = [{ name: 'a', economy: null, wickets: 0 }, { name: 'b', economy: 7, wickets: 1 }, { name: 'c', economy: 5, wickets: 0 }];
    expect(sortBowling(rows, 'economy').map(r => r.name)).toEqual(['c', 'b', 'a']);
  });
});
