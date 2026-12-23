// Run with:  node --test functions/
const test = require('node:test');
const assert = require('node:assert/strict');
const { claimInvite, lookupPlayers, saveSquad, normalisePhone, MAX_SQUAD, MAX_LOOKUPS_PER_MINUTE } = require('./squad');
const { fakeDb } = require('../payments/testkit');

const world = (o = {}) => {
  const db = fakeDb({
    tournaments: { T1: {
      teamsLocked: false,
      teams: [{ teamId: 'A', teamName: 'Kings', players: [{ id: 0, name: 'Old', globalPlayerId: 'G0', isCaptain: true, role: 'Batter' }] }, { teamId: 'B', teamName: 'XI', players: [] }],
      captainInvites: [{ teamId: 'A', teamName: 'Kings', inviteCode: 'CODE-A', status: 'pending' }, { teamId: 'B', teamName: 'XI', inviteCode: 'CODE-B', status: 'pending' }],
    } },
    players: {
      G0: { name: 'Old Player', playerType: 'REGISTERED', phoneNumber: '9000000000' },
      G1: { name: 'Arun', playerType: 'REGISTERED', phoneNumber: '9000000001', role: 'Bowler', accountId: 'secret-uid' },
      G2: { name: 'Bala', playerType: 'REGISTERED', phoneNumber: '9000000002' },
      GX: { name: 'Guest', playerType: 'GUEST', phoneNumber: '9000000009' },
    },
    ...o,
  });
  db.findRegisteredPlayerByPhone = async (phone) => {
    for (const [id, p] of Object.entries(db.data.players || {})) if (p.phoneNumber === phone && p.playerType === 'REGISTERED') return { id, ...p };
    return null;
  };
  return db;
};
const claimed = async (db, uid = 'capA') => claimInvite({ uid, tournamentId: 'T1', teamId: 'A', inviteCode: 'CODE-A', db, now: 1 });

test('phone numbers: server and app agree on what a valid mobile is', () => {
  assert.equal(normalisePhone('+91 98765 43210'), '9876543210');
  assert.equal(normalisePhone('1234567890'), null);
  assert.equal(normalisePhone('0987654321'), null, 'a number starting with 0 then 9 digits is not a valid mobile');
  assert.equal(normalisePhone('09876543210'), '9876543210');
});

test('claim: the right code claims the invite once, and indexes the tournament for the captain', async () => {
  const db = world();
  await claimed(db);
  assert.equal(db.data.tournaments.T1.captainInvites[0].captainUid, 'capA');
  assert.equal(db.data.users.capA.tournaments.T1, true);
  await claimed(db); // the same captain again is fine
  assert.equal(db.data.tournaments.T1.captainInvites[0].captainUid, 'capA');
});
test('claim: wrong code, other team, signed out, and already claimed by someone else are refused', async () => {
  const db = world();
  await assert.rejects(claimInvite({ uid: 'x', tournamentId: 'T1', teamId: 'A', inviteCode: 'WRONG', db, now: 1 }), (e) => e.code === 400);
  await assert.rejects(claimInvite({ uid: 'x', tournamentId: 'T1', teamId: 'A', inviteCode: 'CODE-B', db, now: 1 }), (e) => e.code === 400);
  await assert.rejects(claimInvite({ uid: null, tournamentId: 'T1', teamId: 'A', inviteCode: 'CODE-A', db, now: 1 }), (e) => e.code === 401);
  await assert.rejects(claimInvite({ uid: 'x', tournamentId: 'NOPE', teamId: 'A', inviteCode: 'CODE-A', db, now: 1 }), (e) => e.code === 404);
  await claimed(db);
  await assert.rejects(claimInvite({ uid: 'thief', tournamentId: 'T1', teamId: 'A', inviteCode: 'CODE-A', db, now: 2 }), (e) => e.code === 409);
  assert.equal(db.data.tournaments.T1.captainInvites[0].captainUid, 'capA', 'the original captain keeps it');
});
test('claim: two people racing for one invite - exactly one wins', async () => {
  const db = world();
  const r = await Promise.allSettled([
    claimInvite({ uid: 'one', tournamentId: 'T1', teamId: 'A', inviteCode: 'CODE-A', db, now: 1 }),
    claimInvite({ uid: 'two', tournamentId: 'T1', teamId: 'A', inviteCode: 'CODE-A', db, now: 1 }),
  ]);
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
  assert.ok(['one', 'two'].includes(db.data.tournaments.T1.captainInvites[0].captainUid));
});

