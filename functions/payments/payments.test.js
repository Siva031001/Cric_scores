// Run with:  node --test functions/payments/
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { resolvePlans, DEFAULT_PLANS, priceBreakdown, DEFAULT_TAX } = require('./plans');
const { timePlanExpiry, hasBroadcastAccess, latestTimeExpiry, activeSummary } = require('./entitlements');
const { verifyCheckoutSignature, verifyWebhookSignature } = require('./signature');
const { refundEligibility, approvedAmountOk, shouldRevoke } = require('./refunds');
const H = 3600000, D = 24 * H;

test('approved launch prices, in paise', () => {
  assert.deepEqual(Object.fromEntries(Object.values(DEFAULT_PLANS).map((p) => [p.id, p.pricePaise])),
    { ONE_MATCH: 9900, ONE_DAY: 29900, ONE_WEEK: 69900, ONE_MONTH: 149900, ONE_YEAR: 999900 });
});
test('approved validity hours', () => {
  assert.deepEqual(Object.fromEntries(Object.values(DEFAULT_PLANS).map((p) => [p.id, p.hours])),
    { ONE_MATCH: null, ONE_DAY: 24, ONE_WEEK: 168, ONE_MONTH: 720, ONE_YEAR: 8760 });
});
test('owner-set prices apply; bad prices are rejected, not replaced', () => {
  assert.equal(resolvePlans({ ONE_WEEK: { pricePaise: 80000 } }).ONE_WEEK.pricePaise, 80000);
  assert.equal(resolvePlans(null).ONE_YEAR.pricePaise, 999900);
  for (const bad of [12.5, -1, 0, 1e9, '500', null]) assert.throws(() => resolvePlans({ ONE_DAY: { pricePaise: bad } }), /Invalid price/);
});
test('no tax is added unless a tax invoice is configured', () => {
  assert.equal(priceBreakdown(DEFAULT_PLANS.ONE_WEEK, DEFAULT_TAX).totalPaise, 69900);
  assert.equal(priceBreakdown(DEFAULT_PLANS.ONE_WEEK, { mode: 'RECEIPT', ratePercent: 18 }).taxPaise, 0);
  const g = priceBreakdown(DEFAULT_PLANS.ONE_WEEK, { mode: 'TAX_INVOICE', gstin: 'X', ratePercent: 18 });
  assert.deepEqual([g.taxPaise, g.totalPaise], [12582, 82482]);
});

