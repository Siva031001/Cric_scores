const test = require('node:test');
const assert = require('node:assert/strict');
const { createOverlayLink } = require('./overlayLink');
const { fakeDb } = require('./testkit');
const D = 24 * 3600000;

const world = (o = {}) => fakeDb({
  matches: { M1: { team1: 'A', team2: 'B', scorerId: 'u1', status: 'live', totalOvers: 20, currentInnings: 1 } },
  entitlements: { u1: { e1: { id: 'e1', type: 'TIME', status: 'ACTIVE', revoked: false, expiresAtMs: 10 * D } } },
  ...o,
});
let n = 0;
const makeToken = () => 'tok' + ++n;

test('entitled scorer gets a link, indexed three ways, with the feed already live', async () => {
  const db = world();
  const r = await createOverlayLink({ uid: 'u1', matchId: 'M1', db, now: D, makeToken });
  assert.equal(r.created, true);
  assert.equal(db.data.overlays[r.token].ownerUid, 'u1');
  assert.equal(db.data.overlaysByMatch.M1.token, r.token);
  assert.equal(db.data.overlaysByUser.u1[r.token], true);
  assert.equal(db.data.overlayFeed[r.token].team1, 'A');
});
test('asking again returns the SAME link (no new URL per delivery)', async () => {
  const db = world();
  const a = await createOverlayLink({ uid: 'u1', matchId: 'M1', db, now: D, makeToken });
  const b = await createOverlayLink({ uid: 'u1', matchId: 'M1', db, now: D + 1, makeToken });
  assert.equal(b.token, a.token);
  assert.equal(b.created, false);
});
test('a free user, an expired plan, or a different match gets no production link', async () => {
  const free = world({ entitlements: {} });
  await assert.rejects(createOverlayLink({ uid: 'u1', matchId: 'M1', db: free, now: D, makeToken }), (e) => e.code === 402);
  const expired = world();
  await assert.rejects(createOverlayLink({ uid: 'u1', matchId: 'M1', db: expired, now: 11 * D, makeToken }), (e) => e.code === 402);
  const oneOther = world({ entitlements: { u1: { o: { id: 'o', type: 'ONE_MATCH', status: 'ACTIVE', matchId: 'M2' } } } });
  await assert.rejects(createOverlayLink({ uid: 'u1', matchId: 'M1', db: oneOther, now: D, makeToken }), (e) => e.code === 402);
  assert.equal(free.data.overlays, undefined, 'nothing is created');
});
test('only the scorer of the match, signed in, with a real match', async () => {
  const db = world();
  await assert.rejects(createOverlayLink({ uid: 'u2', matchId: 'M1', db, now: D, makeToken }), (e) => e.code === 403);
  await assert.rejects(createOverlayLink({ uid: null, matchId: 'M1', db, now: D, makeToken }), (e) => e.code === 401);
  await assert.rejects(createOverlayLink({ uid: 'u1', matchId: null, db, now: D, makeToken }), (e) => e.code === 400);
  await assert.rejects(createOverlayLink({ uid: 'u1', matchId: 'NOPE', db, now: D, makeToken }), (e) => e.code === 404);
});
test('One Match plan gives a link for its own match', async () => {
  const db = world({ entitlements: { u1: { o: { id: 'o', type: 'ONE_MATCH', status: 'ACTIVE', revoked: false, matchId: 'M1' } } } });
  const r = await createOverlayLink({ uid: 'u1', matchId: 'M1', db, now: 1, makeToken });
  assert.ok(db.data.overlayFeed[r.token]);
});
