import { withoutHidden, reportSummary } from '../posterModeration';

const posts = [{ id: 'a', createdBy: 'u1' }, { id: 'b', createdBy: 'u1' }, { id: 'c', createdBy: 'u2' }];
const ids = (h: object) => withoutHidden(posts, h).map((p) => p.id);

test('a reported poster and every poster of a blocked account are hidden', () => {
  expect(ids({})).toEqual(['a', 'b', 'c']);
  expect(ids({ posts: { a: true } })).toEqual(['b', 'c']);
  expect(ids({ users: { u1: true } })).toEqual(['c']);
});

test('admins get a short report summary', () => {
  expect(reportSummary(undefined)).toBe('');
  expect(reportSummary({ x: { reason: 'spam' } })).toBe('1 report: spam');
  expect(reportSummary({ x: { reason: 'spam' }, y: { reason: 'offensive' }, z: { reason: 'spam' } })).toBe('3 reports: offensive, spam');
});
