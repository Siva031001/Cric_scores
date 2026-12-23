// Payment flow logic. Every outside thing (database, Razorpay client, clock,
// secrets) is passed in, so this runs the same in Cloud Functions and in tests.
// The SERVER decides amount, plan, match, validity and expiry. The app only
// sends choices; an Android "payment success" callback alone unlocks nothing.

const { resolvePlans, priceBreakdown, DEFAULT_TAX } = require('./plans');
const { timePlanExpiry, latestTimeExpiry, hasBroadcastAccess } = require('./entitlements');
const { verifyCheckoutSignature, verifyWebhookSignature } = require('./signature');
const { refundEligibility, approvedAmountOk, shouldRevoke } = require('./refunds');

const fail = (code, message) => Object.assign(new Error(message), { code });
const STALE_CLAIM_MS = 60 * 1000;
const OPEN_REFUND = ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'];

// Seller details are configuration (config/seller). Nothing here is assumed to be
// a tax registration; the owner confirms GST status before any tax invoice.
const DEFAULT_SELLER = {
  brand: 'Cric Scores', legalName: 'A Siva Prasanth', businessType: 'Individual',
  address: 'No.224 5th street North K.P.K Nagar, Kandhanchavadi, ch-96', supportContact: null, gstin: null,
};

async function loadConfig(db) {
  const [plansCfg, tax, seller] = await Promise.all([db.get('config/broadcastPlans'), db.get('config/tax'), db.get('config/seller')]);
  return { plans: resolvePlans(plansCfg || {}), tax: tax || DEFAULT_TAX, seller: { ...DEFAULT_SELLER, ...(seller || {}) } };
}

/** What the plan screen shows: every plan with the FINAL amount (tax included) the user would pay. */
async function quotePlans({ db }) {
  const cfg = await loadConfig(db);
  return Object.values(cfg.plans).map((plan) => {
    const b = priceBreakdown(plan, cfg.tax);
    return { planId: plan.id, name: plan.name, validityHours: plan.hours, basePaise: b.basePaise, taxPaise: b.taxPaise, totalPaise: b.totalPaise, currency: 'INR', taxMode: b.taxMode, needsMatch: plan.id === 'ONE_MATCH' };
  });
}

/** Step 1: the app asks to buy a plan. Returns the payable total and a Razorpay order. */
async function createOrder({ uid, planId, matchId, db, rz, keyId, now, internalId }) {
  if (!uid) throw fail(401, 'Sign in first');
  const cfg = await loadConfig(db);
  const plan = cfg.plans[planId];
  if (!plan) throw fail(400, 'Unknown plan');

  if (planId === 'ONE_MATCH') {
    if (!matchId) throw fail(400, 'Choose a match first');
    const match = await db.get(`matches/${matchId}`);
    if (!match) throw fail(404, 'Match not found');
    if (match.scorerId !== uid) throw fail(403, 'Only the scorer of this match can buy it');
    if (match.status === 'completed') throw fail(400, 'This match is already finished');
    const taken = await db.get(`oneMatchUse/${matchId}`);
    if (taken) throw fail(409, 'This match already has a One Match plan');
  }

  const price = priceBreakdown(plan, cfg.tax);
  const order = await rz.createOrder({ amountPaise: price.totalPaise, currency: 'INR', receipt: internalId });
  await db.update({
    [`payments/${internalId}`]: {
      uid, planId, matchId: matchId || null, orderId: order.id, status: 'PENDING', createdAtMs: now,
      testMode: String(keyId || '').startsWith('rzp_test_'),
      priceSnapshot: { ...price, planName: plan.name, validityHours: plan.hours, gstin: cfg.tax.gstin || null },
    },
    [`paymentsByOrder/${order.id}`]: internalId,
    [`paymentsByUser/${uid}/${internalId}`]: true,
  });
  return { internalId, orderId: order.id, amountPaise: price.totalPaise, currency: 'INR', keyId, planName: plan.name, taxPaise: price.taxPaise };
}

