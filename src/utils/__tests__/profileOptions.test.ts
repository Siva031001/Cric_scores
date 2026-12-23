import { BOWLING_STYLES, DISTRICTS, NONE_OPTION, bowlingStyleOption, locationFromProfile, cleanLocationText, locationToSave } from '../profileOptions';

describe('bowling style list', () => {
  it('has the 14 styles from the owner document, in the right pairs', () => {
    expect(BOWLING_STYLES).toHaveLength(14);
    expect(BOWLING_STYLES.filter((b) => b.startsWith('Right Arm'))).toHaveLength(7);
    expect(BOWLING_STYLES.filter((b) => b.startsWith('Left Arm'))).toHaveLength(7);
    expect(BOWLING_STYLES).toContain('Left Arm Wrist Spin (Chinaman)');
    expect(NONE_OPTION).toBe('None');
  });
  it('maps a differently cased or spaced saved value to the list', () => {
    expect(bowlingStyleOption('right arm fast')).toEqual({ value: 'Right Arm Fast', isLegacy: false });
    expect(bowlingStyleOption('  Left   arm ORTHODOX ')).toEqual({ value: 'Left Arm Orthodox', isLegacy: false });
    expect(bowlingStyleOption('Left Arm Wrist Spin (Chinaman)').isLegacy).toBe(false);
  });
  it('does not guess when the old text is ambiguous (which arm?)', () => {
    expect(bowlingStyleOption('Off spin')).toEqual({ value: 'Off spin', isLegacy: true });
    expect(bowlingStyleOption('leg spin')).toEqual({ value: 'leg spin', isLegacy: true });
    expect(bowlingStyleOption('Right Arm Fast, Left Arm Spin...')).toEqual({ value: 'Right Arm Fast, Left Arm Spin...', isLegacy: true });
  });
  it('maps clear old spellings only', () => {
    expect(bowlingStyleOption('chinaman').value).toBe('Left Arm Wrist Spin (Chinaman)');
    expect(bowlingStyleOption('left arm orthodox').value).toBe('Left Arm Orthodox');
  });
  it('empty, null and None are handled', () => {
    expect(bowlingStyleOption('')).toEqual({ value: '', isLegacy: false });
    expect(bowlingStyleOption(null)).toEqual({ value: '', isLegacy: false });
    expect(bowlingStyleOption(undefined)).toEqual({ value: '', isLegacy: false });
    expect(bowlingStyleOption('None')).toEqual({ value: 'None', isLegacy: false });
  });
});

describe('districts', () => {
  it('has all 38, alphabetical, no duplicates', () => {
    expect(DISTRICTS).toHaveLength(38);
    expect(new Set(DISTRICTS).size).toBe(38);
    expect(DISTRICTS).toEqual([...DISTRICTS].sort((a, b) => a.localeCompare(b)));
  });
  it('contains the districts added in recent years', () => {
    for (const d of ['Chengalpattu', 'Kallakurichi', 'Mayiladuthurai', 'Ranipet', 'Tenkasi', 'Tirupathur']) expect(DISTRICTS).toContain(d);
  });
});

describe('location', () => {
  it('reads saved fields and never guesses a region from the old country', () => {
    expect(locationFromProfile({ locationRegion: 'TAMIL_NADU', district: 'Erode' })).toEqual({ region: 'TAMIL_NADU', district: 'Erode', otherText: '' });
    expect(locationFromProfile({ locationRegion: 'OTHER', locationText: 'Bengaluru' })).toEqual({ region: 'OTHER', district: '', otherText: 'Bengaluru' });
    expect(locationFromProfile({ country: 'India' } as any).region).toBeNull();
    expect(locationFromProfile({ locationRegion: 'MARS' } as any).region).toBeNull();
  });
  it('cleans the manual text', () => {
    expect(cleanLocationText('Pune, Maharashtra')).toBe('Pune, Maharashtra');
    expect(cleanLocationText('  <b>Pune</b>   ')).toBe('bPune/b');
    expect(cleanLocationText('a\n\n b')).toBe('a b');
    expect(cleanLocationText('x'.repeat(200))).toHaveLength(80);
  });
  it('saves only the chosen branch, so switching leaves no stale value', () => {
    expect(locationToSave('TAMIL_NADU', 'Salem', 'old text')).toEqual({ locationRegion: 'TAMIL_NADU', district: 'Salem', locationText: '' });
    expect(locationToSave('OTHER', 'Salem', ' Kochi ')).toEqual({ locationRegion: 'OTHER', district: '', locationText: 'Kochi' });
    expect(locationToSave(null, 'Salem', 'x')).toEqual({ locationRegion: null, district: '', locationText: '' });
  });
});
