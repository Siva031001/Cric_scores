// ─────────────────────────────────────────────────────────────
// RUN-OUT MIX-UPS — explicit end independent of "who's out"
// ─────────────────────────────────────────────────────────────
// The four scenarios below are the exact cases used to validate this fix:
// the dismissed batter's identity and the end the wicket fell at are
// independent facts (a mix-up can dismiss either batter at either end),
// so the engine must accept both directly rather than inferring the end
// from identity + runs-completed parity.
// ─────────────────────────────────────────────────────────────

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


// Owner acceptance cases SC-01 (legal run out, 4 and 5 completed runs),
// SC-02 (run out on a wide) and SC-03 (run out on a no-ball).
beforeEach(() => __resetDeriveCounter());

const runOut = (extra: any) => ({ type: 'WICKET', dismissal: 'RUN_OUT', fielderName: 'F', ...extra }) as ScoringAction;

describe('SC-01 legal run out with 4 or 5 completed runs', () => {
  it('four completed runs + out: runs count, one team wicket, no bowler wicket', () => {
    const { state } = play([runOut({ playerOutId: 0, endOut: 'striker', runsCompleted: 4 })]);
    expect(state.runs).toBe(4);
    expect(state.wickets).toBe(1);
    expect(state.bowlerStats.p20.wickets).toBe(0);
    expect(state.batsmanStats.p0.isOut).toBe(true);
    expect(state.batsmanStats.p0.runs).toBe(4);
    expect(state.legalBalls).toBe(1);
  });
  it('five completed runs + out: the survivor ends at the other end', () => {
    const { state } = play([runOut({ playerOutId: 1, endOut: 'nonStriker', runsCompleted: 5 }), { type: 'NEW_BATSMAN', playerId: 2 }]);
    expect(state.runs).toBe(5);
    expect(state.wickets).toBe(1);
    expect(state.bowlerStats.p20.wickets).toBe(0);
    expect(state.strikerId).toBe(0);
    expect(state.nonStrikerId).toBe(2);
  });
  it('bye and leg-bye runs are extras, not the batter\'s, and are not charged to the bowler', () => {
    const { state } = play([runOut({ playerOutId: 0, endOut: 'striker', runsCompleted: 4, runAttribution: 'BYE' })]);
    expect(state.extras.byes).toBe(4);
    expect(state.batsmanStats.p0.runs).toBe(0);
    expect(state.bowlerStats.p20.runs).toBe(0);
    expect(state.runs).toBe(4);
  });
  it('more than the per-delivery limit is refused', () => {
    expect(() => play([runOut({ playerOutId: 0, endOut: 'striker', runsCompleted: 21 })])).toThrow();
    expect(() => play([runOut({ playerOutId: 0, endOut: 'striker', runsCompleted: -1 })])).toThrow();
    expect(() => play([runOut({ playerOutId: 0, endOut: 'striker', runsCompleted: 1.5 })])).toThrow();
  });
});

describe('SC-02 run out on a wide', () => {
  it('zero completed runs: one wide, no legal delivery, the dismissed batter is the non-striker', () => {
    const { state } = play([runOut({ playerOutId: 1, endOut: 'nonStriker', illegalDelivery: { type: 'WIDE', totalRuns: 1 } })]);
    expect(state.extras.wides).toBe(1);
    expect(state.runs).toBe(1);
    expect(state.legalBalls).toBe(0);
    expect(state.wickets).toBe(1);
    expect(state.batsmanStats.p1.isOut).toBe(true);
    expect(state.bowlerStats.p20.wickets).toBe(0);
  });
  it('four completed runs on the wide: five wides in total, no batter runs, no ball faced', () => {
    const { state } = play([runOut({ playerOutId: 0, endOut: 'striker', illegalDelivery: { type: 'WIDE', totalRuns: 5 } })]);
    expect(state.extras.wides).toBe(5);
    expect(state.runs).toBe(5);
    expect(state.legalBalls).toBe(0);
    expect(state.batsmanStats.p0.runs).toBe(0);
    expect(state.batsmanStats.p0.balls).toBe(0);
  });
  it('runs on a wide cannot be called byes or leg byes', () => {
    expect(() => play([runOut({ playerOutId: 0, endOut: 'striker', illegalDelivery: { type: 'WIDE', totalRuns: 3 }, runAttribution: 'BYE' })])).toThrow();
  });
  it('a wide still lets a stumping through, and rejects a bowled', () => {
    expect(() => play([{ type: 'WICKET', dismissal: 'STUMPED', fielderName: 'K', illegalDelivery: { type: 'WIDE', totalRuns: 1 } } as any])).not.toThrow();
    expect(() => play([{ type: 'WICKET', dismissal: 'BOWLED', illegalDelivery: { type: 'WIDE', totalRuns: 1 } } as any])).toThrow();
  });
});

describe('SC-03 run out on a no-ball', () => {
  it('the penalty stays a no-ball extra; completed runs go to the batter by default', () => {
    const { state } = play([runOut({ playerOutId: 0, endOut: 'striker', illegalDelivery: { type: 'NO_BALL', totalRuns: 3 } })]);
    expect(state.extras.noBalls).toBe(1);
    expect(state.batsmanStats.p0.runs).toBe(2);
    expect(state.runs).toBe(3);
    expect(state.legalBalls).toBe(0);
    expect(state.bowlerStats.p20.runs).toBe(3);
  });
  it('completed runs can be byes (not charged to the bowler) or leg byes', () => {
    const bye = play([runOut({ playerOutId: 0, endOut: 'striker', illegalDelivery: { type: 'NO_BALL', totalRuns: 3 }, runAttribution: 'BYE' })]).state;
    expect(bye.extras.noBalls).toBe(1);
    expect(bye.extras.byes).toBe(2);
    expect(bye.batsmanStats.p0.runs).toBe(0);
    expect(bye.bowlerStats.p20.runs).toBe(1); // only the penalty
    const leg = play([runOut({ playerOutId: 0, endOut: 'striker', illegalDelivery: { type: 'NO_BALL', totalRuns: 4 }, runAttribution: 'LEG_BYE' })]).state;
    expect(leg.extras.legByes).toBe(3);
    expect(leg.runs).toBe(4);
  });
  it('the batter faced the no-ball, and the next ball is a free hit', () => {
    const { state } = play([runOut({ playerOutId: 0, endOut: 'striker', illegalDelivery: { type: 'NO_BALL', totalRuns: 1 } })]);
    expect(state.batsmanStats.p0.balls).toBe(1);
    expect(state.wickets).toBe(1);
    expect(state.freeHit).toBe(true);
  });
  it('a keeper-only dismissal on a no-ball is rejected', () => {
    expect(() => play([{ type: 'WICKET', dismissal: 'STUMPED', fielderName: 'K', illegalDelivery: { type: 'NO_BALL', totalRuns: 1 } } as any])).toThrow();
  });
  it('undo works: replaying the earlier events gives the earlier state', () => {
    const { events } = play([{ type: 'RUNS', runs: 1 }, runOut({ playerOutId: 0, endOut: 'striker', illegalDelivery: { type: 'NO_BALL', totalRuns: 2 } })]);
    const after = reduceInnings(events, setup, rules);
    const undone = reduceInnings(events.slice(0, -1), setup, rules);
    expect(after.wickets).toBe(1);
    expect(undone.wickets).toBe(0);
    expect(undone.runs).toBe(1);
  });
});