/** Next invoice number: CS-<year>-<6 digits>, from a counter that never repeats. */
async function nextInvoiceNumber(db, now) {
  const year = new Date(now + 5.5 * 3600 * 1000).getUTCFullYear(); // India time
  const res = await db.transaction(`counters/invoice${year}`, (n) => (n || 0) + 1);
  return `CS-${year}-${String(res.value).padStart(6, '0')}`;
}

/** Makes the receipt once per payment. A repeat call returns the existing one. */
async function issueInvoice({ internalId, db, now }) {
  const existing = await db.get(`invoices/${internalId}`);
  if (existing) return existing;
  const pay = await db.get(`payments/${internalId}`);
  const cfg = await loadConfig(db);
  const number = await nextInvoiceNumber(db, now);
  const s = pay.priceSnapshot;
  const taxInvoice = s.taxMode === 'TAX_INVOICE' && !!s.gstin && !pay.testMode;
  const invoice = {
    number, internalId, uid: pay.uid, issuedAtMs: now, currency: 'INR',
    // A test payment is never a tax invoice, whatever the tax settings are.
    docType: taxInvoice ? 'TAX_INVOICE' : 'RECEIPT', testMode: !!pay.testMode,
    planName: s.planName, planId: pay.planId, validityHours: s.validityHours, matchId: pay.matchId || null,
    basePaise: s.basePaise, taxPaise: s.taxPaise, totalPaise: s.totalPaise, gstin: s.gstin || null,
    orderId: pay.orderId, paymentId: pay.paymentId || null, paidAtMs: pay.activatedAtMs || now,
    seller: cfg.seller,
  };
  // The first writer wins: a repeat cannot replace or renumber an issued invoice.
  const res = await db.transaction(`invoices/${internalId}`, (cur) => (cur ? undefined : invoice));
  if (res.committed) await db.set(`invoicesByNumber/${number}`, internalId);
  return res.committed ? invoice : await db.get(`invoices/${internalId}`);
}

/**
 * Activates the plan exactly once. Safe from the app, the webhook and a retry.
 * The claim is an atomic PENDING -> ACTIVATING change; a second caller finds it taken.
 */
async function activatePayment({ internalId, paymentId, db, now }) {
  const claim = await db.transaction(`payments/${internalId}`, (p) => {
    if (!p) return undefined;
    const stale = p.status === 'ACTIVATING' && now - (p.activatingAtMs || 0) > STALE_CLAIM_MS;
    if (p.status !== 'PENDING' && !stale) return undefined;
    return { ...p, status: 'ACTIVATING', activatingAtMs: now };
  });
  const pay = await db.get(`payments/${internalId}`);
  if (!pay) throw fail(404, 'Payment not found');
  if (!claim.committed) {
    if (pay.status === 'ACTIVATED') return { activated: false, reason: 'ALREADY_ACTIVE', entitlementId: pay.entitlementId };
    throw fail(409, `Payment is ${pay.status}`);
  }

  const entitlementId = `ent_${internalId}`;
  const list = Object.values((await db.get(`entitlements/${pay.uid}`)) || {});
  const hours = pay.priceSnapshot.validityHours;
  const ent = pay.planId === 'ONE_MATCH'
    ? { id: entitlementId, type: 'ONE_MATCH', planId: pay.planId, matchId: pay.matchId, status: 'ACTIVE', revoked: false, purchasedAtMs: now, paymentInternalId: internalId }
    : { id: entitlementId, type: 'TIME', planId: pay.planId, status: 'ACTIVE', revoked: false, purchasedAtMs: now, paymentInternalId: internalId,
        expiresAtMs: timePlanExpiry({ nowMs: now, currentExpiryMs: latestTimeExpiry(list, now, entitlementId), hours }) };
  const updates = {
    [`entitlements/${pay.uid}/${entitlementId}`]: ent,
    [`payments/${internalId}/status`]: 'ACTIVATED',
    [`payments/${internalId}/paymentId`]: paymentId || pay.paymentId || null,
    [`payments/${internalId}/entitlementId`]: entitlementId,
    [`payments/${internalId}/activatedAtMs`]: now,
    [`payments/${internalId}/capturedPaise`]: pay.priceSnapshot.totalPaise,
  };
  if (paymentId) updates[`paymentsByRzPayment/${paymentId}`] = internalId;
  if (pay.planId === 'ONE_MATCH') updates[`oneMatchUse/${pay.matchId}`] = { uid: pay.uid, entitlementId };
  await db.update(updates);
  await issueInvoice({ internalId, db, now });
  return { activated: true, entitlementId, expiresAtMs: ent.expiresAtMs || null };
}

