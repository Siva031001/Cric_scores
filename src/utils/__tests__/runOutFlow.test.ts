import { runOutDeliveryFields, needsAttribution, runOutRunOptions, RUN_OUT_DELIVERIES } from '../runOutFlow';

describe('runOutFlow', () => {
  it('offers the five delivery types and runs 0 to 5', () => {
    expect(RUN_OUT_DELIVERIES.map((d) => d.key)).toEqual(['NORMAL', 'BYE', 'LEG_BYE', 'WIDE', 'NO_BALL']);
    expect(runOutRunOptions()).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('normal delivery: runs off the bat', () => {
    expect(runOutDeliveryFields('NORMAL', 2, 'BATTER')).toEqual({ runsCompleted: 2, runAttribution: 'BATTER' });
  });
  it('byes and leg byes are extras', () => {
    expect(runOutDeliveryFields('BYE', 1, 'BATTER')).toEqual({ runsCompleted: 1, runAttribution: 'BYE' });
    expect(runOutDeliveryFields('LEG_BYE', 3, 'BATTER')).toEqual({ runsCompleted: 3, runAttribution: 'LEG_BYE' });
  });
  it('wide: one wide run plus completed runs, all wides', () => {
    expect(runOutDeliveryFields('WIDE', 2, 'BYE')).toEqual({ illegalDelivery: { type: 'WIDE', totalRuns: 3 } });
  });
  it('no ball: penalty run plus completed runs, with who scored them', () => {
    expect(runOutDeliveryFields('NO_BALL', 2, 'BYE')).toEqual({ illegalDelivery: { type: 'NO_BALL', totalRuns: 3, attribution: 'BYE' } });
    expect(runOutDeliveryFields('NO_BALL', 0, 'BYE')).toEqual({ illegalDelivery: { type: 'NO_BALL', totalRuns: 1, attribution: 'BATTER' } });
  });
  it('asks who scored the runs only for a no ball with runs', () => {
    expect(needsAttribution('NO_BALL', 1)).toBe(true);
    expect(needsAttribution('NO_BALL', 0)).toBe(false);
    expect(needsAttribution('WIDE', 2)).toBe(false);
    expect(needsAttribution('NORMAL', 2)).toBe(false);
  });
});
