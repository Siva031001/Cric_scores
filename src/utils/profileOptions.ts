// Dropdown options for the player profile (bowling style + location).
// Pure functions, no Firebase — safe to unit test.

export const BOWLING_STYLES = [
  'Right Arm', 'Left Arm',
  'Right Arm Fast', 'Left Arm Fast',
  'Right Arm Fast Medium', 'Left Arm Fast Medium',
  'Right Arm Medium Fast', 'Left Arm Medium Fast',
  'Right Arm Medium', 'Left Arm Medium',
  'Right Arm Medium Slow', 'Left Arm Medium Slow',
  'Right Arm Off Break', 'Left Arm Orthodox',
  'Right Arm Leg Break', 'Left Arm Wrist Spin (Chinaman)',
  'None',
] as const;

export const TN_DISTRICTS = [
  'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri',
  'Dindigul', 'Erode', 'Kallakurichi', 'Kanchipuram', 'Kanniyakumari', 'Karur',
  'Krishnagiri', 'Madurai', 'Mayiladuthurai', 'Nagapattinam', 'Namakkal', 'Nilgiris',
  'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga',
  'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli',
  'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore',
  'Viluppuram', 'Virudhunagar',
] as const;

export const LOCATION_TYPES = ['Tamil Nadu', 'Others'] as const;
export type LocationType = typeof LOCATION_TYPES[number];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim();

// Old profiles hold free text ("right arm fast", "RAF", "Off spin").
// Map what we can to an option. Unknown text returns '' so the user is asked
// to choose; the old text is never overwritten until the user saves.
export function mapLegacyBowlingStyle(raw?: string | null): string {
  if (!raw) return '';
  const exact = BOWLING_STYLES.find(o => norm(o) === norm(raw));
  if (exact) return exact;
  const n = norm(raw);
  const left = /\bleft\b|\blh\b|\blhb\b|\bla\b/.test(n);
  const side = left ? 'Left Arm' : 'Right Arm';
  if (/^(none|na|n a|nil|no)$/.test(n)) return 'None';
  if (/fast medium/.test(n)) return `${side} Fast Medium`;
  if (/medium fast/.test(n)) return `${side} Medium Fast`;
  if (/medium slow/.test(n)) return `${side} Medium Slow`;
  if (/\bfast\b|pace|seam/.test(n)) return `${side} Fast`;
  if (/medium/.test(n)) return `${side} Medium`;
  if (/chinaman|wrist/.test(n)) return left ? 'Left Arm Wrist Spin (Chinaman)' : 'Right Arm Leg Break';
  if (/orthodox|slow left/.test(n)) return 'Left Arm Orthodox';
  if (/off ?(break|spin)/.test(n)) return left ? 'Left Arm Orthodox' : 'Right Arm Off Break';
  if (/leg ?(break|spin)/.test(n)) return left ? 'Left Arm Wrist Spin (Chinaman)' : 'Right Arm Leg Break';
  if (/^(right|left) arm$/.test(n)) return side;
  return '';
}

export interface ProfileLocation { location: LocationType; district: string }

// Existing users have `country` only. Map: India -> Tamil Nadu is NOT assumed,
// so everyone starts as "Others" with their old text kept for display.
export function readLocation(p: any): ProfileLocation {
  if (p?.location === 'Tamil Nadu') return { location: 'Tamil Nadu', district: p.district ?? '' };
  if (p?.location === 'Others') return { location: 'Others', district: p.district ?? '' };
  return { location: 'Others', district: '' };
}

export function validateLocation(l: ProfileLocation): string | null {
  if (l.location === 'Tamil Nadu') {
    return (TN_DISTRICTS as readonly string[]).includes(l.district) ? null : 'Please select your district';
  }
  return l.district.trim().length >= 2 ? null : 'Please enter your location';
}
