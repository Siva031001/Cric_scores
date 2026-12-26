const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const H = require('./handlers');
const L = require('./logic');
const { PLANS } = require('./plans');

// In-memory stand-in for the database.
const makeStore = (seed = {}) => {
  const data = JSON.parse(JSON.stringify(seed));
  const walk = (path, create) => {
    const parts = path.split('/').filter(Boolean); let n = data;
    for (let i = 0; i < parts.length - 1; i++) { if (typeof n[parts[i]] !== 'object' || n[parts[i]] === null) { if (!create) return [undefined, parts[parts.length - 1]]; n[parts[i]] = {}; } n = n[parts[i]]; }
    return [n, parts[parts.length - 1]];
  };
  const get = async (p) => { if (!p) return data; const [n, k] = walk(p, false); const v = n ? n[k] : undefined; return v === undefined ? null : JSON.parse(JSON.stringify(v)); };
  const set = async (p, v) => { const [n, k] = walk(p, true); n[k] = JSON.parse(JSON.stringify(v)); };
  return {
    data, get, set,
    update: async (p, o) => { const cur = (await get(p)) || {}; await set(p, { ...cur, ...o }); },
    // Behaves like the real Admin SDK: the callback is first run with null (nothing cached yet).
    // Returning undefined then aborts for good; otherwise it is run again with the stored value.
    transaction: async (p, fn) => {
      let nv = fn(null);
      if (nv === undefined) return { committed: false, value: null };
      const cur = await get(p);
      if (cur !== null) { nv = fn(cur); if (nv === undefined) return { committed: false, value: cur }; }
      await set(p, nv); return { committed: true, value: nv };
    },
  };
};

const SECRET = 'test_secret';
let clock = 1_700_000_000_000;
const mkDeps = (store, rzpOverrides = {}) => ({
  store, now: () => clock,
  secrets: { keyId: 'rzp_test_x', keySecret: SECRET, webhookSecret: 'whsec' },
  rzp: {
    orders: { create: async (o) => ({ id: 'order_1', ...o }), fetchPayments: async () => ({ items: [] }) },
    payments: {
      fetch: async () => ({ id: 'pay_1', order_id: 'order_1', amount: PLANS.one_day.amount, currency: 'INR', status: 'captured', method: 'upi' }),
      capture: async () => ({ id: 'pay_1', order_id: 'order_1', amount: PLANS.one_day.amount, currency: 'INR', status: 'captured' }),
      refund: async () => ({ id: 'rfnd_1' }),
    },
    ...rzpOverrides,
  },
});
const sig = (o, p) => L.hmacHex(SECRET, `${o}|${p}`);
const U = 'phone_9876543210';

const buy = async (store, deps) => {
  await H.createOrder(deps, U, { planId: 'one_day' });
  return H.verifyPayment(deps, U, { orderId: 'order_1', paymentId: 'pay_1', signature: sig('order_1', 'pay_1') });
};

test('prices come from the backend and match the approved list', () => {
  assert.deepStrictEqual(Object.values(PLANS).map((p) => p.amount / 100), [99, 499, 899, 1499, 9999]);
  assert.deepStrictEqual(Object.values(PLANS).map((p) => p.hours), [null, 24, 168, 720, 8760]);
});

test('successful payment activates once, with server timestamps and an invoice', async () => {
  const store = makeStore(); const deps = mkDeps(store);
  const r = await buy(store, deps);
  assert.strictEqual(r.status, 'paid');
  const ent = store.data.entitlements[U].order_1;
  assert.strictEqual(ent.activatedAt, clock);
  assert.strictEqual(ent.expiresAt, clock + 24 * 3600 * 1000);
  assert.match(store.data.invoices.order_1.number, /^CS-\d{4}-000001$/);
  assert.ok(L.hasAccess(store.data.entitlementSummary[U], null, clock));
});

test('duplicate callback does not activate or invoice twice', async () => {
  const store = makeStore(); const deps = mkDeps(store);
  await buy(store, deps);
  const again = await H.verifyPayment(deps, U, { orderId: 'order_1', paymentId: 'pay_1', signature: sig('order_1', 'pay_1') });
  assert.strictEqual(again.alreadyActive, true);
  assert.strictEqual(store.data.counters.invoice, 1);
});

