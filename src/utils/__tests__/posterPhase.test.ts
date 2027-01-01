import { posterPhase } from '../newsWindow';

test('a poster is scheduled, live or expired by its dates', () => {
  const p = { startAt: 100, endAt: 200 };
  expect(posterPhase(p, 99)).toBe('scheduled');
  expect(posterPhase(p, 150)).toBe('live');
  expect(posterPhase(p, 201)).toBe('expired');
  expect(posterPhase({}, 5)).toBe('live'); // old posts without dates
});
