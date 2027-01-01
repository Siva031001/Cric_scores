// Date text helpers for the calendar picker. The app stores dates as text in two existing formats,
// so the picker reads and writes the same text and nothing else has to change:
//   'DMY' = DD/MM/YYYY (tournaments, fixtures)     'ISO' = YYYY-MM-DD (News Feed, custom range)

export type DateFmt = 'DMY' | 'ISO';
export interface YMD { y: number; m: number; d: number } // m is 1-12

export const daysInMonth = (y: number, m: number): number => new Date(y, m, 0).getDate();

const valid = (y: number, m: number, d: number): boolean =>
  Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d) && y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);

export const parseYMD = (text: string | undefined | null, fmt: DateFmt): YMD | null => {
  const t = (text ?? '').trim();
  const re = fmt === 'DMY' ? /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/ : /^(\d{4})-(\d{2})-(\d{2})$/;
  const m = re.exec(t);
  if (!m) return null;
  const [y, mo, d] = fmt === 'DMY' ? [Number(m[3]), Number(m[2]), Number(m[1])] : [Number(m[1]), Number(m[2]), Number(m[3])];
  return valid(y, mo, d) ? { y, m: mo, d } : null;
};

const p2 = (n: number) => String(n).padStart(2, '0');
export const formatYMD = ({ y, m, d }: YMD, fmt: DateFmt): string => (fmt === 'DMY' ? `${p2(d)}/${p2(m)}/${y}` : `${y}-${p2(m)}-${p2(d)}`);

export const todayYMD = (now: Date = new Date()): YMD => ({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });

/** Comparable number: 20261224 */
export const ymdKey = ({ y, m, d }: YMD): number => y * 10000 + m * 100 + d;

/** Weeks for a month, Sunday first. Empty cells are null. */
export const monthGrid = (y: number, m: number): Array<Array<number | null>> => {
  const lead = new Date(y, m - 1, 1).getDay();
  const cells: Array<number | null> = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth(y, m) }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: Array<Array<number | null>> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
};

export const addMonths = (y: number, m: number, delta: number): { y: number; m: number } => {
  const idx = y * 12 + (m - 1) + delta;
  return { y: Math.floor(idx / 12), m: (idx % 12 + 12) % 12 + 1 };
};

/** Newest first, both ends included. */
export const yearsBetween = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => to - i);

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
