// What a new account must give before it is created. Pure.
import { parseYMD, todayYMD, ymdKey } from './dateFormat';

/** Youngest age that may hold its own account, as the privacy policy states. */
export const MIN_AGE = 12;

/** Returns an error message, or null when the date of birth is acceptable. dob is YYYY-MM-DD. */
export const checkDob = (dob: string, now: Date = new Date()): string | null => {
  const born = parseYMD(dob, 'ISO');
  if (!born) return 'Please select your date of birth.';
  const today = ymdKey(todayYMD(now));
  if (ymdKey(born) >= today) return 'Date of birth must be in the past.';
  if (ymdKey({ ...born, y: born.y + MIN_AGE }) > today) return `You must be at least ${MIN_AGE} years old to have an account.`;
  return null;
};

/** Returns an error message, or null when both are acceptable. dob is YYYY-MM-DD. */
export const checkRegistration = (name: string, dob: string, now: Date = new Date()): string | null => {
  if (name.trim().length < 2) return 'Please enter your name.';
  return checkDob(dob, now);
};
