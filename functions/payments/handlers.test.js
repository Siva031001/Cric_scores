// Run with:  node --test functions/payments/
const test = require('node:test');
const assert = require('node:assert/strict');
const { quotePlans, createOrder, verifyPayment, handleWebhook, requestRefund, reviewRefund, checkAccess, issueInvoice } = require('./handlers');
const { fakeDb, fakeRz, KEY_SECRET, sign, webhook } = require('./testkit');
const H = 3600000, D = 24 * H;

const buy = async (db, rz, { uid = 'u1', planId = 'ONE_WEEK', matchId, internalId = 'P1', now = 1000, paymentId = 'pay_1' } = {}) => {
  const o = await createOrder({ uid, planId, matchId, db, rz, keyId: 'rzp_test_x', now, internalId });
  const r = await verifyPayment({ uid, orderId: o.orderId, paymentId, signature: sign(o.orderId, paymentId), keySecret: KEY_SECRET, db, rz, now });
  return { o, r };
};
const adminDb = (seed = {}) => fakeDb({ admins: { owner: true }, ...seed });

test('order: price comes from the server config, and a snapshot is stored', async () => {
  const db = fakeDb({ config: { broadcastPlans: { ONE_WEEK: { pricePaise: 80000 } } } });
  const rz = fakeRz();
  const out = await createOrder({ uid: 'u1', planId: 'ONE_WEEK', db, rz, keyId: 'rzp_test_x', now: 1, internalId: 'P1' });
  assert.equal(rz.calls.orders[0].amountPaise, 80000);
  assert.equal(out.amountPaise, 80000);
  assert.equal(db.data.payments.P1.priceSnapshot.totalPaise, 80000);
  assert.equal(db.data.payments.P1.testMode, true);
  assert.equal(db.data.paymentsByUser.u1.P1, true);
});
test('a later price change does not touch an earlier purchase', async () => {
  const db = fakeDb();
  const rz = fakeRz();
  await buy(db, rz, { internalId: 'P1' });
  db.data.config = { broadcastPlans: { ONE_WEEK: { pricePaise: 123400 } } };
  assert.equal(db.data.payments.P1.priceSnapshot.totalPaise, 69900);
  assert.equal(db.data.invoices.P1.totalPaise, 69900);
});
test('order: unknown plan, signed-out user, missing match, other scorer and finished match are refused', async () => {
  const db = fakeDb({ matches: { M1: { scorerId: 'other', status: 'live' }, M2: { scorerId: 'u1', status: 'completed' }, M3: { scorerId: 'u1', status: 'live' } } });
  const rz = fakeRz();
  const go = (o) => createOrder({ db, rz, keyId: 'k', now: 1, internalId: 'X', uid: 'u1', ...o });
  await assert.rejects(go({ planId: 'FREE' }), (e) => e.code === 400);
  await assert.rejects(go({ uid: null, planId: 'ONE_DAY' }), (e) => e.code === 401);
  await assert.rejects(go({ planId: 'ONE_MATCH' }), (e) => e.code === 400);
  await assert.rejects(go({ planId: 'ONE_MATCH', matchId: 'NOPE' }), (e) => e.code === 404);
  await assert.rejects(go({ planId: 'ONE_MATCH', matchId: 'M1' }), (e) => e.code === 403);
  await assert.rejects(go({ planId: 'ONE_MATCH', matchId: 'M2' }), (e) => e.code === 400);
  assert.equal((await go({ planId: 'ONE_MATCH', matchId: 'M3' })).amountPaise, 9900);
});
test('verify: a signed, captured payment for the right amount activates once', async () => {
  const db = fakeDb(); const rz = fakeRz();
  const { r } = await buy(db, rz, { now: 5000 });
  assert.equal(r.activated, true);
  assert.equal(r.expiresAtMs, 5000 + 168 * H);
  assert.equal(db.data.payments.P1.status, 'ACTIVATED');
});
test('verify: bad signature, other user, uncaptured payment, wrong amount unlock nothing', async () => {
  const db = fakeDb(); const rz = fakeRz();
  const o = await createOrder({ uid: 'u1', planId: 'ONE_WEEK', db, rz, keyId: 'k', now: 0, internalId: 'P1' });
  const v = (over, r = rz) => verifyPayment({ uid: 'u1', orderId: o.orderId, paymentId: 'pay_1', signature: sign(o.orderId, 'pay_1'), keySecret: KEY_SECRET, db, rz: r, now: 1, ...over });
  await assert.rejects(v({ signature: 'nope' }), (e) => e.code === 400);
  await assert.rejects(v({ uid: 'u2' }), (e) => e.code === 403);
  await assert.rejects(v({ orderId: 'order_999' }), (e) => e.code === 404);
  await assert.rejects(v({}, fakeRz({ status: 'failed' })), (e) => e.code === 402);
  await assert.rejects(v({}, fakeRz({ status: 'authorized' })), (e) => e.code === 402);
  await assert.rejects(v({}, fakeRz({ amount: 100 })), (e) => e.code === 400);
  await assert.rejects(v({}, fakeRz({ currency: 'USD' })), (e) => e.code === 400);
  await assert.rejects(v({}, fakeRz({ order_id: 'order_other' })), (e) => e.code === 400);
  assert.equal(db.data.entitlements, undefined);
  assert.equal(db.data.invoices, undefined);
});
test('two simultaneous activations (app + webhook) give ONE entitlement and ONE invoice', async () => {
  const db = fakeDb(); const rz = fakeRz();
  const o = await createOrder({ uid: 'u1', planId: 'ONE_WEEK', db, rz, keyId: 'k', now: 0, internalId: 'P1' });
  const app = verifyPayment({ uid: 'u1', orderId: o.orderId, paymentId: 'pay_1', signature: sign(o.orderId, 'pay_1'), keySecret: KEY_SECRET, db, rz, now: 10 });
  const hook = handleWebhook({ ...webhook({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: o.orderId, amount: 69900, currency: 'INR' } } } }, 'evt1'), db, rz, now: 10 });
  const results = await Promise.allSettled([app, hook]);
  assert.equal(results.filter((x) => x.status === 'fulfilled').length >= 1, true);
  assert.equal(Object.keys(db.data.entitlements.u1).length, 1);
  assert.equal(Object.keys(db.data.invoices).length, 1);
  assert.equal(db.data.counters.invoice1970, 1);
});
test('time plans stack: 4 days left + a week = 11 days, old plan untouched', async () => {
  const db = fakeDb(); const rz = fakeRz(); const now = 100 * D;
  db.data.entitlements = { u1: { old: { id: 'old', type: 'TIME', status: 'ACTIVE', revoked: false, expiresAtMs: now + 4 * D } } };
  const { r } = await buy(db, rz, { now });
  assert.equal(r.expiresAtMs, now + 11 * D);
  assert.equal(db.data.entitlements.u1.old.expiresAtMs, now + 4 * D);
});
test('a stale ACTIVATING claim (crash) can be retried without double time', async () => {
  const db = fakeDb(); const rz = fakeRz();
  const o = await createOrder({ uid: 'u1', planId: 'ONE_WEEK', db, rz, keyId: 'k', now: 0, internalId: 'P1' });
  // Simulate a crash after the entitlement was written but before the status was finished.
  db.data.payments.P1.status = 'ACTIVATING'; db.data.payments.P1.activatingAtMs = 0;
  db.data.entitlements = { u1: { ent_P1: { id: 'ent_P1', type: 'TIME', status: 'ACTIVE', revoked: false, expiresAtMs: 7 * D } } };
  const r = await verifyPayment({ uid: 'u1', orderId: o.orderId, paymentId: 'pay_1', signature: sign(o.orderId, 'pay_1'), keySecret: KEY_SECRET, db, rz, now: 120000 });
  assert.equal(r.activated, true);
  assert.equal(Object.keys(db.data.entitlements.u1).length, 1, 'same record, not a second one');
  assert.equal(db.data.entitlements.u1.ent_P1.expiresAtMs, 120000 + 168 * H, 'its own old record is not stacked on itself');
});
test('One Match: bound to its match; another match and another user are refused', async () => {
  const db = fakeDb({ matches: { M1: { scorerId: 'u1', status: 'live' }, M2: { scorerId: 'u1', status: 'live' } } }); const rz = fakeRz({ amount: 9900 });
  await buy(db, rz, { planId: 'ONE_MATCH', matchId: 'M1' });
  assert.equal((await checkAccess({ uid: 'u1', matchId: 'M1', db, now: 5 })).allowed, true);
  assert.equal((await checkAccess({ uid: 'u1', matchId: 'M2', db, now: 5 })).allowed, false);
  await assert.rejects(createOrder({ uid: 'u1', planId: 'ONE_MATCH', matchId: 'M1', db, rz, keyId: 'k', now: 6, internalId: 'P9' }), (e) => e.code === 409);
  db.data.matches.M1.status = 'completed';
  assert.equal((await checkAccess({ uid: 'u1', matchId: 'M1', db, now: 7 })).reason, 'ONE_MATCH_FINALIZED');
  assert.equal(db.data.payments.P1.status, 'ACTIVATED', 'purchase history is preserved');
});
test('access: unpaid refused, paid allowed, expired refused', async () => {
  const db = fakeDb({ matches: { M1: { status: 'live' } } });
  assert.equal((await checkAccess({ uid: 'u1', matchId: 'M1', db, now: 0 })).allowed, false);
  const rz = fakeRz(); await buy(db, rz, { now: 10 });
  assert.equal((await checkAccess({ uid: 'u1', matchId: 'M1', db, now: 11 })).allowed, true);
  assert.equal((await checkAccess({ uid: 'u1', matchId: 'M1', db, now: 10 + 168 * H })).allowed, false);
  assert.equal((await checkAccess({ uid: 'u2', matchId: 'M1', db, now: 11 })).allowed, false, 'another user gets nothing');
});

