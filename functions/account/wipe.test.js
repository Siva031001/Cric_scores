const test = require('node:test');
const assert = require('node:assert');
const { wipeAccount } = require('./wipe');

const U = 'phone_9876543210';
const mk = (data) => {
  const calls = { files: [], auth: [], updates: null };
  const store = {
    get: async (p) => data[p] ?? null,
    queryEqual: async (path, child, val) => {
      const out = {};
      for (const [k, v] of Object.entries(data[path] || {})) if (v[child] === val) out[k] = v;
      return out;
    },
    multiUpdate: async (u) => { calls.updates = u; },
  };
  return { deps: { store, now: () => 1000, removeFile: async (f) => calls.files.push(f), deleteAuthUser: async (u) => calls.auth.push(u) }, calls };
};

test('deletes profile, pin, plans and photo; closes payment index; keeps payment records', async () => {
  const { deps, calls } = mk({ userPayments: {}, [`userPayments/${U}`]: { o1: true }, [`userRefunds/${U}`]: { r1: true } });
  const r = await wipeAccount(deps, U);
  const u = calls.updates;
  assert.strictEqual(u[`users/${U}`], null);
  assert.strictEqual(u['pinAuth/9876543210'], null);
  assert.strictEqual(u[`entitlements/${U}`], null);
  assert.strictEqual(u[`entitlementSummary/${U}`], null);
  assert.strictEqual(u[`userPayments/${U}`], null);
  assert.deepStrictEqual(u[`closedAccounts/${U}_1000/userPayments`], { o1: true });
  assert.strictEqual(u['payments/o1/accountClosedAt'], 1000);
  assert.ok(!('payments/o1' in u), 'the payment record itself must not be deleted');
  assert.deepStrictEqual(calls.files, [`profile_photos/${U}.jpg`]);
  assert.deepStrictEqual(calls.auth, [U]);
  assert.strictEqual(r.ok, true);
});

test('the linked player becomes an anonymous guest with no phone, photo or account', async () => {
  const { deps, calls } = mk({ players: { P1: { accountId: U, phoneNumber: '9876543210', photo: 'x', name: 'Raja' }, P2: { accountId: 'other' } } });
  await wipeAccount(deps, U);
  const u = calls.updates;
  assert.strictEqual(u['players/P1/accountId'], null);
  assert.strictEqual(u['players/P1/phoneNumber'], null);
  assert.strictEqual(u['players/P1/photo'], null);
  assert.strictEqual(u['players/P1/playerType'], 'GUEST');
  assert.ok(!('players/P1/name' in u), 'name stays so old scorecards still read correctly');
  assert.ok(!Object.keys(u).some((k) => k.startsWith('players/P2')), "other people's players are untouched");
});

test('overlay links owned by the user are removed', async () => {
  const { deps, calls } = mk({ overlays: { tok1: { ownerUid: U, matchId: 'm1' }, tok2: { ownerUid: 'x', matchId: 'm2' } } });
  await wipeAccount(deps, U);
  assert.strictEqual(calls.updates['overlays/tok1'], null);
  assert.strictEqual(calls.updates['overlaysByMatch/m1'], null);
  assert.ok(!('overlays/tok2' in calls.updates));
});

test('rejects a missing uid', async () => {
  const { deps } = mk({});
  await assert.rejects(wipeAccount(deps, ''));
});
