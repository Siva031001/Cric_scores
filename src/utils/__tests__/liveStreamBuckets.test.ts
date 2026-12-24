import { bucketFor } from '../liveStreamBuckets';

describe('bucketFor', () => {
  it('maps match status to tabs', () => {
    expect(bucketFor({ status: 'live' }, null)).toBe('active');
    expect(bucketFor({ status: 'paused' }, { active: true })).toBe('active');
    expect(bucketFor({ status: 'completed' }, { active: false })).toBe('completed');
    expect(bucketFor({ matchStatus: 'SCHEDULED', status: 'live' }, null)).toBe('scheduled');
    expect(bucketFor({ status: 'live' }, { active: false })).toBe('draft');
    expect(bucketFor({}, null)).toBeNull();
  });
  it('does not need the old isStreaming flag', () => {
    expect(bucketFor({ status: 'live', isStreaming: undefined }, null)).toBe('active');
  });
});