/** Step 2: the app reports a finished checkout. The signature and the payment itself are checked. */
async function verifyPayment({ uid, orderId, paymentId, signature, keySecret, db, rz, now }) {
  const internalId = await db.get(`paymentsByOrder/${orderId}`);
  if (!internalId) throw fail(404, 'Unknown order');
  const pay = await db.get(`payments/${internalId}`);
  if (!pay || pay.uid !== uid) throw fail(403, 'Not your payment');
  if (pay.status === 'ACTIVATED') return { activated: false, reason: 'ALREADY_ACTIVE', entitlementId: pay.entitlementId };
  if (!verifyCheckoutSignature({ orderId, paymentId, signature, keySecret })) throw fail(400, 'Payment signature is not valid');
  const remote = await rz.fetchPayment(paymentId);
  if (remote.order_id !== orderId) throw fail(400, 'Payment does not belong to this order');
  if (remote.status !== 'captured') throw fail(402, `Payment is ${remote.status}, not captured`);
  if (remote.amount !== pay.priceSnapshot.totalPaise || remote.currency !== 'INR') throw fail(400, 'Amount does not match');
  return activatePayment({ internalId, paymentId, db, now });
}

/** Total already refunded (processed) and still pending, summed from the refund records. */
async function refundTotals(db, internalId) {
  const ids = Object.keys((await db.get(`refundsByPayment/${internalId}`)) || {});
  let processed = 0, pending = 0;
  for (const id of ids) {
    const r = await db.get(`refunds/${id}`);
    if (!r) continue;
    if (r.status === 'PROCESSED') processed += r.amountPaise || 0;
    else if (r.status === 'APPROVED' || r.status === 'PROCESSING') pending += r.amountPaise || 0;
  }
  return { processed, pending };
}

/** Records a provider refund result, then revokes ONLY this purchase if it is now fully refunded. */
async function applyRefundResult({ internalId, refundId, status, db, now }) {
  await db.update({ [`refunds/${refundId}/status`]: status, [`refunds/${refundId}/updatedAtMs`]: now });
  const pay = await db.get(`payments/${internalId}`);
  const { processed } = await refundTotals(db, internalId);
  await db.update({ [`payments/${internalId}/refundedPaise`]: processed });
  if (shouldRevoke({ capturedPaise: pay.capturedPaise || pay.priceSnapshot.totalPaise, totalProcessedPaise: processed, status })) {
    if (pay.entitlementId) {
      await db.update({
        [`entitlements/${pay.uid}/${pay.entitlementId}/revoked`]: true,
        [`entitlements/${pay.uid}/${pay.entitlementId}/status`]: 'REFUNDED',
        [`payments/${internalId}/status`]: 'REFUNDED',
      });
    }
  }
}

