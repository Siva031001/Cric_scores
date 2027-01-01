import { checkRegistration } from '../registration';

const now = new Date(2027, 0, 1);

test('name and date of birth are both required', () => {
  expect(checkRegistration('', '1995-04-10', now)).toMatch(/name/);
  expect(checkRegistration('  a ', '1995-04-10', now)).toMatch(/name/);
  expect(checkRegistration('Arun', '', now)).toMatch(/date of birth/);
  expect(checkRegistration('Arun', '1995-02-30', now)).toMatch(/date of birth/);
  expect(checkRegistration('Arun', '1995-04-10', now)).toBeNull();
});

test('today and later are not a date of birth', () => {
  expect(checkRegistration('Arun', '2027-01-01', now)).toMatch(/past/);
  expect(checkRegistration('Arun', '2028-01-01', now)).toMatch(/past/);
});

test('under 12 cannot register; the 12th birthday can', () => {
  expect(checkRegistration('Arun', '2015-01-02', now)).toMatch(/at least 12/);
  expect(checkRegistration('Arun', '2015-01-01', now)).toBeNull();
});