test('invalid signature is rejected and nothing is unlocked', async () => {
  const store = makeStore(); const deps = mkDeps(store);
  await H.createOrder(deps, U, { planId: 'one_day' });
  await assert.rejects(H.verifyPayment(deps, U, { orderId: 'order_1', paymentId: 'pay_1', signature: 'bad' }), { code: 'permission-denied' });
  assert.ok(!store.data.entitlements);
});

test('wrong amount from Razorpay is rejected', async () => {
  const store = makeStore();
  const deps = mkDeps(store, { payments: { fetch: async () => ({ id: 'pay_1', order_id: 'order_1', amount: 100, currency: 'INR', status: 'captured' }), capture: async () => ({}) } });
  await H.createOrder(deps, U, { planId: 'one_day' });
  await assert.rejects(H.verifyPayment(deps, U, { orderId: 'order_1', paymentId: 'pay_1', signature: sig('order_1', 'pay_1') }), { code: 'permission-denied' });
});

test("someone else's order cannot be verified", async () => {
  const store = makeStore(); const deps = mkDeps(store);
  await H.createOrder(deps, U, { planId: 'one_day' });
  await assert.rejects(H.verifyPayment(deps, 'phone_1111111111', { orderId: 'order_1', paymentId: 'pay_1', signature: sig('order_1', 'pay_1') }), { code: 'permission-denied' });
});

test('One Match plan needs the scorer of an open match', async () => {
  const store = makeStore({ matches: { m1: { scorerId: U, status: 'live' }, m2: { scorerId: 'other', status: 'live' } } });
  const deps = mkDeps(store);
  await assert.rejects(H.createOrder(deps, U, { planId: 'one_match' }), { code: 'invalid-argument' });
  await assert.rejects(H.createOrder(deps, U, { planId: 'one_match', matchId: 'm2' }), { code: 'permission-denied' });
  const o = await H.createOrder(deps, U, { planId: 'one_match', matchId: 'm1' });
  assert.strictEqual(o.amount, 9900);
});

test('One Match access is limited to that match', async () => {
  const store = makeStore({ matches: { m1: { scorerId: U, status: 'live' } } });
  const deps = mkDeps(store, { payments: { fetch: async () => ({ id: 'pay_1', order_id: 'order_1', amount: 9900, currency: 'INR', status: 'captured' }) } });
  await H.createOrder(deps, U, { planId: 'one_match', matchId: 'm1' });
  await H.verifyPayment(deps, U, { orderId: 'order_1', paymentId: 'pay_1', signature: sig('order_1', 'pay_1') });
  assert.strictEqual((await H.checkAccess(deps, U, 'm1')).allowed, true);
  assert.strictEqual((await H.checkAccess(deps, U, 'm2')).allowed, false);
});

test('access ends at expiry', async () => {
  const store = makeStore(); const deps = mkDeps(store);
  await buy(store, deps);
  clock += 25 * 3600 * 1000;
  assert.strictEqual((await H.checkAccess(deps, U, null)).allowed, false);
  clock -= 25 * 3600 * 1000;
});

const webhook = (deps, body, secret = 'whsec', id = 'evt_1') => {
  const raw = Buffer.from(JSON.stringify(body));
  return H.handleWebhook(deps, { rawBody: raw, signature: L.hmacHex(secret, raw), eventId: id });
};

test('webhook: bad signature is refused; captured activates; duplicate event is ignored', async () => {
  const store = makeStore(); const deps = mkDeps(store);
  await H.createOrder(deps, U, { planId: 'one_day' });
  const evt = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 49900, currency: 'INR', method: 'card' } } } };
  assert.strictEqual((await webhook(deps, evt, 'wrong')).http, 400);
  assert.strictEqual((await webhook(deps, evt)).body, 'ok');
  assert.strictEqual(store.data.payments.order_1.status, 'paid');
  assert.strictEqual((await webhook(deps, evt)).body, 'duplicate');
  assert.strictEqual(store.data.counters.invoice, 1);
});

