// Run with:  node --test functions/
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { handleSsv, fetchGoogleKeys, resetKeyCache, KEYS_URL } = require('./ssv');
const { fakeDb } = require('../payments/testkit');

const NOW = 1_800_000_000_000;
const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pem = publicKey.export({ type: 'spki', format: 'pem' });
const keys = { keys: [{ keyId: 4242, pem }] };
const fetchKeys = async () => keys;

// Builds a callback the way Google does: signed text first, then &signature=&key_id=.
function callback(over = {}, opts = {}) {
  const p = {
    ad_network: '5450213213286189855', ad_unit: '5858525705', custom_data: JSON.stringify({ action: 'enhanced_pdf_export_unlock', ref: 'M1' }),
    reward_amount: '1', reward_item: 'Feature Unlock', timestamp: String(NOW - 5000), transaction_id: 'tx-1', user_id: 'uidA', ...over,
  };
  const content = Object.entries(p).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const sig = crypto.sign('sha256', Buffer.from(content), { key: opts.signWith ?? privateKey, dsaEncoding: 'der' }).toString('base64url');
  return { content, rawQuery: `${content}&signature=${sig}&key_id=${opts.keyId ?? 4242}` };
}
const run = (c, db = fakeDb(), extra = {}) => handleSsv({ rawQuery: c.rawQuery, fetchKeys, db, now: NOW, ...extra });

test('a genuine callback grants the reward to that user for that feature only', async () => {
  const db = fakeDb();
  assert.deepEqual(await run(callback(), db), { status: 'GRANTED' });
  const r = db.data.userRewards.uidA['enhanced_pdf_export_unlock__M1'];
  assert.equal(r.rewardId, 'tx-1');
  assert.equal(r.expiresAtMs, NOW - 5000 + 24 * 3600 * 1000);
  assert.equal(db.data.userRewards.uidA['historical_report_unlock__M1'], undefined, 'the other feature is not unlocked');
});
test('the same transaction replayed grants nothing more', async () => {
  const db = fakeDb();
  await run(callback(), db);
  assert.deepEqual(await run(callback(), db), { status: 'DUPLICATE' });
  assert.equal(Object.keys(db.data.userRewards.uidA).length, 1);
});
test('two callbacks racing for one transaction: exactly one grant', async () => {
  const db = fakeDb();
  const r = await Promise.all([run(callback(), db), run(callback(), db)]);
  assert.deepEqual(r.map((x) => x.status).sort(), ['DUPLICATE', 'GRANTED']);
});
test('a different transaction for another feature is its own reward', async () => {
  const db = fakeDb();
  await run(callback(), db);
  await run(callback({ transaction_id: 'tx-2', custom_data: JSON.stringify({ action: 'historical_report_unlock', ref: 'lifetime' }) }), db);
  assert.deepEqual(Object.keys(db.data.userRewards.uidA).sort(), ['enhanced_pdf_export_unlock__M1', 'historical_report_unlock__lifetime']);
});

test('tampering with any signed value is rejected', async () => {
  for (const [name, mutate] of [
    ['user', (q) => q.replace('user_id=uidA', 'user_id=uidB')],
    ['feature', (q) => q.replace('enhanced_pdf_export_unlock', 'historical_report_unlock')],
    ['transaction', (q) => q.replace('tx-1', 'tx-9')],
    ['amount', (q) => q.replace('reward_amount=1', 'reward_amount=99')],
  ]) {
    const c = callback();
    await assert.rejects(handleSsv({ rawQuery: mutate(c.rawQuery), fetchKeys, db: fakeDb(), now: NOW }), (e) => e.code === 400, name);
  }
});
test('a signature from some other key, an unknown key id, or no signature is rejected', async () => {
  const other = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  await assert.rejects(run(callback({}, { signWith: other.privateKey })), (e) => e.code === 400);
  await assert.rejects(run(callback({}, { keyId: 999 })), (e) => e.code === 400);
  await assert.rejects(handleSsv({ rawQuery: 'user_id=a&transaction_id=b', fetchKeys, db: fakeDb(), now: NOW }), (e) => e.code === 400);
  await assert.rejects(handleSsv({ rawQuery: '', fetchKeys, db: fakeDb(), now: NOW }), (e) => e.code === 400);
});
test('a rejected callback leaves no record at all', async () => {
  const db = fakeDb();
  await assert.rejects(run(callback({}, { keyId: 999 }), db));
  assert.equal(db.data.userRewards, undefined);
  assert.equal(db.data.adRewardTransactions, undefined);
});
test('the wrong ad unit, a stale timestamp, a missing user and an unknown feature are rejected', async () => {
  await assert.rejects(run(callback({ ad_unit: '1111111111' })), (e) => e.code === 400);
  await assert.rejects(run(callback({ timestamp: String(NOW - 25 * 3600 * 1000) })), (e) => e.code === 400);
  await assert.rejects(run(callback({ timestamp: 'abc' })), (e) => e.code === 400);
  await assert.rejects(run(callback({ user_id: '' })), (e) => e.code === 400);
  await assert.rejects(run(callback({ custom_data: JSON.stringify({ action: 'free_money', ref: 'M1' }) })), (e) => e.code === 400);
  await assert.rejects(run(callback({ custom_data: JSON.stringify({ action: 'enhanced_pdf_export_unlock', ref: '../../x' }) })), (e) => e.code === 400);
  await assert.rejects(run(callback({ custom_data: 'not json' })), (e) => e.code === 400);
});
test('Google test rewarded unit is accepted for the test APK; a full "pub/unit" id works too', async () => {
  assert.equal((await run(callback({ ad_unit: '5224354917' }))).status, 'GRANTED');
  assert.equal((await run(callback({ ad_unit: 'ca-app-pub-3320526052532254/5858525705', transaction_id: 'tx-5' }))).status, 'GRANTED');
});

test('Google keys are fetched once and kept, and a failed fetch is an error', async () => {
  resetKeyCache();
  let calls = 0;
  const f = async (url) => { calls++; assert.equal(url, KEYS_URL); return { ok: true, json: async () => keys }; };
  await fetchGoogleKeys(f, 0); await fetchGoogleKeys(f, 1000);
  assert.equal(calls, 1);
  await fetchGoogleKeys(f, 3601 * 1000);
  assert.equal(calls, 2);
  resetKeyCache();
  await assert.rejects(fetchGoogleKeys(async () => ({ ok: false }), 0), /Could not load/);
});
