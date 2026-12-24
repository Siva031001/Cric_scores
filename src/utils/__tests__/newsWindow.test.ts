import { isInWindow, parseDateInput, validateWindow } from '../newsWindow';

describe('newsWindow', () => {
  it('old posts with no dates are always shown', () => {
    expect(isInWindow({}, Date.now())).toBe(true);
  });
  it('hides before start and after end', () => {
    const start = parseDateInput('2026-12-10')!, end = parseDateInput('2026-12-12', true)!;
    expect(isInWindow({ startAt: start, endAt: end }, start - 1)).toBe(false);
    expect(isInWindow({ startAt: start, endAt: end }, start)).toBe(true);
    expect(isInWindow({ startAt: start, endAt: end }, end)).toBe(true);
    expect(isInWindow({ startAt: start, endAt: end }, end + 1)).toBe(false);
  });
  it('validates', () => {
    expect(validateWindow('', '')).toBeNull();
    expect(validateWindow('2026-12-10', '2026-12-09')).not.toBeNull();
    expect(validateWindow('2026-12-10', '2026-12-10')).toBeNull();
    expect(validateWindow('2026-13-40', '')).not.toBeNull();
  });
});
