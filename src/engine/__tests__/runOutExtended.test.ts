// 4 / 5 completed runs + run out, and wide / no-ball + run out combinations.
import { deriveEvent, ScoringAction, __resetDeriveCounter } from '../derive';
import { reduceInnings } from '../reduce';
import { resolveRules } from '../profiles';
import { CompetitionRules, InningsSetup, MatchEvent } from '../types';

const rules: CompetitionRules = resolveRules({ totalOvers: 20, playersPerSide: 11 });
const setup: InningsSetup = {
  strikerId: 0, nonStrikerId: 1, bowlerId: 20,
  battingPlayers: [
    { id: 0, name: 'A', globalPlayerId: 'G0' },
    { id: 1, name: 'B', globalPlayerId: 'G1' },
    { id: 2, name: 'C', globalPlayerId: 'G2' },
  ],
  bowlingPlayers: [{ id: 20, name: 'Bowler', globalPlayerId: 'G20' }],
};
const play = (actions: ScoringAction[]) => {
  const events: MatchEvent[] = [];
  let state = reduceInnings(events, setup, rules);
  actions.forEach((a, i) => {
    events.push(deriveEvent(a, state, rules, { inningsKey: 'innings1', seq: i, timestamp: 1000 + i, makeId: p => `${p}_${i}` }));
    state = reduceInnings(events, setup, rules);
  });
  return state;
};
beforeEach(() => __resetDeriveCounter());

describe.each([4, 5])('%i completed runs + run out', n => {
  it('credits the runs, a wicket, no bowler wicket, one legal ball', () => {
    const s = play([{ type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 0, endOut: 'striker', fielderName: 'F', runsCompleted: n }]);
    expect(s.runs).toBe(n);
    expect(s.wickets).toBe(1);
    expect(s.batsmanStats.p0.runs).toBe(n);
    expect(s.bowlerStats.p20.wickets).toBe(0);
    expect(s.balls).toBe(1);
  });
});

describe('wide + run out', () => {
  it('books penalty + completed runs as wides and is not a legal ball', () => {
    const s = play([{ type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 1, fielderName: 'F', illegalDelivery: { type: 'WIDE', totalRuns: 3 } }]);
    expect(s.runs).toBe(3);
    expect(s.extras.wides).toBe(3);
    expect(s.wickets).toBe(1);
    expect(s.balls).toBe(0);
    expect(s.bowlerStats.p20.wickets).toBe(0);
  });
});

describe('no ball + run out', () => {
  it('attributes completed runs to the batter, penalty to no-ball extras', () => {
    const s = play([{ type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 1, endOut: 'nonStriker', fielderName: 'F', illegalDelivery: { type: 'NO_BALL', totalRuns: 3, attribution: 'BATTER' } }]);
    expect(s.runs).toBe(3);
    expect(s.extras.noBalls).toBe(1);
    expect(s.batsmanStats.p0.runs).toBe(2);
    expect(s.wickets).toBe(1);
    expect(s.balls).toBe(0);
  });
  it('attributes completed runs to byes', () => {
    const s = play([{ type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 1, endOut: 'nonStriker', fielderName: 'F', illegalDelivery: { type: 'NO_BALL', totalRuns: 3, attribution: 'BYE' } }]);
    expect(s.extras.byes).toBe(2);
    expect(s.batsmanStats.p0.runs).toBe(0);
    expect(s.bowlerStats.p20.runs).toBe(1);
  });
});

// Unified Run Out (Out > Run Out): every delivery type goes through the same action shape.
describe('byes / leg byes + run out', () => {
  it.each([['BYE', 'byes'], ['LEG_BYE', 'legByes']] as const)('%s: runs are extras, one legal ball, wicket not credited to the bowler', (attr, key) => {
    const s = play([{ type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 1, endOut: 'nonStriker', fielderName: 'F', runsCompleted: 2, runAttribution: attr }]);
    expect(s.runs).toBe(2);
    expect((s.extras as any)[key]).toBe(2);
    expect(s.batsmanStats.p0.runs).toBe(0);
    expect(s.bowlerStats.p20.runs).toBe(0);
    expect(s.bowlerStats.p20.wickets).toBe(0);
    expect(s.wickets).toBe(1);
    expect(s.balls).toBe(1);
  });
  it('0 completed byes: wicket and a legal ball, no runs', () => {
    const s = play([{ type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 0, endOut: 'striker', fielderName: 'F', runsCompleted: 0, runAttribution: 'BYE' }]);
    expect(s.runs).toBe(0);
    expect(s.wickets).toBe(1);
    expect(s.balls).toBe(1);
  });
});

describe('no ball + leg byes + run out', () => {
  it('penalty is a no-ball extra, the rest are leg byes, the batter faces the ball', () => {
    const s = play([{ type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 1, endOut: 'nonStriker', fielderName: 'F', illegalDelivery: { type: 'NO_BALL', totalRuns: 3, attribution: 'LEG_BYE' } }]);
    expect(s.runs).toBe(3);
    expect(s.extras.noBalls).toBe(1);
    expect((s.extras as any).legByes).toBe(2);
    expect(s.batsmanStats.p0.runs).toBe(0);
    expect(s.balls).toBe(0);
    expect(s.wickets).toBe(1);
  });
});

describe('wide + run out with no extra runs', () => {
  it('only the wide run, wicket, no legal ball', () => {
    const s = play([{ type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 1, fielderName: 'F', illegalDelivery: { type: 'WIDE', totalRuns: 1 } }]);
    expect(s.runs).toBe(1);
    expect(s.extras.wides).toBe(1);
    expect(s.balls).toBe(0);
    expect(s.wickets).toBe(1);
  });
});
