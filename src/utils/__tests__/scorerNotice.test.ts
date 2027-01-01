import { scorerPhone, noticeList, noticeTarget } from '../scorerNotice';

const n = { id: 'a', title: 't', from: 'u', createdAt: 1, matchId: 'M1' };

test('phone numbers are normalised, anything else is refused', () => {
  expect(scorerPhone('+91 98765-43210')).toBe('9876543210');
  expect(scorerPhone('12345')).toBeNull();
  expect(scorerPhone('1234567890')).toBeNull();
});

test('newest notice first', () => {
  expect(noticeList({ x: { ...n, createdAt: 1 }, y: { ...n, createdAt: 9 } }).map((i) => i.id)).toEqual(['y', 'x']);
});

test('opens the match for its current scorer only', () => {
  expect(noticeTarget(n, { status: 'live', assignedScorerPhone: '9876543210' }, '9876543210')?.screen).toBe('Scoring');
  expect(noticeTarget(n, { status: 'completed', assignedScorerPhone: '9876543210' }, '9876543210')?.screen).toBe('Scorecard');
  expect(noticeTarget(n, { status: 'live', assignedScorerPhone: '9000000000' }, '9876543210')).toBeNull();
  expect(noticeTarget({ ...n, matchId: 'F1', tournamentId: 'T1' }, null, '9876543210')?.screen).toBe('TournamentDetail');
});