test('lookup: finds registered players, reports unknown, guest and invalid, and leaks no account ids', async () => {
  const db = world(); await claimed(db);
  const { results } = await lookupPlayers({ uid: 'capA', tournamentId: 'T1', teamId: 'A', phones: ['9000000001', '9000000099', '9000000009', 'abc', '+91 90000 00002'], db, now: 60000 });
  assert.deepEqual(results.map((r) => r.status), ['FOUND', 'NOT_REGISTERED', 'NOT_REGISTERED', 'INVALID', 'FOUND']);
  assert.equal(results[0].name, 'Arun');
  assert.equal(results[0].globalPlayerId, 'G1');
  assert.equal(JSON.stringify(results).includes('secret-uid'), false);
  assert.equal(JSON.stringify(results).includes('accountId'), false);
});
test('lookup: only the assigned captain, for their own team, before the lock', async () => {
  const db = world(); await claimed(db);
  const ask = (o) => lookupPlayers({ uid: 'capA', tournamentId: 'T1', teamId: 'A', phones: ['9000000001'], db, now: 1, ...o });
  await assert.rejects(ask({ uid: 'stranger' }), (e) => e.code === 403);
  await assert.rejects(ask({ teamId: 'B' }), (e) => e.code === 403);
  await assert.rejects(ask({ uid: null }), (e) => e.code === 401);
  db.data.tournaments.T1.teamsLocked = true;
  await assert.rejects(ask({}), (e) => e.code === 403);
});
test('lookup: size limits and a per-minute rate limit stop number-harvesting', async () => {
  const db = world(); await claimed(db);
  const ask = (n, now) => lookupPlayers({ uid: 'capA', tournamentId: 'T1', teamId: 'A', phones: Array.from({ length: n }, (_, i) => '90000000' + String(10 + i)), db, now });
  await assert.rejects(ask(31, 0), (e) => e.code === 400);
  await assert.rejects(lookupPlayers({ uid: 'capA', tournamentId: 'T1', teamId: 'A', phones: [], db, now: 0 }), (e) => e.code === 400);
  await ask(30, 0); await ask(30, 1000);
  assert.equal(MAX_LOOKUPS_PER_MINUTE, 60);
  await assert.rejects(ask(1, 2000), (e) => e.code === 429);
  await ask(30, 61000); // next minute is fine again
});

test('save: builds entries from the player records, keeps flags of players already in the squad', async () => {
  const db = world(); await claimed(db);
  const r = await saveSquad({ uid: 'capA', tournamentId: 'T1', teamId: 'A', globalPlayerIds: ['G0', 'G1'], final: true, db, now: 5 });
  assert.deepEqual(r, { saved: 2, final: true });
  const players = db.data.tournaments.T1.teams[0].players;
  assert.equal(players[0].id, 0);
  assert.equal(players[0].isCaptain, true, 'existing captain flag kept');
  assert.equal(players[1].name, 'Arun', 'name from the record');
  assert.equal(players[1].id, 1);
  assert.equal(players[1].playerType, 'registered');
  assert.equal(db.data.tournaments.T1.captainInvites[0].status, 'submitted');
  assert.deepEqual(db.data.tournaments.T1.teams[1].players, [], 'the other team is untouched');
});
test('save: a draft keeps the invite status and can be finished later', async () => {
  const db = world(); await claimed(db);
  await saveSquad({ uid: 'capA', tournamentId: 'T1', teamId: 'A', globalPlayerIds: ['G1'], final: false, db, now: 5 });
  assert.equal(db.data.tournaments.T1.captainInvites[0].status, 'pending');
  assert.equal(db.data.tournaments.T1.captainInvites[0].draftSavedAt, 5);
  await saveSquad({ uid: 'capA', tournamentId: 'T1', teamId: 'A', globalPlayerIds: ['G1', 'G2'], final: true, db, now: 9 });
  assert.equal(db.data.tournaments.T1.teams[0].players.length, 2);
  assert.equal(db.data.tournaments.T1.captainInvites[0].status, 'submitted');
});
test('save: players can be removed before the lock', async () => {
  const db = world(); await claimed(db);
  await saveSquad({ uid: 'capA', tournamentId: 'T1', teamId: 'A', globalPlayerIds: ['G1', 'G2'], final: false, db, now: 1 });
  await saveSquad({ uid: 'capA', tournamentId: 'T1', teamId: 'A', globalPlayerIds: ['G2'], final: false, db, now: 2 });
  assert.deepEqual(db.data.tournaments.T1.teams[0].players.map((p) => p.globalPlayerId), ['G2']);
});
test('save: refuses a stranger, another team, a locked tournament, duplicates, a guest, an unknown id and too many', async () => {
  const db = world(); await claimed(db);
  const go = (o) => saveSquad({ uid: 'capA', tournamentId: 'T1', teamId: 'A', globalPlayerIds: ['G1'], final: true, db, now: 1, ...o });
  await assert.rejects(go({ uid: 'stranger' }), (e) => e.code === 403);
  await assert.rejects(go({ teamId: 'B' }), (e) => e.code === 403);
  await assert.rejects(go({ globalPlayerIds: ['G1', 'G1'] }), (e) => e.code === 400);
  await assert.rejects(go({ globalPlayerIds: ['GX'] }), (e) => e.code === 400);
  await assert.rejects(go({ globalPlayerIds: ['NOPE'] }), (e) => e.code === 400);
  await assert.rejects(go({ globalPlayerIds: [] }), (e) => e.code === 400);
  await assert.rejects(go({ globalPlayerIds: Array.from({ length: MAX_SQUAD + 1 }, (_, i) => 'G' + i) }), (e) => e.code === 400);
  await assert.rejects(go({ globalPlayerIds: 'G1' }), (e) => e.code === 400);
  db.data.tournaments.T1.teamsLocked = true;
  await assert.rejects(go({}), (e) => e.code === 403);
  assert.deepEqual(db.data.tournaments.T1.teams[0].players.map((p) => p.globalPlayerId), ['G0'], 'nothing changed');
});