test('a new time plan starts after the current expiry (4 days left + 7 days = 11)', () => {
  const now = 100 * D;
  assert.equal(timePlanExpiry({ nowMs: now, currentExpiryMs: now + 4 * D, hours: 168 }), now + 11 * D);
  assert.equal(timePlanExpiry({ nowMs: now, currentExpiryMs: now - 1, hours: 24 }), now + D);
  assert.equal(timePlanExpiry({ nowMs: now, currentExpiryMs: null, hours: 24 }), now + D);
  assert.throws(() => timePlanExpiry({ nowMs: now, hours: 0 }));
});
test('time plan covers any match while valid, then stops', () => {
  const ent = [{ id: 'a', type: 'TIME', status: 'ACTIVE', expiresAtMs: 10 * D }];
  assert.equal(hasBroadcastAccess({ entitlements: ent, matchId: 'M', matchStatus: 'live', nowMs: 5 * D }).reason, 'TIME_PLAN');
  assert.equal(hasBroadcastAccess({ entitlements: ent, matchId: 'M', matchStatus: 'live', nowMs: 10 * D }).allowed, false, 'expiry instant is not valid');
});
test('revoked or refunded plans give no access', () => {
  assert.equal(hasBroadcastAccess({ entitlements: [{ type: 'TIME', status: 'ACTIVE', revoked: true, expiresAtMs: 99 * D }], matchId: 'M', nowMs: 1 }).allowed, false);
  assert.equal(hasBroadcastAccess({ entitlements: [{ type: 'TIME', status: 'REFUNDED', expiresAtMs: 99 * D }], matchId: 'M', nowMs: 1 }).allowed, false);
});
test('One Match: own match only, survives a pause, ends when finalized', () => {
  const ent = [{ id: 'o', type: 'ONE_MATCH', status: 'ACTIVE', matchId: 'M1' }];
  const at = (matchId, matchStatus) => hasBroadcastAccess({ entitlements: ent, matchId, matchStatus, nowMs: 0 });
  assert.equal(at('M1', 'live').allowed, true);
  assert.equal(at('M1', 'paused').allowed, true);
  assert.equal(at('M1', 'scheduled').allowed, true, 'postponed match keeps access');
  assert.equal(at('M1', 'completed').reason, 'ONE_MATCH_FINALIZED');
  assert.equal(at('M2', 'live').allowed, false);
  assert.equal(hasBroadcastAccess({ entitlements: ent, matchId: null, nowMs: 0 }).reason, 'NO_MATCH');
});
test('a valid time plan means a One Match purchase is not needed', () => {
  const ent = [{ id: 't', type: 'TIME', status: 'ACTIVE', expiresAtMs: 9 * D }];
  assert.equal(hasBroadcastAccess({ entitlements: ent, matchId: 'ANY', matchStatus: 'live', nowMs: 1 }).allowed, true);
});
test('latest expiry skips expired, revoked and the excluded record; summary shows remaining time', () => {
  const ent = [
    { id: 'a', type: 'TIME', status: 'ACTIVE', expiresAtMs: 5 * D },
    { id: 'b', type: 'TIME', status: 'ACTIVE', revoked: true, expiresAtMs: 9 * D },
    { id: 'c', type: 'TIME', status: 'ACTIVE', expiresAtMs: 2 * D },
    { id: 'd', type: 'TIME', status: 'ACTIVE', expiresAtMs: 7 * D },
  ];
  assert.equal(latestTimeExpiry(ent, 3 * D), 7 * D);
  assert.equal(latestTimeExpiry(ent, 3 * D, 'd'), 5 * D);
  assert.equal(activeSummary(ent, 3 * D).remainingMs, 4 * D);
});

test('checkout signature: right one accepted, tampering rejected', () => {
  const secret = 's3cret';
  const sig = crypto.createHmac('sha256', secret).update('order_1|pay_1').digest('hex');
  assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: sig, keySecret: secret }), true);
  for (const o of [{ orderId: 'order_2' }, { paymentId: 'pay_2' }, { signature: 'bad' }, { keySecret: '' }, { signature: undefined }]) {
    assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: sig, keySecret: secret, ...o }), false);
  }
});
test('webhook signature is checked on the exact raw body', () => {
  const raw = '{"event":"payment.captured"}';
  const sig = crypto.createHmac('sha256', 'wh').update(raw).digest('hex');
  assert.equal(verifyWebhookSignature({ rawBody: raw, signature: sig, webhookSecret: 'wh' }), true);
  assert.equal(verifyWebhookSignature({ rawBody: Buffer.from(raw), signature: sig, webhookSecret: 'wh' }), true);
  assert.equal(verifyWebhookSignature({ rawBody: raw + ' ', signature: sig, webhookSecret: 'wh' }), false);
  assert.equal(verifyWebhookSignature({ rawBody: raw, signature: sig, webhookSecret: 'other' }), false);
  assert.equal(verifyWebhookSignature({ rawBody: '', signature: sig, webhookSecret: 'wh' }), false);
});

