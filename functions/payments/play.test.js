const test = require('node:test');
const assert = require('node:assert');
const H = require('./handlers');
const L = require('./logic');
const P = require('./play');
const R = require('./reports');
const { makePlayApi } = require('./googleApi');
const { PLANS } = require('./plans');
const { makeStore } = require('./testStore');

const U = 'phone_9876543210';
const TOKEN = 'purchase-token-1';
const T = 1_700_000_000_000;

const fakePlay = (overrides = {}) => {
  const calls = [];
  let intent;
  const api = {
    calls,
    forIntent: (i) => { intent = i; },
    getProductPurchase: async () => ({ purchaseState: 0, consumptionState: 0, orderId: 'GPA.1', obfuscatedExternalAccountId: intent.accountId, obfuscatedExternalProfileId: intent.profileId }),
    consume: async (...a) => calls.push(['consume', ...a]),
    createExternalTransaction: async (...a) => calls.push(['sale', ...a]),
    refundExternalTransaction: async (...a) => calls.push(['refund', ...a]),
  };
  return Object.assign(api, overrides);
};
const setup = async (overrides, planId = 'one_day') => {
  const store = makeStore();
  const play = fakePlay(overrides);
  const deps = { store, play, now: () => T };
  play.forIntent(await P.startPurchase(deps, U, { planId }));
  return { store, play, deps };
};
const buy = (deps, uid = U) => P.completePurchase(deps, uid, { productId: 'one_day', purchaseToken: TOKEN });
const key = P.paymentKey(TOKEN);

test('the buyer id sent to Google does not contain the phone number', () => {
  assert.ok(!P.accountId(U).includes('9876543210'));
  assert.ok(P.accountId(U).length <= 64);
});

test('a verified purchase unlocks the plan once and is consumed', async () => {
  const { store, play, deps } = await setup();
  assert.strictEqual((await buy(deps)).status, 'paid');
  await buy(deps);
  assert.strictEqual(Object.keys(store.data.entitlements[U]).length, 1);
  assert.strictEqual(store.data.payments[key].googleOrderId, 'GPA.1');
  assert.ok(L.hasAccess(store.data.entitlementSummary[U], null, T));
  assert.strictEqual(store.data.invoices, undefined, 'Google sends the receipt');
  assert.strictEqual(play.calls[0][0], 'consume');
});

test('another account, another product or an unpaid purchase unlocks nothing', async () => {
  const a = await setup();
  await assert.rejects(buy(a.deps, 'phone_1111111111'), /another account/);
  await assert.rejects(P.completePurchase(a.deps, U, { productId: 'one_year', purchaseToken: TOKEN }), /does not match/);
  const b = await setup({ getProductPurchase: async () => ({ purchaseState: 2 }) });
  assert.strictEqual((await buy(b.deps)).status, 'pending');
  const c = await setup({ getProductPurchase: async () => { throw Object.assign(new Error('no'), { status: 404 }); } });
  await assert.rejects(buy(c.deps), /does not recognise/);
  [a, b, c].forEach((x) => assert.strictEqual(x.store.data.entitlements, undefined));
});

test('a failed consume keeps the plan and is retried on the next call', async () => {
  let attempts = 0;
  const { deps } = await setup({ consume: async () => { attempts += 1; if (attempts === 1) throw new Error('down'); } });
  assert.strictEqual((await buy(deps)).status, 'paid');
  await buy(deps);
  assert.strictEqual(attempts, 2);
});

test('a Google refund removes access, and a late purchase call cannot restore it', async () => {
  const { store, deps } = await setup();
  await buy(deps);
  await H.requestRefund(deps, U, { orderId: key, reason: 'other' });
  const msg = { packageName: 'com.cricscores.live', voidedPurchaseNotification: { purchaseToken: TOKEN } };
  assert.strictEqual(await P.handleNotification(deps, msg), 'voided');
  assert.ok(!L.hasAccess(store.data.entitlementSummary[U], null, T));
  assert.strictEqual(store.data.payments[key].status, 'refunded');
  assert.strictEqual(Object.values(store.data.refunds)[0].status, 'processed');
  await assert.rejects(buy(deps), /refunded/);
});

test('an admin cannot refund a Google order through Razorpay', async () => {
  const { store, deps } = await setup();
  await buy(deps);
  const { refundId } = await H.requestRefund(deps, U, { orderId: key, reason: 'other' });
  await store.set('admins/boss', true);
  await assert.rejects(H.reviewRefund(deps, 'boss', { refundId, decision: 'approve' }), /Play Console/);
});

