import { BOWLING_STYLES, TN_DISTRICTS, mapLegacyBowlingStyle, readLocation, validateLocation } from '../profileOptions';

describe('profileOptions', () => {
  it('has 38 sorted TN districts and 17 bowling styles', () => {
    expect(TN_DISTRICTS.length).toBe(38);
    expect([...TN_DISTRICTS]).toEqual([...TN_DISTRICTS].sort());
    expect(BOWLING_STYLES.length).toBe(17);
  });
  it('maps legacy bowling text', () => {
    expect(mapLegacyBowlingStyle('right arm fast')).toBe('Right Arm Fast');
    expect(mapLegacyBowlingStyle('Left arm spin')).toBe('');
    expect(mapLegacyBowlingStyle('Left Arm Off Spin')).toBe('Left Arm Orthodox');
    expect(mapLegacyBowlingStyle('Right Arm Medium Fast')).toBe('Right Arm Medium Fast');
    expect(mapLegacyBowlingStyle('Off Break')).toBe('Right Arm Off Break');
    expect(mapLegacyBowlingStyle('')).toBe('');
    expect(mapLegacyBowlingStyle('none')).toBe('None');
  });
  it('reads and validates location', () => {
    expect(readLocation({ country: 'India' })).toEqual({ location: 'Others', district: '' });
    expect(validateLocation({ location: 'Tamil Nadu', district: 'Madurai' })).toBeNull();
    expect(validateLocation({ location: 'Tamil Nadu', district: '' })).not.toBeNull();
  });
});
