// Player profile choices (bowling style list, Tamil Nadu districts, Location).
// These helpers never delete a saved value: an old free-text bowling style that does not
// match the list is kept exactly as typed, and the old `country` field is left untouched.

export const BOWLING_STYLES = [
  'Right Arm Fast', 'Left Arm Fast', 'Right Arm Fast Medium', 'Left Arm Fast Medium',
  'Right Arm Medium Fast', 'Left Arm Medium Fast', 'Right Arm Medium', 'Left Arm Medium',
  'Right Arm Medium Slow', 'Left Arm Medium Slow', 'Right Arm Off Break', 'Left Arm Orthodox',
  'Right Arm Leg Break', 'Left Arm Wrist Spin (Chinaman)',
] as const;
export const NONE_OPTION = 'None';

// The 38 districts of Tamil Nadu, alphabetical.
export const DISTRICTS = [
  'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul', 'Erode',
  'Kallakurichi', 'Kanchipuram', 'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
  'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet',
  'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli',
  'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar',
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim();

// Only clear, unambiguous old spellings are mapped. "Off spin" does not say which arm,
// so it is NOT guessed: it stays as the player typed it.
const ALIAS: Record<string, string> = {
  'left arm orthodox': 'Left Arm Orthodox',
  'chinaman': 'Left Arm Wrist Spin (Chinaman)',
  'left arm chinaman': 'Left Arm Wrist Spin (Chinaman)',
};

/** Maps a saved bowling style to a list option when it clearly matches; otherwise keeps it as typed. */
export function bowlingStyleOption(saved?: string | null): { value: string; isLegacy: boolean } {
  const raw = (saved ?? '').trim();
  if (!raw) return { value: '', isLegacy: false };
  if (raw === NONE_OPTION) return { value: NONE_OPTION, isLegacy: false };
  const hit = BOWLING_STYLES.find((b) => norm(b) === norm(raw));
  if (hit) return { value: hit, isLegacy: false };
  const a = ALIAS[norm(raw)];
  if (a) return { value: a, isLegacy: false };
  return { value: raw, isLegacy: true };
}

export type LocationRegion = 'TAMIL_NADU' | 'OTHER';

/** Location fields from a saved profile. No region is guessed from the old country. */
export function locationFromProfile(p: { locationRegion?: string; district?: string; locationText?: string }): {
  region: LocationRegion | null; district: string; otherText: string;
} {
  const region = p.locationRegion === 'TAMIL_NADU' || p.locationRegion === 'OTHER' ? p.locationRegion : null;
  return { region, district: p.district ?? '', otherText: p.locationText ?? '' };
}

/** "Others" text is a plain place name: no markup, one line, at most 80 characters. */
export function cleanLocationText(s: string): string {
  return s.replace(/[<>{}[\]\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** The fields to save. Only the chosen branch keeps a value, so switching Tamil Nadu <-> Others leaves no stale data. */
export function locationToSave(region: LocationRegion | null, district: string, otherText: string) {
  return {
    locationRegion: region,
    district: region === 'TAMIL_NADU' ? district : '',
    locationText: region === 'OTHER' ? cleanLocationText(otherText) : '',
  };
}