/** Razorpay webhook: raw-body signature, de-duplicated by event id, tolerant of late or repeated delivery. */
async function handleWebhook({ rawBody, signature, webhookSecret, event, eventId, db, rz, now }) {
  if (!verifyWebhookSignature({ rawBody, signature, webhookSecret })) throw fail(400, 'Webhook signature is not valid');
  if (!eventId) throw fail(400, 'Missing event id');
  const first = await db.transaction(`webhookEvents/${eventId}`, (cur) => (cur ? undefined : { type: event.event, receivedAtMs: now }));
  if (!first.committed) return { handled: false, reason: 'DUPLICATE' };

  const p = event.payload?.payment?.entity;
  const rf = event.payload?.refund?.entity;

  if (event.event === 'payment.captured' && p) {
    const internalId = await db.get(`paymentsByOrder/${p.order_id}`);
    if (!internalId) return { handled: true, reason: 'UNKNOWN_ORDER' };
    const pay = await db.get(`payments/${internalId}`);
    if (!pay) return { handled: true, reason: 'UNKNOWN_ORDER' };
    if (p.amount !== pay.priceSnapshot.totalPaise || p.currency !== 'INR') {
      await db.update({ [`payments/${internalId}/mismatch`]: { amount: p.amount, currency: p.currency, atMs: now } });
      return { handled: true, reason: 'AMOUNT_MISMATCH' };
    }
    if (pay.status === 'ACTIVATED') return { handled: true, reason: 'ALREADY_ACTIVE' };
    return { handled: true, ...(await activatePayment({ internalId, paymentId: p.id, db, now })) };
  }
  if (event.event === 'payment.failed' && p) {
    const internalId = await db.get(`paymentsByOrder/${p.order_id}`);
    const pay = internalId && (await db.get(`payments/${internalId}`));
    if (pay && pay.status === 'PENDING') await db.update({ [`payments/${internalId}/status`]: 'FAILED', [`payments/${internalId}/failedAtMs`]: now });
    return { handled: true, reason: 'FAILED_RECORDED' };
  }
  if (rf && ['refund.created', 'refund.processed', 'refund.failed'].includes(event.event)) {
    const status = event.event === 'refund.processed' ? 'PROCESSED' : event.event === 'refund.failed' ? 'FAILED' : 'PROCESSING';
    const internalId = await db.get(`paymentsByRzPayment/${rf.payment_id}`);
    if (!internalId) return { handled: true, reason: 'UNKNOWN_PAYMENT' };
    // Our own refund is found by the provider id; a Dashboard-made refund gets a new record.
    let refundId = await db.get(`refundsByProvider/${rf.id}`);
    if (!refundId) {
      refundId = `rf_${rf.id}`;
      await db.update({
        [`refunds/${refundId}`]: { internalId, uid: (await db.get(`payments/${internalId}`)).uid, source: 'DASHBOARD', amountPaise: rf.amount, providerRefundId: rf.id, status, createdAtMs: now },
        [`refundsByProvider/${rf.id}`]: refundId,
        [`refundsByPayment/${internalId}/${refundId}`]: true,
      });
    }
    // Never move a finished refund backwards (events can arrive out of order).
    const cur = await db.get(`refunds/${refundId}/status`);
    if ((cur === 'PROCESSED' || cur === 'FAILED') && status === 'PROCESSING') return { handled: true, reason: 'OUT_OF_ORDER' };
    await applyRefundResult({ internalId, refundId, status, db, now });
    return { handled: true, reason: 'REFUND_' + status };
  }
  return { handled: true, reason: 'IGNORED' };
}

/** The user asks for a refund. This only creates a request for the owner to review. */
async function requestRefund({ uid, internalId, reason, notes, db, now, refundId }) {
  const pay = await db.get(`payments/${internalId}`);
  if (!pay || pay.uid !== uid) throw fail(403, 'Not your purchase');
  const open = Object.keys((await db.get(`refundsByPayment/${internalId}`)) || {});
  for (const id of open) {
    const r = await db.get(`refunds/${id}`);
    if (r && OPEN_REFUND.includes(r.status)) throw fail(409, 'A refund request is already open for this purchase');
  }
  const ent = pay.entitlementId ? await db.get(`entitlements/${uid}/${pay.entitlementId}`) : null;
  const totals = await refundTotals(db, internalId);
  const captured = pay.capturedPaise || (pay.status === 'ACTIVATED' ? pay.priceSnapshot.totalPaise : 0);
  const verdict = refundEligibility({
    purchase: { planId: pay.planId, purchasedAtMs: pay.activatedAtMs || pay.createdAtMs, expiresAtMs: ent?.expiresAtMs || null, capturedPaise: captured, refundedPaise: totals.processed, pendingRefundPaise: totals.pending },
    reason, nowMs: now, usedAtMs: ent?.firstUsedAtMs ?? null,
  });
  if (!verdict.eligible) throw fail(422, `Not eligible for a refund request (${verdict.code})`);
  const record = {
    internalId, uid, reason, notes: String(notes || '').slice(0, 500), status: 'REQUESTED', createdAtMs: now,
    originalPaise: captured, refundablePaise: verdict.refundablePaise, eligibility: verdict.code,
  };
  await db.update({ [`refunds/${refundId}`]: record, [`refundsByPayment/${internalId}/${refundId}`]: true, [`refundsByUser/${uid}/${refundId}`]: true });
  return { refundId, status: 'REQUESTED', eligibility: verdict.code };
}

