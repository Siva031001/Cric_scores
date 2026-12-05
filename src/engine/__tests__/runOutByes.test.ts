// Byes / leg byes combined with a run out: runs are extras, not the batter's.
import { deriveEvent, ScoringAction, __resetDeriveCounter } from '../derive';
import { reduceInnings } from '../reduce';
import { resolveRules } from '../profiles';
import { CompetitionRules, InningsSetup, MatchEvent } from '../types';

const rules: CompetitionRules = resolveRules({ totalOvers: 20, playersPerSide: 11 });

// Siva = 0 (striker), Raja = 1 (non-striker), matching the scenarios as given.
const setup: InningsSetup = {
  strikerId: 0,
  nonStrikerId: 1,
  bowlerId: 20,
  battingPlayers: [
    { id: 0, name: 'Siva', globalPlayerId: 'G0' },
    { id: 1, name: 'Raja', globalPlayerId: 'G1' },
    { id: 2, name: 'Third', globalPlayerId: 'G2' },
  ],
  bowlingPlayers: [{ id: 20, name: 'Bowler', globalPlayerId: 'G20' }],
};

const play = (actions: ScoringAction[]) => {
  const events: MatchEvent[] = [];
  let state = reduceInnings(events, setup, rules);
  actions.forEach((a, i) => {
    const ev = deriveEvent(a, state, rules, {
      inningsKey: 'innings1',
      seq: i,
      timestamp: 1000 + i,
      makeId: p => `${p}_${i}`,
    });
    events.push(ev);
    state = reduceInnings(events, setup, rules);
  });
  return { state, events };
};

beforeEach(() => __resetDeriveCounter());

describe.each([['BYE', 'byes'], ['LEG_BYE', 'legByes']] as const)('%s + run out', (attr, key) => {
  it('books completed runs as extras, not to the batter or bowler', () => {
    const { state } = play([
      { type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 0, endOut: 'striker', fielderName: 'F', runsCompleted: 1, runAttribution: attr },
    ]);
    expect(state.extras[key]).toBe(1);
    expect(state.runs).toBe(1);
    expect(state.batsmanStats.p0.runs).toBe(0);
    expect(state.batsmanStats.p0.isOut).toBe(true);
    expect(state.bowlerStats.p20.runs).toBe(0);
    expect(state.wickets).toBe(1);
  });

  it('non-striker out after 2 runs: striker keeps strike end, vacancy at non-striker end', () => {
    const { state } = play([
      { type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 1, endOut: 'nonStriker', fielderName: 'F', runsCompleted: 2, runAttribution: attr },
      { type: 'NEW_BATSMAN', playerId: 2 },
    ]);
    expect(state.extras[key]).toBe(2);
    expect(state.strikerId).toBe(0);
    expect(state.nonStrikerId).toBe(2);
  });

  it('default attribution still credits the batter', () => {
    const { state } = play([
      { type: 'WICKET', dismissal: 'RUN_OUT', playerOutId: 0, endOut: 'striker', fielderName: 'F', runsCompleted: 1 },
    ]);
    expect(state.batsmanStats.p0.runs).toBe(1);
    expect(state.extras.byes + state.extras.legByes).toBe(0);
  });

  it('rejects byes with a non run-out dismissal', () => {
    expect(() => play([{ type: 'WICKET', dismissal: 'BOWLED', runAttribution: attr } as any])).toThrow();
  });
});