test('webhook: bad signature rejected; duplicate event id ignored; repeat under a new id adds no time', async () => {
  const db = fakeDb(); const rz = fakeRz();
  const o = await createOrder({ uid: 'u1', planId: 'ONE_DAY', db, rz, keyId: 'k', now: 0, internalId: 'P1' });
  const ev = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_9', order_id: o.orderId, amount: 29900, currency: 'INR' } } } };
  await assert.rejects(handleWebhook({ ...webhook(ev, 'e1'), signature: 'bad', db, rz, now: 5 }), (e) => e.code === 400);
  assert.equal((await handleWebhook({ ...webhook(ev, 'e1'), db, rz, now: 5 })).activated, true);
  assert.equal((await handleWebhook({ ...webhook(ev, 'e1'), db, rz, now: 6 })).reason, 'DUPLICATE');
  assert.equal((await handleWebhook({ ...webhook(ev, 'e2'), db, rz, now: 7 })).reason, 'ALREADY_ACTIVE');
  assert.equal(Object.keys(db.data.entitlements.u1).length, 1);
});
test('webhook: wrong amount is recorded, not activated; failed payment is recorded; unknown order is harmless', async () => {
  const db = fakeDb(); const rz = fakeRz();
  const o = await createOrder({ uid: 'u1', planId: 'ONE_DAY', db, rz, keyId: 'k', now: 0, internalId: 'P1' });
  const cap = (amount) => ({ event: 'payment.captured', payload: { payment: { entity: { id: 'p', order_id: o.orderId, amount, currency: 'INR' } } } });
  assert.equal((await handleWebhook({ ...webhook(cap(1), 'a'), db, rz, now: 1 })).reason, 'AMOUNT_MISMATCH');
  assert.equal(db.data.entitlements, undefined);
  assert.equal((await handleWebhook({ ...webhook({ event: 'payment.captured', payload: { payment: { entity: { id: 'p', order_id: 'order_none', amount: 1, currency: 'INR' } } } }, 'b'), db, rz, now: 2 })).reason, 'UNKNOWN_ORDER');
  assert.equal((await handleWebhook({ ...webhook({ event: 'payment.failed', payload: { payment: { entity: { id: 'p', order_id: o.orderId } } } }, 'c'), db, rz, now: 3 })).reason, 'FAILED_RECORDED');
  assert.equal(db.data.payments.P1.status, 'FAILED');
  assert.equal((await handleWebhook({ ...webhook({ event: 'order.paid', payload: {} }, 'd'), db, rz, now: 4 })).reason, 'IGNORED');
});
test('webhook: app closed mid-payment - the webhook alone activates the plan', async () => {
  const db = fakeDb(); const rz = fakeRz();
  const o = await createOrder({ uid: 'u1', planId: 'ONE_MONTH', db, rz, keyId: 'k', now: 0, internalId: 'P1' });
  const out = await handleWebhook({ ...webhook({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_5', order_id: o.orderId, amount: 149900, currency: 'INR' } } } }, 'e1'), db, rz, now: 50 });
  assert.equal(out.activated, true);
  assert.equal(db.data.entitlements.u1.ent_P1.expiresAtMs, 50 + 720 * H);
});

test('invoice: sequential numbers CS-<year>-<6 digits>, issued once, never changed', async () => {
  const db = fakeDb(); const rz = fakeRz();
  const now = Date.UTC(2026, 5, 1);
  await buy(db, rz, { internalId: 'P1', now });
  const rz2 = fakeRz({}, { prefix: 'b' });
  const o2 = await createOrder({ uid: 'u2', planId: 'ONE_WEEK', db, rz: rz2, keyId: 'rzp_test_x', now, internalId: 'P2' });
  await verifyPayment({ uid: 'u2', orderId: o2.orderId, paymentId: 'pay_2', signature: sign(o2.orderId, 'pay_2'), keySecret: KEY_SECRET, db, rz: rz2, now });
  assert.equal(db.data.invoices.P1.number, 'CS-2026-000001');
  assert.equal(db.data.invoices.P2.number, 'CS-2026-000002');
  const again = await issueInvoice({ internalId: 'P1', db, now: now + 999 });
  assert.equal(again.number, 'CS-2026-000001');
  assert.equal(db.data.counters.invoice2026, 2);
});
test('invoice: test payments are receipts, carry seller details, and assume no GSTIN or tax', async () => {
  const db = fakeDb(); const rz = fakeRz();
  await buy(db, rz);
  const inv = db.data.invoices.P1;
  assert.equal(inv.docType, 'RECEIPT');
  assert.equal(inv.testMode, true);
  assert.equal(inv.gstin, null);
  assert.equal(inv.taxPaise, 0);
  assert.equal(inv.totalPaise, 69900);
  assert.equal(inv.seller.brand, 'Cric Scores');
  assert.equal(inv.seller.legalName, 'A Siva Prasanth');
  assert.equal(inv.currency, 'INR');
});
test('invoice: a configured tax invoice is still only a receipt while payments are in Test Mode', async () => {
  const db = fakeDb({ config: { tax: { mode: 'TAX_INVOICE', gstin: '33AAAAA0000A1Z5', ratePercent: 18 } } }); const rz = fakeRz({ amount: 82482 });
  await buy(db, rz);
  assert.equal(db.data.invoices.P1.docType, 'RECEIPT');
  assert.equal(db.data.invoices.P1.taxPaise, 12582);
});
test('invoice: seller details come from config, not code', async () => {
  const db = fakeDb({ config: { seller: { address: 'New address', supportContact: 'help@example.com' } } }); const rz = fakeRz();
  await buy(db, rz);
  assert.equal(db.data.invoices.P1.seller.address, 'New address');
  assert.equal(db.data.invoices.P1.seller.legalName, 'A Siva Prasanth');
});

const bought = async (extra = {}) => { const db = adminDb(extra.seed); const rz = fakeRz(); await buy(db, rz, { now: 1000 }); return { db, rz }; };
test('refund request: needs the owner of the purchase, within the window, and only one at a time', async () => {
  const { db } = await bought();
  const ask = (o) => requestRefund({ uid: 'u1', internalId: 'P1', reason: 'CHANGE_OF_MIND', db, now: 1000 + H, refundId: 'R1', ...o });
  await assert.rejects(ask({ uid: 'u2' }), (e) => e.code === 403);
  await assert.rejects(ask({ reason: 'NOT_A_REASON' }), (e) => e.code === 422);
  await assert.rejects(ask({ now: 1000 + 50 * H }), (e) => e.code === 422);
  assert.equal((await ask({})).status, 'REQUESTED');
  await assert.rejects(ask({ refundId: 'R2' }), (e) => e.code === 409);
});
test('refund request: not allowed after the plan was used (ordinary reason) but allowed for a technical issue', async () => {
  const { db } = await bought();
  db.data.entitlements.u1.ent_P1.firstUsedAtMs = 1500;
  await assert.rejects(requestRefund({ uid: 'u1', internalId: 'P1', reason: 'CHANGE_OF_MIND', db, now: 2000, refundId: 'R1' }), (e) => e.code === 422);
  assert.equal((await requestRefund({ uid: 'u1', internalId: 'P1', reason: 'TECHNICAL_ISSUE', db, now: 2000, refundId: 'R2' })).eligibility, 'INDIVIDUAL_REVIEW');
});
test('refund review: only the owner; nothing is automatic; reject needs a reason', async () => {
  const { db, rz } = await bought();
  await requestRefund({ uid: 'u1', internalId: 'P1', reason: 'CHANGE_OF_MIND', db, now: 2000, refundId: 'R1' });
  await assert.rejects(reviewRefund({ reviewerUid: 'u1', refundId: 'R1', decision: 'APPROVE', db, rz, now: 3000 }), (e) => e.code === 403);
  assert.equal(rz.calls.refunds.length, 0, 'a normal user cannot reach the provider');
  assert.equal(db.data.refunds.R1.status, 'REQUESTED', 'stays waiting for the owner');
  await assert.rejects(reviewRefund({ reviewerUid: 'owner', refundId: 'R1', decision: 'REJECT', db, rz, now: 3000 }), (e) => e.code === 400);
  assert.equal((await reviewRefund({ reviewerUid: 'owner', refundId: 'R1', decision: 'REJECT', note: 'Plan was used', db, rz, now: 3000 })).status, 'REJECTED');
  assert.equal(db.data.entitlements.u1.ent_P1.revoked, false, 'a rejected refund does not revoke');
  await assert.rejects(reviewRefund({ reviewerUid: 'owner', refundId: 'R1', decision: 'APPROVE', db, rz, now: 4000 }), (e) => e.code === 409);
});
test('full refund: approve -> provider -> processed event revokes ONLY that purchase', async () => {
  const db = adminDb(); const rz = fakeRz();
  await buy(db, rz, { internalId: 'P1', now: 1000 });
  const rz2 = fakeRz({ amount: 29900 }, { prefix: 'b' });
  const o2 = await createOrder({ uid: 'u1', planId: 'ONE_DAY', db, rz: rz2, keyId: 'rzp_test_x', now: 1100, internalId: 'P2' });
  await verifyPayment({ uid: 'u1', orderId: o2.orderId, paymentId: 'pay_2', signature: sign(o2.orderId, 'pay_2'), keySecret: KEY_SECRET, db, rz: rz2, now: 1100 });
  await requestRefund({ uid: 'u1', internalId: 'P1', reason: 'WRONG_PLAN', db, now: 2000, refundId: 'R1' });
  const out = await reviewRefund({ reviewerUid: 'owner', refundId: 'R1', decision: 'APPROVE', db, rz, now: 3000 });
  assert.equal(out.status, 'PROCESSING');
  assert.deepEqual(rz.calls.refunds[0], { paymentId: 'pay_1', amountPaise: 69900, notes: { refundId: 'R1' } });
  assert.equal(db.data.entitlements.u1.ent_P1.revoked, false, 'not revoked until the provider confirms');
  const ev = { event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: 69900 } } } };
  assert.equal((await handleWebhook({ ...webhook(ev, 'r1'), db, rz, now: 4000 })).reason, 'REFUND_PROCESSED');
  assert.equal(db.data.refunds.R1.status, 'PROCESSED');
  assert.equal(db.data.entitlements.u1.ent_P1.revoked, true);
  assert.equal(db.data.payments.P1.status, 'REFUNDED');
  assert.equal(db.data.entitlements.u1.ent_P2.revoked, false, 'the other valid purchase is kept');
  assert.equal(db.data.invoices.P1.number, 'CS-1970-000001', 'the original invoice is preserved');
});
test('partial refund does not revoke; the cap blocks asking for more than is left', async () => {
  const { db, rz } = await bought();
  await requestRefund({ uid: 'u1', internalId: 'P1', reason: 'TECHNICAL_ISSUE', db, now: 2000, refundId: 'R1' });
  await assert.rejects(reviewRefund({ reviewerUid: 'owner', refundId: 'R1', decision: 'APPROVE', amountPaise: 69901, db, rz, now: 3000 }), (e) => e.code === 400);
  await reviewRefund({ reviewerUid: 'owner', refundId: 'R1', decision: 'APPROVE', amountPaise: 20000, db, rz, now: 3000 });
  const ev = { event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: 20000 } } } };
  await handleWebhook({ ...webhook(ev, 'r1'), db, rz, now: 4000 });
  assert.equal(db.data.payments.P1.refundedPaise, 20000);
  assert.equal(db.data.entitlements.u1.ent_P1.revoked, false);
  await requestRefund({ uid: 'u1', internalId: 'P1', reason: 'TECHNICAL_ISSUE', db, now: 5000, refundId: 'R2' });
  await assert.rejects(reviewRefund({ reviewerUid: 'owner', refundId: 'R2', decision: 'APPROVE', amountPaise: 49901, db, rz, now: 6000 }), (e) => e.code === 400);
  assert.equal((await reviewRefund({ reviewerUid: 'owner', refundId: 'R2', decision: 'APPROVE', amountPaise: 49900, db, rz, now: 6000 })).status, 'PROCESSING');
});
test('a failed provider refund does not revoke, and a provider error is recorded', async () => {
  const { db, rz } = await bought();
  await requestRefund({ uid: 'u1', internalId: 'P1', reason: 'DUPLICATE_PAYMENT', db, now: 2000, refundId: 'R1' });
  await reviewRefund({ reviewerUid: 'owner', refundId: 'R1', decision: 'APPROVE', db, rz, now: 3000 });
  await handleWebhook({ ...webhook({ event: 'refund.failed', payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: 69900 } } } }, 'f1'), db, rz, now: 4000 });
  assert.equal(db.data.refunds.R1.status, 'FAILED');
  assert.equal(db.data.entitlements.u1.ent_P1.revoked, false);
  const { db: db2 } = await bought();
  await requestRefund({ uid: 'u1', internalId: 'P1', reason: 'DUPLICATE_PAYMENT', db: db2, now: 2000, refundId: 'R1' });
  await assert.rejects(reviewRefund({ reviewerUid: 'owner', refundId: 'R1', decision: 'APPROVE', db: db2, rz: fakeRz({}, { refundFails: true }), now: 3000 }), (e) => e.code === 502);
  assert.equal(db2.data.refunds.R1.status, 'FAILED');
});
test('refund events: late "created" after "processed" does not move it backwards; dashboard refunds are picked up', async () => {
  const { db, rz } = await bought();
  const done = { event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_X', payment_id: 'pay_1', amount: 69900 } } } };
  await handleWebhook({ ...webhook(done, 'e1'), db, rz, now: 10 });
  assert.equal(db.data.refunds.rf_rfnd_X.source, 'DASHBOARD');
  assert.equal(db.data.refunds.rf_rfnd_X.status, 'PROCESSED');
  assert.equal(db.data.entitlements.u1.ent_P1.revoked, true);
  const late = { event: 'refund.created', payload: { refund: { entity: { id: 'rfnd_X', payment_id: 'pay_1', amount: 69900 } } } };
  assert.equal((await handleWebhook({ ...webhook(late, 'e2'), db, rz, now: 11 })).reason, 'OUT_OF_ORDER');
  assert.equal(db.data.refunds.rf_rfnd_X.status, 'PROCESSED');
});

test('plan list: five plans in order, final amounts, and only One Match needs a match', async () => {
  const q = await quotePlans({ db: fakeDb() });
  assert.deepEqual(q.map((p) => [p.planId, p.totalPaise]), [['ONE_MATCH', 9900], ['ONE_DAY', 29900], ['ONE_WEEK', 69900], ['ONE_MONTH', 149900], ['ONE_YEAR', 999900]]);
  assert.deepEqual(q.filter((p) => p.needsMatch).map((p) => p.planId), ['ONE_MATCH']);
  assert.ok(q.every((p) => p.currency === 'INR' && p.taxPaise === 0));
});
test('plan list: shows the backend price, and the tax when a tax invoice is configured', async () => {
  const q = await quotePlans({ db: fakeDb({ config: { broadcastPlans: { ONE_DAY: { pricePaise: 10000 } }, tax: { mode: 'TAX_INVOICE', gstin: 'G', ratePercent: 18 } } }) });
  const day = q.find((p) => p.planId === 'ONE_DAY');
  assert.deepEqual([day.basePaise, day.taxPaise, day.totalPaise], [10000, 1800, 11800]);
});
test('plan list: a bad backend price is an error, never a silent default', async () => {
  await assert.rejects(quotePlans({ db: fakeDb({ config: { broadcastPlans: { ONE_DAY: { pricePaise: -5 } } } }) }), /Invalid price/);
});