const P = (o) => ({ planId: 'ONE_WEEK', purchasedAtMs: 0, expiresAtMs: 7 * D, capturedPaise: 69900, ...o });
test('refunds: duplicate payment and activation failure are full claims at any time', () => {
  assert.equal(refundEligibility({ purchase: P(), reason: 'DUPLICATE_PAYMENT', nowMs: 30 * D }).code, 'FULL_CLAIM');
  assert.equal(refundEligibility({ purchase: P(), reason: 'ACTIVATION_FAILED', nowMs: 30 * D }).refundablePaise, 69900);
});
test('refunds: technical problems go to individual review', () => {
  assert.equal(refundEligibility({ purchase: P(), reason: 'TECHNICAL_ISSUE', nowMs: 3 * D, usedAtMs: 1 }).code, 'INDIVIDUAL_REVIEW');
});
test('refunds: unused time plan within 48 hours; closed after', () => {
  assert.equal(refundEligibility({ purchase: P(), reason: 'CHANGE_OF_MIND', nowMs: 47 * H }).eligible, true);
  assert.equal(refundEligibility({ purchase: P(), reason: 'WRONG_PLAN', nowMs: 49 * H }).code, 'WINDOW_CLOSED');
  assert.equal(refundEligibility({ purchase: P(), reason: 'CHANGE_OF_MIND', nowMs: 10 * H, usedAtMs: 5 * H }).code, 'ALREADY_USED');
});
test('refunds: One Day needs 24 hours and an unexpired plan', () => {
  const p = P({ planId: 'ONE_DAY', expiresAtMs: 24 * H });
  assert.equal(refundEligibility({ purchase: p, reason: 'CHANGE_OF_MIND', nowMs: 23 * H }).eligible, true);
  assert.equal(refundEligibility({ purchase: p, reason: 'CHANGE_OF_MIND', nowMs: 25 * H }).code, 'WINDOW_CLOSED');
  assert.equal(refundEligibility({ purchase: P({ planId: 'ONE_DAY', expiresAtMs: 5 * H }), reason: 'CHANGE_OF_MIND', nowMs: 6 * H }).code, 'EXPIRED');
});
test('refunds: One Match only before broadcast usage', () => {
  const p = P({ planId: 'ONE_MATCH', expiresAtMs: null });
  assert.equal(refundEligibility({ purchase: p, reason: 'CHANGE_OF_MIND', nowMs: H }).eligible, true);
  assert.equal(refundEligibility({ purchase: p, reason: 'CHANGE_OF_MIND', nowMs: H, usedAtMs: 1 }).code, 'ALREADY_USED');
});
test('refunds: never more than captured less earlier and pending refunds', () => {
  assert.equal(refundEligibility({ purchase: P({ refundedPaise: 69900 }), reason: 'DUPLICATE_PAYMENT', nowMs: 1 }).code, 'NOTHING_REFUNDABLE');
  assert.equal(refundEligibility({ purchase: P({ refundedPaise: 10000, pendingRefundPaise: 9900 }), reason: 'DUPLICATE_PAYMENT', nowMs: 1 }).refundablePaise, 50000);
  assert.equal(refundEligibility({ purchase: P({ capturedPaise: 0 }), reason: 'DUPLICATE_PAYMENT', nowMs: 1 }).code, 'NOT_CAPTURED');
  assert.equal(refundEligibility({ purchase: P(), reason: 'MADE_UP', nowMs: 1 }).code, 'BAD_REASON');
  assert.equal(approvedAmountOk({ capturedPaise: 100, refundedPaise: 30, pendingRefundPaise: 20, amountPaise: 50 }), true);
  assert.equal(approvedAmountOk({ capturedPaise: 100, refundedPaise: 30, pendingRefundPaise: 20, amountPaise: 51 }), false);
  assert.equal(approvedAmountOk({ capturedPaise: 100, amountPaise: 0 }), false);
  assert.equal(approvedAmountOk({ capturedPaise: 100, amountPaise: 1.5 }), false);
});
test('only a fully refunded, processed refund revokes access', () => {
  assert.equal(shouldRevoke({ capturedPaise: 100, totalProcessedPaise: 100, status: 'PROCESSED' }), true);
  assert.equal(shouldRevoke({ capturedPaise: 100, totalProcessedPaise: 40, status: 'PROCESSED' }), false);
  assert.equal(shouldRevoke({ capturedPaise: 100, totalProcessedPaise: 100, status: 'PROCESSING' }), false);
  assert.equal(shouldRevoke({ capturedPaise: 100, totalProcessedPaise: 100, status: 'FAILED' }), false);
});