test('notifications: purchase, test message, other apps and bad tokens', async () => {
  const { store, deps } = await setup();
  const purchased = { packageName: 'com.cricscores.live', oneTimeProductNotification: { notificationType: 1, purchaseToken: TOKEN, sku: 'one_day' } };
  assert.strictEqual(await P.handleNotification(deps, { ...purchased, packageName: 'other' }), 'ignored');
  assert.strictEqual(await P.handleNotification(deps, { packageName: 'com.cricscores.live', testNotification: {} }), 'test');
  assert.strictEqual(await P.handleNotification(deps, purchased), 'purchased');
  assert.ok(store.data.entitlements[U]);
  const down = await setup({ getProductPurchase: async () => { throw Object.assign(new Error('down'), { status: 503 }); } });
  await assert.rejects(P.handleNotification(down.deps, purchased), /down/);
});

// ── Razorpay chosen on Google's screen ──────────────────────
const rzpDeps = (store) => ({
  store, now: () => T,
  secrets: { keyId: 'k', keySecret: 's', webhookSecret: 'w' },
  rzp: {
    orders: { create: async (o) => ({ id: 'order_1', ...o }) },
    payments: { fetch: async () => ({ id: 'pay_1', order_id: 'order_1', amount: PLANS.one_day.amount, currency: 'INR', status: 'captured' }) },
  },
});
const choiceBuy = async () => {
  const store = makeStore(); const deps = rzpDeps(store);
  await H.createOrder(deps, U, { planId: 'one_day', externalTransactionToken: 'ext-token', billingState: 'KERALA' });
  await H.verifyPayment(deps, U, { orderId: 'order_1', paymentId: 'pay_1', signature: L.hmacHex('s', 'order_1|pay_1') });
  return { store, deps };
};

test('a choice order needs a real state', async () => {
  const deps = rzpDeps(makeStore());
  await assert.rejects(H.createOrder(deps, U, { planId: 'one_day', externalTransactionToken: 't', billingState: 'Kerala' }), /state/);
});

test('a choice sale is queued, sent to Google once, and its token stays on the server', async () => {
  const { store, deps } = await choiceBuy();
  const play = fakePlay();
  assert.deepStrictEqual(await R.sendPending({ store, play, now: () => T }), { sent: 1, failed: 0 });
  await R.sendPending({ store, play, now: () => T });
  assert.strictEqual(play.calls.length, 1);
  const [, id, body] = play.calls[0];
  assert.strictEqual(id, 'order_1');
  assert.strictEqual(body.originalPreTaxAmount.priceMicros, '499000000');
  assert.deepStrictEqual(body.userTaxAddress, { regionCode: 'IN', administrativeArea: 'KERALA' });
  assert.strictEqual(body.oneTimeTransaction.externalTransactionToken, 'ext-token');
  const mine = await H.getMyPurchases(deps, U);
  assert.ok(!JSON.stringify(mine).includes('ext-token'));
});

test('a normal Razorpay sale is not reported', async () => {
  const store = makeStore(); const deps = rzpDeps(store);
  await H.createOrder(deps, U, { planId: 'one_day' });
  await H.verifyPayment(deps, U, { orderId: 'order_1', paymentId: 'pay_1', signature: L.hmacHex('s', 'order_1|pay_1') });
  assert.strictEqual(store.data.externalReports, undefined);
});

test('a failed report stays queued; a refund waits for its sale', async () => {
  const { store } = await choiceBuy();
  await R.queueRefund(store, store.data.payments.order_1, 'rfnd_1', PLANS.one_day.amount, T);
  const down = fakePlay({ createExternalTransaction: async () => { throw new Error('down'); } });
  assert.deepStrictEqual(await R.sendPending({ store, play: down, now: () => T }), { sent: 0, failed: 1 });
  assert.strictEqual(store.data.externalReports.order_1.status, 'pending');
  const up = fakePlay();
  assert.deepStrictEqual(await R.sendPending({ store, play: up, now: () => T }), { sent: 2, failed: 0 });
  assert.deepStrictEqual(up.calls.map((c) => c[0]), ['sale', 'refund']);
  assert.deepStrictEqual(up.calls[1][2].fullRefund, {});
});

test('a processed Razorpay refund of a choice sale is queued for Google', async () => {
  const { store, deps } = await choiceBuy();
  const body = Buffer.from(JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_9', payment_id: 'pay_1', amount: 100 } } } }));
  await H.handleWebhook(deps, { rawBody: body, signature: L.hmacHex('w', body) });
  const r = store.data.externalReports.order_1_rfnd_9;
  assert.strictEqual(r.full, false);
  assert.strictEqual(R.refundBody(r).partialRefund.refundPreTaxAmount.priceMicros, '1000000');
});

test('API errors never carry the purchase token', async () => {
  const api = makePlayApi(async (o) => { throw Object.assign(new Error(`failed ${o.url}`), { response: { status: 401, data: {} } }); });
  await assert.rejects(api.getProductPurchase('one_day', 'secret-token'), (e) => e.status === 401 && !e.message.includes('secret-token'));
});
