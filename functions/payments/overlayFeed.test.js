const test = require('node:test');
const assert = require('node:assert/strict');
const { syncOverlayFeed } = require('./overlayFeed');
const { fakeDb } = require('./testkit');
const D = 24 * 3600000;

const world = (o = {}) => fakeDb({
  overlays: { tok1: { matchId: 'M1', ownerUid: 'u1', active: true } },
  matches: { M1: { team1: 'A', team2: 'B', scorerId: 'u1', status: 'live', tournamentId: 'T1', totalOvers: 20, currentInnings: 1, innings1: { runs: 1, wickets: 0, overs: 0, balls: 1, strikerId: 0, nonStrikerId: 1, currentBowlerId: 10 } } },
  tournaments: { T1: { name: 'Premier Cup' } },
  entitlements: { u1: { e1: { id: 'e1', type: 'TIME', status: 'ACTIVE', revoked: false, expiresAtMs: 10 * D } } },
  ...o,
});

test('entitled owner: feed is written with the match, tournament name, and no private data', async () => {
  const db = world();
  const r = await syncOverlayFeed({ token: 'tok1', db, now: D });
  assert.deepEqual(r, { action: 'WRITTEN', reason: 'TIME_PLAN' });
  assert.equal(db.data.overlayFeed.tok1.team1, 'A');
  assert.equal(db.data.overlayFeed.tok1.tournamentName, 'Premier Cup');
  assert.equal(JSON.stringify(db.data.overlayFeed.tok1).includes('u1'), false, 'no owner uid in the feed');
});
test('no plan, expired plan, revoked plan: feed is removed', async () => {
  for (const [label, ents, now] of [
    ['none', {}, D],
    ['expired', { e1: { id: 'e1', type: 'TIME', status: 'ACTIVE', expiresAtMs: D } }, 2 * D],
    ['revoked', { e1: { id: 'e1', type: 'TIME', status: 'REFUNDED', revoked: true, expiresAtMs: 99 * D } }, D],
  ]) {
    const db = world({ entitlements: { u1: ents } });
    db.data.overlayFeed = { tok1: { old: 'data' } };
    const r = await syncOverlayFeed({ token: 'tok1', db, now });
    assert.equal(r.action, 'REMOVED', label);
    assert.equal(db.data.overlayFeed.tok1, undefined, label);
  }
});
test('a refund that revokes the plan removes the live feed', async () => {
  const db = world();
  await syncOverlayFeed({ token: 'tok1', db, now: D });
  assert.ok(db.data.overlayFeed.tok1);
  db.data.entitlements.u1.e1.revoked = true;
  await syncOverlayFeed({ token: 'tok1', db, now: D + 1 });
  assert.equal(db.data.overlayFeed.tok1, undefined);
});
test('One Match: feed while live, removed once the match is finalized', async () => {
  const db = world({ entitlements: { u1: { o: { id: 'o', type: 'ONE_MATCH', status: 'ACTIVE', revoked: false, matchId: 'M1' } } } });
  assert.equal((await syncOverlayFeed({ token: 'tok1', db, now: 1 })).reason, 'ONE_MATCH');
  db.data.matches.M1.status = 'completed';
  const r = await syncOverlayFeed({ token: 'tok1', db, now: 2 });
  assert.deepEqual(r, { action: 'REMOVED', reason: 'ONE_MATCH_FINALIZED' });
});
test('One Match for a different match gives nothing', async () => {
  const db = world({ entitlements: { u1: { o: { id: 'o', type: 'ONE_MATCH', status: 'ACTIVE', matchId: 'OTHER' } } } });
  assert.equal((await syncOverlayFeed({ token: 'tok1', db, now: 1 })).reason, 'NOT_ENTITLED');
});
test('switched-off, missing overlay, missing match, and a changed scorer all remove the feed', async () => {
  let db = world(); db.data.overlays.tok1.active = false;
  assert.equal((await syncOverlayFeed({ token: 'tok1', db, now: 1 })).reason, 'SWITCHED_OFF');
  db = world();
  assert.equal((await syncOverlayFeed({ token: 'nope', db, now: 1 })).reason, 'NO_OVERLAY');
  db = world(); delete db.data.matches.M1;
  assert.equal((await syncOverlayFeed({ token: 'tok1', db, now: 1 })).reason, 'NO_MATCH');
  db = world(); db.data.matches.M1.scorerId = 'someone-else';
  assert.equal((await syncOverlayFeed({ token: 'tok1', db, now: 1 })).reason, 'NOT_SCORER');
});
test('first live delivery marks the plan as used, once; a scheduled match does not', async () => {
  const db = world();
  await syncOverlayFeed({ token: 'tok1', db, now: 100 });
  assert.equal(db.data.entitlements.u1.e1.firstUsedAtMs, 100);
  await syncOverlayFeed({ token: 'tok1', db, now: 200 });
  assert.equal(db.data.entitlements.u1.e1.firstUsedAtMs, 100, 'never moves');
  const idle = world(); idle.data.matches.M1.status = 'scheduled';
  await syncOverlayFeed({ token: 'tok1', db: idle, now: 5 });
  assert.equal(idle.data.entitlements.u1.e1.firstUsedAtMs, undefined, 'preview / setup is not usage');
});