/** The owner approves or rejects. Approval sends the refund to Razorpay; nothing is automatic. */
async function reviewRefund({ reviewerUid, refundId, decision, amountPaise, note, db, rz, now }) {
  if (!reviewerUid || (await db.get(`admins/${reviewerUid}`)) !== true) throw fail(403, 'Only the owner can review refunds');
  const r = await db.get(`refunds/${refundId}`);
  if (!r) throw fail(404, 'Refund request not found');
  if (!['REQUESTED', 'UNDER_REVIEW'].includes(r.status)) throw fail(409, `Request is already ${r.status}`);
  if (decision === 'REJECT') {
    if (!String(note || '').trim()) throw fail(400, 'Give a reason for rejecting');
    await db.update({ [`refunds/${refundId}/status`]: 'REJECTED', [`refunds/${refundId}/reviewNote`]: String(note).slice(0, 500), [`refunds/${refundId}/reviewedBy`]: reviewerUid, [`refunds/${refundId}/updatedAtMs`]: now });
    return { status: 'REJECTED' };
  }
  if (decision !== 'APPROVE') throw fail(400, 'Decision must be APPROVE or REJECT');
  const pay = await db.get(`payments/${r.internalId}`);
  const totals = await refundTotals(db, r.internalId);
  const captured = pay.capturedPaise || pay.priceSnapshot.totalPaise;
  const amount = amountPaise ?? r.refundablePaise;
  if (!approvedAmountOk({ capturedPaise: captured, refundedPaise: totals.processed, pendingRefundPaise: totals.pending, amountPaise: amount })) {
    throw fail(400, 'Amount is more than what can still be refunded');
  }
  await db.update({ [`refunds/${refundId}/status`]: 'APPROVED', [`refunds/${refundId}/amountPaise`]: amount, [`refunds/${refundId}/reviewedBy`]: reviewerUid, [`refunds/${refundId}/reviewNote`]: String(note || '').slice(0, 500) });
  try {
    const out = await rz.refund(pay.paymentId, { amountPaise: amount, notes: { refundId } });
    await db.update({ [`refunds/${refundId}/status`]: 'PROCESSING', [`refunds/${refundId}/providerRefundId`]: out.id, [`refundsByProvider/${out.id}`]: refundId, [`refunds/${refundId}/updatedAtMs`]: now });
    return { status: 'PROCESSING', providerRefundId: out.id };
  } catch (e) {
    await db.update({ [`refunds/${refundId}/status`]: 'FAILED', [`refunds/${refundId}/error`]: String(e.message || e).slice(0, 200), [`refunds/${refundId}/updatedAtMs`]: now });
    throw fail(502, 'Razorpay did not accept the refund');
  }
}

/** Is this user allowed production broadcast for this match right now? Checked on the server. */
async function checkAccess({ uid, matchId, db, now }) {
  const ents = Object.values((await db.get(`entitlements/${uid}`)) || {});
  const match = matchId ? await db.get(`matches/${matchId}`) : null;
  return hasBroadcastAccess({ entitlements: ents, matchId, matchStatus: match?.status, nowMs: now });
}

module.exports = {
  DEFAULT_SELLER, loadConfig, quotePlans, createOrder, issueInvoice, activatePayment, verifyPayment, handleWebhook,
  requestRefund, reviewRefund, checkAccess, applyRefundResult, refundTotals, fail,
};
