import { ballLabel } from '../ballLabel';

test('drops the run-out note and keeps completed runs', () => {
  expect(ballLabel('W(RO)')).toBe('W');
  expect(ballLabel('1W(RO)')).toBe('1W');
});

test('leaves other balls as they are', () => {
  for (const r of ['0', '4', 'W', 'WD2', 'NB3', 'LB1']) expect(ballLabel(r)).toBe(r);
  expect(ballLabel(undefined)).toBe('');
});
