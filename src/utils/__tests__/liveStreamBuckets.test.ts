import { bucketOf, bucketMatches } from '../liveStreamBuckets';

const started = { currentInnings: 1, innings1: { strikerId: 0 } };
describe('which tab a match belongs to', () => {
  it('in-progress matches with opening players are Active, paused ones too', () => {
    expect(bucketOf({ status: 'live', ...started })).toBe('active');
    expect(bucketOf({ status: 'paused', ...started })).toBe('active');
  });
  it('a started match with no opening batters yet is a Draft, not Active', () => {
    expect(bucketOf({ status: 'live', currentInnings: 1, innings1: { strikerId: -1 } })).toBe('draft');
    expect(bucketOf({ status: 'live' })).toBe('draft');
  });
  it('second innings is judged on the second innings', () => {
    expect(bucketOf({ status: 'live', currentInnings: 2, innings1: { strikerId: 0 }, innings2: { strikerId: -1 } })).toBe('draft');
    expect(bucketOf({ status: 'live', currentInnings: 2, innings1: { strikerId: 0 }, innings2: { strikerId: 3 } })).toBe('active');
  });
  it('scheduled and upcoming are Scheduled; completed is Completed', () => {
    expect(bucketOf({ status: 'scheduled' })).toBe('scheduled');
    expect(bucketOf({ status: 'Upcoming' })).toBe('scheduled');
    expect(bucketOf({ status: 'completed' })).toBe('completed');
  });
  it('unknown or missing status falls into Draft instead of vanishing', () => {
    expect(bucketOf({ status: 'weird' })).toBe('draft');
    expect(bucketOf({})).toBe('draft');
    expect(bucketOf(null)).toBe('draft');
  });
  it('a match moves tabs when its status changes (the tab follows the match)', () => {
    const m: any = { id: 'M1', status: 'scheduled' };
    expect(bucketOf(m)).toBe('scheduled');
    m.status = 'live'; Object.assign(m, started);
    expect(bucketOf(m)).toBe('active');
    m.status = 'completed';
    expect(bucketOf(m)).toBe('completed');
  });
});

describe('putting a list into tabs', () => {
  it('never lists the same match twice and ignores empty entries', () => {
    const b = bucketMatches([{ id: 'A', status: 'completed' }, { id: 'A', status: 'completed' }, null as any, { id: 'B', status: 'completed' }]);
    expect(b.completed.map((m) => m.id)).toEqual(['A', 'B']);
  });
  it('counts add up to the number of distinct matches', () => {
    const list = [{ id: '1', status: 'live', ...started }, { id: '2', status: 'scheduled' }, { id: '3', status: 'completed' }, { id: '4', status: 'live' }];
    const b = bucketMatches(list);
    expect([b.active.length, b.scheduled.length, b.completed.length, b.draft.length]).toEqual([1, 1, 1, 1]);
  });
  it('newest first for finished matches, soonest first for scheduled ones', () => {
    const b = bucketMatches([
      { id: 'o', status: 'completed', startedAt: 1 }, { id: 'n', status: 'completed', startedAt: 9 },
      { id: 's2', status: 'scheduled', dateMs: 20 }, { id: 's1', status: 'scheduled', dateMs: 10 },
    ]);
    expect(b.completed.map((m) => m.id)).toEqual(['n', 'o']);
    expect(b.scheduled.map((m) => m.id)).toEqual(['s1', 's2']);
  });
  it('empty input is safe', () => {
    expect(bucketMatches(undefined as any)).toEqual({ active: [], scheduled: [], completed: [], draft: [] });
  });
});