test('refund: request, approve, processed webhook revokes access; no over-refund', async () => {
  const store = makeStore({ admins: { admin_uid: true } }); const deps = mkDeps(store);
  await buy(store, deps);
  const { refundId } = await H.requestRefund(deps, U, { orderId: 'order_1', reason: 'technical_issue' });
  await assert.rejects(H.requestRefund(deps, U, { orderId: 'order_1', reason: 'other' }), { code: 'failed-precondition' }); // already open
  await assert.rejects(H.reviewRefund(deps, U, { refundId, decision: 'approve' }), { code: 'permission-denied' }); // not admin
  await assert.rejects(H.reviewRefund(deps, 'admin_uid', { refundId, decision: 'approve', amount: 99999999 }), { code: 'failed-precondition' });
  const r = await H.reviewRefund(deps, 'admin_uid', { refundId, decision: 'approve' });
  assert.strictEqual(r.status, 'processing');
  await assert.rejects(H.reviewRefund(deps, 'admin_uid', { refundId, decision: 'approve' }), { code: 'failed-precondition' }); // no double refund
  await webhook(deps, { event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: 49900 } } } }, 'whsec', 'evt_r');
  assert.strictEqual(store.data.payments.order_1.status, 'refunded');
  assert.strictEqual(store.data.entitlements[U].order_1.status, 'refunded');
  assert.strictEqual((await H.checkAccess(deps, U, null)).allowed, false);
});

test('partial refund keeps access', async () => {
  const store = makeStore({ admins: { admin_uid: true } }); const deps = mkDeps(store);
  await buy(store, deps);
  const { refundId } = await H.requestRefund(deps, U, { orderId: 'order_1', reason: 'other' });
  await H.reviewRefund(deps, 'admin_uid', { refundId, decision: 'approve', amount: 10000 });
  await webhook(deps, { event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: 10000 } } } }, 'whsec', 'evt_p');
  assert.strictEqual(store.data.payments.order_1.status, 'partially_refunded');
  assert.strictEqual((await H.checkAccess(deps, U, null)).allowed, true);
});

test('reconcile activates a payment the app never confirmed', async () => {
  const store = makeStore();
  const deps = mkDeps(store, { orders: { create: async (o) => ({ id: 'order_1', ...o }), fetchPayments: async () => ({ items: [{ id: 'pay_9', status: 'captured', amount: 49900, currency: 'INR' }] }) } });
  await H.createOrder(deps, U, { planId: 'one_day' });
  clock += 10 * 60 * 1000;
  const r = await H.reconcilePending(deps);
  assert.strictEqual(r.activated, 1);
  assert.strictEqual(store.data.payments.order_1.status, 'paid');
});

test('invoice is withheld from other users and never invents seller or GST details', async () => {
  const store = makeStore(); const deps = mkDeps(store);
  await buy(store, deps);
  await assert.rejects(H.getInvoice(deps, 'phone_1111111111', 'order_1'), { code: 'permission-denied' });
  const inv = await H.getInvoice(deps, U, 'order_1');
  assert.strictEqual(inv.sellerVerified, false);
  assert.strictEqual(inv.gstin, null);
});

test('a retry reuses the open order instead of creating a second one', async () => {
  const store = makeStore(); const deps = mkDeps(store);
  const a = await H.createOrder(deps, U, { planId: 'one_day' });
  const b = await H.createOrder(deps, U, { planId: 'one_day' });
  assert.strictEqual(b.orderId, a.orderId);
  assert.strictEqual(b.reused, true);
  assert.strictEqual(Object.keys(store.data.payments).length, 1);
});

test('an old unpaid order is not reused', async () => {
  const store = makeStore(); const deps = mkDeps(store);
  await H.createOrder(deps, U, { planId: 'one_day' });
  clock += 21 * 60 * 1000;
  const b = await H.createOrder(deps, U, { planId: 'one_day' });
  assert.notStrictEqual(b.reused, true);
});

test('a webhook that fails part-way is processed again when Razorpay retries', async () => {
  const store = makeStore({ payments: { order_1: { orderId: 'order_1', uid: 'u1', planId: 'one_day', planName: 'One Day', scope: 'time', amount: PLANS.one_day.amount, currency: 'INR', status: 'created' } } });
  const realSet = store.set;
  let broken = true;
  store.set = async (p, v) => { if (broken && p.startsWith('invoices/')) { broken = false; throw new Error('boom'); } return realSet(p, v); };
  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: PLANS.one_day.amount, currency: 'INR' } } } }));
  const signature = require('crypto').createHmac('sha256', 'whsec').update(rawBody).digest('hex');
  const send = () => H.handleWebhook(mkDeps(store), { rawBody, signature, eventId: 'evt_retry' });
  await assert.rejects(send());
  assert.equal((await send()).body, 'ok');
});
