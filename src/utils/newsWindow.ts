// Start / End date window for News Feed posters. Pure functions.
// Posts without startAt / endAt (all old posts) are always inside the window.

export interface NewsWindow { startAt?: number | null; endAt?: number | null }

export const isInWindow = (p: NewsWindow, now: number): boolean => {
  if (typeof p.startAt === 'number' && now < p.startAt) return false;
  if (typeof p.endAt === 'number' && now > p.endAt) return false;
  return true;
};

/** 'YYYY-MM-DD' -> epoch ms in local time. End dates run to the last millisecond of the day. */
export const parseDateInput = (s: string, endOfDay = false): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = endOfDay ? new Date(y, mo - 1, d, 23, 59, 59, 999) : new Date(y, mo - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt.getTime();
};

export const formatDateInput = (ms?: number | null): string => {
  if (typeof ms !== 'number') return '';
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/**
 * Returns an error message, or null when the window is valid.
 * required: both dates must be chosen (News Feed posters).
 * endNotBefore: the end day cannot be earlier than this time (a new poster cannot already be over).
 */
export const validateWindow = (
  startText: string, endText: string, opts: { required?: boolean; endNotBefore?: number } = {},
): string | null => {
  const s = startText.trim(), e = endText.trim();
  if (opts.required && !s) return 'Select a start date';
  if (opts.required && !e) return 'Select an end date';
  const start = s ? parseDateInput(s) : null;
  const end = e ? parseDateInput(e, true) : null;
  if (s && start === null) return 'Start date must look like 2026-12-31';
  if (e && end === null) return 'End date must look like 2026-12-31';
  if (start !== null && end !== null && end < start) return 'End date cannot be before the start date';
  if (end !== null && opts.endNotBefore !== undefined && end < opts.endNotBefore) return 'End date cannot be in the past';
  return null;
};

export type PosterPhase = 'scheduled' | 'live' | 'expired';

/** Where a poster is against its own dates, whatever its moderation status. */
export const posterPhase = (p: NewsWindow, now: number): PosterPhase => {
  if (typeof p.endAt === 'number' && now > p.endAt) return 'expired';
  if (typeof p.startAt === 'number' && now < p.startAt) return 'scheduled';
  return 'live';
};
