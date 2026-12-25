import { parseYMD, formatYMD, monthGrid, addMonths, daysInMonth, ymdKey } from '../dateFormat';

describe('dateFormat', () => {
  it('reads and writes DD/MM/YYYY', () => {
    expect(parseYMD('05/03/2026', 'DMY')).toEqual({ y: 2026, m: 3, d: 5 });
    expect(formatYMD({ y: 2026, m: 3, d: 5 }, 'DMY')).toBe('05/03/2026');
  });
  it('reads and writes YYYY-MM-DD', () => {
    expect(parseYMD('2026-03-05', 'ISO')).toEqual({ y: 2026, m: 3, d: 5 });
    expect(formatYMD({ y: 2026, m: 12, d: 25 }, 'ISO')).toBe('2026-12-25');
  });
  it('rejects text in the wrong format or with a date that does not exist', () => {
    expect(parseYMD('2026-03-05', 'DMY')).toBeNull();
    expect(parseYMD('31/02/2026', 'DMY')).toBeNull();
    expect(parseYMD('2026-13-01', 'ISO')).toBeNull();
    expect(parseYMD('', 'ISO')).toBeNull();
    expect(parseYMD(undefined, 'ISO')).toBeNull();
  });
  it('knows leap years', () => {
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2027, 2)).toBe(28);
  });
  it('builds month grids of full weeks starting on Sunday', () => {
    const g = monthGrid(2026, 12); // 1 Dec 2026 is a Tuesday
    expect(g[0].slice(0, 3)).toEqual([null, null, 1]);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
  });
  it('moves across year ends', () => {
    expect(addMonths(2026, 12, 1)).toEqual({ y: 2027, m: 1 });
    expect(addMonths(2026, 1, -1)).toEqual({ y: 2025, m: 12 });
  });
  it('orders dates', () => {
    expect(ymdKey({ y: 2026, m: 12, d: 24 })).toBeGreaterThan(ymdKey({ y: 2026, m: 2, d: 28 }));
  });
});
