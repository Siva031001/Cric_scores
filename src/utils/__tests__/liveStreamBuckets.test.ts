import { bucketFor } from '../liveStreamBuckets';

const on = { hasBroadcast: true, active: true };
describe('bucketFor', () => {
  it('lists only matches that have a saved broadcast setup', () => {
    expect(bucketFor({ status: 'live' }, null)).toBeNull();
    expect(bucketFor({ status: 'live' }, { hasBroadcast: false })).toBeNull();
    expect(bucketFor({ status: 'completed' }, { hasBroadcast: false })).toBeNull();
  });
  it('maps match status to tabs', () => {
    expect(bucketFor({ status: 'live' }, on)).toBe('active');
    expect(bucketFor({ status: 'paused' }, on)).toBe('active');
    expect(bucketFor({ status: 'completed' }, { hasBroadcast: true, active: false })).toBe('completed');
    expect(bucketFor({ matchStatus: 'SCHEDULED', status: 'live' }, on)).toBe('scheduled');
    expect(bucketFor({ status: 'upcoming' }, on)).toBe('scheduled');
  });
  it('a setup that is switched off, or on a match that has not started, is a draft', () => {
    expect(bucketFor({ status: 'live' }, { hasBroadcast: true, active: false })).toBe('draft');
    expect(bucketFor({ status: 'setup' }, on)).toBe('draft');
    expect(bucketFor({}, on)).toBe('draft');
  });
  it('treats an unknown on/off state (plan expired, setup not readable) as on', () => {
    expect(bucketFor({ status: 'live' }, { hasBroadcast: true })).toBe('active');
  });
});
