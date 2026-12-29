// Payment business logic. Everything outside the app (database, Razorpay,
// clock, secrets) is passed in as `deps`, so it can be tested without any network.
//
// deps = { store, rzp, secrets: { keyId, keySecret, webhookSecret }, now: () => ms }
// store = { get(path), set(path, v), update(path, obj), transaction(path, fn) }
const { getPlan, listPlans, computeWindow } = require('./plans');
const L = require('./logic');
const R = require('./reports');
const { INDIAN_STATES } = require('./states');

class PayError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message) => { throw new PayError(code, message); };

const requireUid = (uid) => { if (!uid) fail('unauthenticated', 'Please sign in first.'); };

// ── Plans ───────────────────────────────────────────────────
const getPlans = () => listPlans().map((p) => ({
  id: p.id, name: p.name, amount: p.amount, currency: p.currency, hours: p.hours, scope: p.scope,
}));

// ── Create order ────────────────────────────────────────────
const OPEN_ORDER_MS = 20 * 60 * 1000;
const RAZORPAY_TIMEOUT_MS = 20 * 1000;

// Razorpay calls have no timeout of their own. Without this a slow call hangs until the
// whole function times out and the app sees DEADLINE_EXCEEDED.
const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new PayError('deadline-exceeded', 'Payment service is slow. Please try again.')), ms);
  promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

// The checks every purchase must pass before money is taken, whoever takes it.
const checkPlanAndMatch = async (deps, uid, planId, matchId) => {
  const { store, now } = deps;
  const plan = getPlan(planId);
  if (!plan) fail('invalid-argument', 'Unknown plan.');

  if (plan.scope === 'match') {
    if (!matchId || typeof matchId !== 'string') fail('invalid-argument', 'Select the match for the One Match plan.');
    const match = await store.get(`matches/${matchId}`);
    if (!match) fail('not-found', 'Match not found.');
    if (match.scorerId !== uid) fail('permission-denied', 'You can only buy a pass for a match you score.');
    if (match.status === 'completed') fail('failed-precondition', 'This match is already completed.');
    const summary = await store.get(`entitlementSummary/${uid}`);
    if (L.hasAccess({ matches: summary && summary.matches }, matchId, now())) fail('already-exists', 'This match is already covered by your plan.');
  }
  return plan;
};

// externalTransactionToken is present only when the buyer picked Razorpay on Google Play's
// choice screen. Google must then be told about the sale, including the buyer's state.
const createOrder = async (deps, uid, { planId, matchId, externalTransactionToken, billingState } = {}) => {
  requireUid(uid);
  const { store, rzp, secrets, now } = deps;
  const external = externalTransactionToken !== undefined && externalTransactionToken !== null;
  if (external) {
    if (typeof externalTransactionToken !== 'string' || !externalTransactionToken || externalTransactionToken.length > 4096) fail('invalid-argument', 'Invalid Google Play token.');
    if (!INDIAN_STATES.includes(billingState)) fail('invalid-argument', 'Select your state.');
  }
  const plan = await checkPlanAndMatch(deps, uid, planId, matchId);

  // A retry (or a double tap) must not create a second order. If this user already has an
  // unpaid order for the same plan and match from the last 20 minutes, hand that one back.
  const slot = `openOrders/${uid}/${plan.id}_${plan.scope === 'match' ? matchId : 'all'}`;
  // A Google Play choice token belongs to one purchase, so those orders are never reused.
  const openId = external ? null : await store.get(slot);
  if (openId) {
    const prev = await store.get(`payments/${openId}`);
    if (prev && prev.status === 'created' && now() - prev.createdAt < OPEN_ORDER_MS) {
      return { orderId: prev.orderId, amount: prev.amount, currency: prev.currency, keyId: secrets.keyId, planName: prev.planName, reused: true };
    }
  }

  const order = await withTimeout(rzp.orders.create({
    amount: plan.amount, currency: plan.currency,
    receipt: `cs_${uid.slice(-10)}_${now()}`.slice(0, 40),
    notes: { uid, planId: plan.id, matchId: matchId || '' },
  }), RAZORPAY_TIMEOUT_MS);
  await store.set(`payments/${order.id}`, {
    orderId: order.id, uid, planId: plan.id, planName: plan.name, scope: plan.scope,
    matchId: plan.scope === 'match' ? matchId : null,
    amount: plan.amount, currency: plan.currency, status: 'created', createdAt: now(),
    ...(external ? { externalTransactionToken, billingState } : {}),
  });
  await store.set(`userPayments/${uid}/${order.id}`, true);
  if (!external) await store.set(slot, order.id);
  return { orderId: order.id, amount: plan.amount, currency: plan.currency, keyId: secrets.keyId, planName: plan.name };
};

// ── Activate (idempotent) ───────────────────────────────────
// Safe to call any number of times, from the app, the webhook and the
// reconciler at once: only the call that flips status to "paid" does the work.
// `paid` is the Razorpay payment, or { id: <Google order id>, method } for a Google Play purchase.
const activate = async (deps, orderId, paid) => {
  const { store, now } = deps;
  const t = now();
  let flipped = false;
  const res = await store.transaction(`payments/${orderId}`, (cur) => {
    flipped = false;
    if (!cur) return cur; // first run may see null: let the database retry, do not abort
    if (cur.status === 'paid' || cur.status === 'refunded' || cur.status === 'partially_refunded') return undefined;
    flipped = true;
    const ref = cur.provider === 'google' ? { googleOrderId: paid.id } : { razorpayPaymentId: paid.id };
    return { ...cur, status: 'paid', paidAt: t, method: paid.method || null, ...ref };
  });
  const payment = res.value;
  if (!payment) fail('not-found', 'Payment record not found.');
  if (!flipped) return { payment, alreadyActive: true };

  if (payment.provider !== 'google') {
    await store.set(`paymentsByRzpId/${paid.id}`, orderId);
    const seqRes = await store.transaction('counters/invoice', (c) => (c || 0) + 1);
    const number = L.invoiceNumber(t, seqRes.value);
    await store.set(`invoices/${orderId}`, {
      number, orderId, uid: payment.uid, planName: payment.planName, matchId: payment.matchId || null,
      amount: payment.amount, currency: payment.currency, tax: 0, issuedAt: t,
      razorpayPaymentId: paid.id, method: paid.method || null,
    });
  }
  if (payment.externalTransactionToken) await R.queueSale(store, payment, t);
  const w = computeWindow(getPlan(payment.planId), t);
  await store.set(`entitlements/${payment.uid}/${orderId}`, {
    orderId, planId: payment.planId, planName: payment.planName, scope: payment.scope, matchId: payment.matchId || null,
    status: 'active', activatedAt: w.activatedAt, expiresAt: w.expiresAt, amount: payment.amount, currency: payment.currency,
  });
  await rebuildSummary(deps, payment.uid);
  return { payment: { ...payment }, alreadyActive: false };
};

const rebuildSummary = async (deps, uid) => {
  const ents = await deps.store.get(`entitlements/${uid}`);
  await deps.store.set(`entitlementSummary/${uid}`, L.buildSummary(ents, deps.now()));
};

// ── Verify (called by the app after checkout) ───────────────
const verifyPayment = async (deps, uid, { orderId, paymentId, signature } = {}) => {
  requireUid(uid);
  const { store, rzp, secrets } = deps;
  if (!orderId || !paymentId || !signature) fail('invalid-argument', 'Missing payment details.');
  const payment = await store.get(`payments/${orderId}`);
  if (!payment) fail('not-found', 'Payment record not found.');
  if (payment.uid !== uid) fail('permission-denied', 'This payment belongs to another account.');
  if (payment.status === 'paid') return { status: 'paid', alreadyActive: true };

  if (!L.verifyCheckoutSignature(secrets.keySecret, orderId, paymentId, signature)) {
    await store.update(`payments/${orderId}`, { lastError: 'bad_signature', lastErrorAt: deps.now() });
    fail('permission-denied', 'Payment signature is not valid.');
  }
  let p = await rzp.payments.fetch(paymentId);
  if (p.order_id !== orderId) fail('permission-denied', 'Payment does not belong to this order.');
  if (p.amount !== payment.amount || p.currency !== payment.currency) fail('permission-denied', 'Payment amount does not match the plan price.');
  if (p.status === 'authorized') p = await rzp.payments.capture(paymentId, payment.amount, payment.currency);
  if (p.status === 'failed') {
    await store.update(`payments/${orderId}`, { status: 'failed', failedAt: deps.now() });
    fail('failed-precondition', 'The payment failed. You have not been charged.');
  }
  if (p.status !== 'captured') {
    await store.update(`payments/${orderId}`, { status: 'pending' });
    return { status: 'pending' };
  }
  const r = await activate(deps, orderId, p);
  return { status: 'paid', alreadyActive: r.alreadyActive };
};

// ── Webhook ─────────────────────────────────────────────────
const handleWebhook = async (deps, { rawBody, signature, eventId }) => {
  const { store, secrets, now } = deps;
  if (!L.verifyWebhookSignature(secrets.webhookSecret, rawBody, signature)) return { http: 400, body: 'bad signature' };
  let evt;
  try { evt = JSON.parse(rawBody.toString('utf8')); } catch { return { http: 400, body: 'bad body' }; }
  if (eventId) {
    const dup = await store.transaction(`webhookEvents/${eventId}`, (c) => (c ? undefined : { event: evt.event, at: now() }));
    if (!dup.committed) return { http: 200, body: 'duplicate' };
  }
  try {
    const payEntity = evt.payload && evt.payload.payment && evt.payload.payment.entity;
    const refEntity = evt.payload && evt.payload.refund && evt.payload.refund.entity;

    if (evt.event === 'payment.captured' && payEntity) {
      const rec = await store.get(`payments/${payEntity.order_id}`);
      if (rec && rec.amount === payEntity.amount && rec.currency === payEntity.currency) await activate(deps, payEntity.order_id, payEntity);
    } else if (evt.event === 'payment.failed' && payEntity) {
      const rec = await store.get(`payments/${payEntity.order_id}`);
      if (rec && rec.status !== 'paid') await store.update(`payments/${payEntity.order_id}`, { status: 'failed', failedAt: now() });
    } else if (refEntity && /^refund\.(created|processed|failed)$/.test(evt.event)) {
      await applyRefundEvent(deps, evt.event, refEntity);
    }
  } catch (e) {
    // Forget the event so that Razorpay's retry is processed instead of being ignored as a duplicate.
    if (eventId) await store.set(`webhookEvents/${eventId}`, null);
    throw e;
  }
  return { http: 200, body: 'ok' };
};

const applyRefundEvent = async (deps, event, ref) => {
  const { store, now } = deps;
  const orderId = await store.get(`paymentsByRzpId/${ref.payment_id}`);
  if (!orderId) return; // not one of ours
  let refundId = await store.get(`refundsByRzpId/${ref.id}`);
  if (!refundId) { // e.g. refund started from the Razorpay Dashboard
    refundId = `rf_${ref.id}`;
    const pay = await store.get(`payments/${orderId}`);
    await store.set(`refunds/${refundId}`, {
      refundId, orderId, uid: pay.uid, razorpayPaymentId: ref.payment_id, razorpayRefundId: ref.id,
      originalAmount: pay.amount, requestedAmount: ref.amount, approvedAmount: ref.amount, reason: 'dashboard',
      adminStatus: 'approved', status: 'processing', requestedAt: now(), source: 'dashboard',
    });
    await store.set(`refundsByRzpId/${ref.id}`, refundId);
    await store.set(`userRefunds/${pay.uid}/${refundId}`, true);
  }
  const status = event === 'refund.processed' ? 'processed' : event === 'refund.failed' ? 'failed' : 'processing';
  if (status === 'processed') {
    const pay = await store.get(`payments/${orderId}`);
    if (pay.externalTransactionToken) await R.queueRefund(store, pay, ref.id, ref.amount, now());
  }
  await store.transaction(`refunds/${refundId}`, (cur) => {
    if (!cur) return cur;
    if (cur.status === 'processed') return undefined; // never go backwards
    return { ...cur, status, refundedAmount: status === 'processed' ? ref.amount : 0, bankReference: (ref.acquirer_data && ref.acquirer_data.arn) || cur.bankReference || null, processedAt: status === 'processed' ? now() : cur.processedAt || null };
  });
  await recomputePaymentRefunds(deps, orderId);
};

// Sums processed refunds and reserved (in-flight) refunds for one payment,
// then revokes access only when the payment is fully refunded.
const recomputePaymentRefunds = async (deps, orderId) => {
  const { store } = deps;
  const pay = await store.get(`payments/${orderId}`);
  const all = (await store.get('refunds')) || {};
  let refunded = 0; let reserved = 0;
  Object.values(all).filter((r) => r.orderId === orderId).forEach((r) => {
    if (r.status === 'processed') refunded += r.refundedAmount || r.approvedAmount || 0;
    else if (r.status === 'processing' || r.status === 'approved') reserved += r.approvedAmount || 0;
  });
  const full = refunded >= pay.amount;
  await store.update(`payments/${orderId}`, {
    refundedAmount: refunded, refundReserved: reserved,
    status: full ? 'refunded' : refunded > 0 ? 'partially_refunded' : pay.status,
  });
  if (full) {
    await store.update(`entitlements/${pay.uid}/${orderId}`, { status: 'refunded', revokedAt: deps.now() });
    await rebuildSummary(deps, pay.uid);
  }
};

// ── Purchases, invoice ──────────────────────────────────────
const getMyPurchases = async (deps, uid) => {
  requireUid(uid);
  const { store, now } = deps;
  const ids = Object.keys((await store.get(`userPayments/${uid}`)) || {});
  const ents = (await store.get(`entitlements/${uid}`)) || {};
  const refundIds = Object.keys((await store.get(`userRefunds/${uid}`)) || {});
  const refunds = (await Promise.all(refundIds.map((r) => store.get(`refunds/${r}`)))).filter(Boolean);
  const purchases = [];
  for (const id of ids) {
    const rec = await store.get(`payments/${id}`);
    if (!rec) continue;
    const { externalTransactionToken, billingState, purchaseToken, ...p } = rec; // server-only fields
    const inv = await store.get(`invoices/${id}`);
    const e = ents[id];
    purchases.push({
      ...p,
      entitlementStatus: p.status === 'paid' || p.status === 'partially_refunded' || p.status === 'refunded' ? L.entitlementStatus(e, now()) : p.status === 'created' || p.status === 'pending' ? 'pending' : 'none',
      activatedAt: e ? e.activatedAt : null, expiresAt: e ? e.expiresAt : null,
      invoiceNumber: inv ? inv.number : null,
      refundable: L.refundable(p),
    });
  }
  purchases.sort((a, b) => b.createdAt - a.createdAt);
  return { purchases, refunds: refunds.sort((a, b) => b.requestedAt - a.requestedAt) };
};

const getInvoice = async (deps, uid, orderId) => {
  requireUid(uid);
  const { store } = deps;
  const inv = await store.get(`invoices/${orderId}`);
  if (!inv) fail('not-found', 'No invoice for this purchase yet.');
  if (inv.uid !== uid) fail('permission-denied', 'Not your invoice.');
  const seller = (await store.get('config/invoiceSeller')) || null;
  const profile = (await store.get(`users/${uid}/profile`)) || {};
  const sellerVerified = !!(seller && seller.legalName && seller.address && seller.supportEmail);
  return {
    invoice: inv, seller: sellerVerified ? seller : null, sellerVerified,
    customerName: profile.name || null, customerMobile: uid.startsWith('phone_') ? uid.slice(6) : null,
    // Never invent tax details: GST is only shown when the owner has configured it.
    gstin: sellerVerified && seller.gstin ? seller.gstin : null,
  };
};

// ── Access check ────────────────────────────────────────────
const checkAccess = async (deps, uid, matchId) => {
  requireUid(uid);
  const summary = await deps.store.get(`entitlementSummary/${uid}`);
  const t = deps.now();
  return { allowed: L.hasAccess(summary, matchId, t), activeUntil: summary ? summary.activeUntil || 0 : 0 };
};

// ── Refund request and admin review ─────────────────────────
const requestRefund = async (deps, uid, { orderId, reason, comments } = {}) => {
  requireUid(uid);
  const { store, now } = deps;
  if (!L.REFUND_REASONS.includes(reason)) fail('invalid-argument', 'Choose a refund reason.');
  const pay = await store.get(`payments/${orderId}`);
  if (!pay || pay.uid !== uid) fail('not-found', 'Purchase not found.');
  const all = (await store.get('refunds')) || {};
  const open = Object.values(all).some((r) => r.orderId === orderId && ['requested', 'under_review', 'approved', 'processing'].includes(r.status));
  const el = L.refundEligibility(pay, now(), open);
  if (!el.ok) fail('failed-precondition', el.reason);
  const refundId = `rf_${orderId}_${now()}`;
  await store.set(`refunds/${refundId}`, {
    refundId, orderId, uid, razorpayPaymentId: pay.razorpayPaymentId || null, originalAmount: pay.amount, currency: pay.currency,
    requestedAmount: L.refundable(pay), reason, comments: String(comments || '').slice(0, 300),
    adminStatus: 'requested', status: 'requested', requestedAt: now(),
  });
  await store.set(`userRefunds/${uid}/${refundId}`, true);
  return { refundId, status: 'requested' };
};

const isAdmin = async (store, uid) => (await store.get(`admins/${uid}`)) === true;

const reviewRefund = async (deps, uid, { refundId, decision, amount, note } = {}) => {
  requireUid(uid);
  const { store, rzp, now } = deps;
  if (!(await isAdmin(store, uid))) fail('permission-denied', 'Admins only.');
  const ref = await store.get(`refunds/${refundId}`);
  if (!ref) fail('not-found', 'Refund request not found.');
  if (ref.status !== 'requested' && ref.status !== 'under_review') fail('failed-precondition', 'This request was already decided.');
  if (decision === 'review') { await store.update(`refunds/${refundId}`, { status: 'under_review', adminStatus: 'under_review' }); return { status: 'under_review' }; }
  if (decision === 'reject') {
    await store.update(`refunds/${refundId}`, { status: 'rejected', adminStatus: 'rejected', adminNote: String(note || '').slice(0, 300), reviewedBy: uid, reviewedAt: now() });
    return { status: 'rejected' };
  }
  if (decision !== 'approve') fail('invalid-argument', 'Decision must be approve, reject or review.');
  const bought = await store.get(`payments/${ref.orderId}`);
  if (bought && bought.provider === 'google') fail('failed-precondition', 'Refund this Google Play order in Play Console > Order management. Access is removed automatically.');

  // Reserve the amount first, inside a transaction, so two approvals can never exceed the payment.
  const want = Number.isInteger(amount) && amount > 0 ? amount : ref.requestedAmount;
  let reserved = false;
  await store.transaction(`payments/${ref.orderId}`, (p) => {
    reserved = false;
    if (!p) return p;
    if (want > L.refundable(p)) return undefined;
    reserved = true;
    return { ...p, refundReserved: (p.refundReserved || 0) + want };
  });
  if (!reserved) fail('failed-precondition', 'The amount is more than what is left to refund.');
  await store.update(`refunds/${refundId}`, { status: 'approved', adminStatus: 'approved', approvedAmount: want, adminNote: String(note || '').slice(0, 300), reviewedBy: uid, reviewedAt: now() });
  try {
    const r = await rzp.payments.refund(ref.razorpayPaymentId, { amount: want, receipt: refundId, notes: { refundId } });
    await store.set(`refundsByRzpId/${r.id}`, refundId);
    await store.update(`refunds/${refundId}`, { status: 'processing', razorpayRefundId: r.id, initiatedAt: now() });
    return { status: 'processing', razorpayRefundId: r.id };
  } catch (e) {
    await store.update(`refunds/${refundId}`, { status: 'failed', failureReason: String((e && e.error && e.error.description) || e.message || 'refund failed').slice(0, 200) });
    await recomputePaymentRefunds(deps, ref.orderId);
    fail('internal', 'Razorpay could not start the refund. See the refund record for details.');
  }
};

// ── Reconcile pending payments (scheduled) ──────────────────
const reconcilePending = async (deps) => {
  const { store, rzp, now } = deps;
  const all = (await store.get('payments')) || {};
  let activated = 0;
  for (const p of Object.values(all)) {
    if (p.provider === 'google' || !['created', 'pending'].includes(p.status)) continue;
    const age = now() - p.createdAt;
    if (age < 2 * 60 * 1000 || age > 7 * 24 * 3600 * 1000) continue;
    try {
      const list = await rzp.orders.fetchPayments(p.orderId);
      const ok = (list.items || []).find((x) => x.status === 'captured' && x.amount === p.amount && x.currency === p.currency);
      if (ok) { await activate(deps, p.orderId, ok); activated += 1; }
    } catch (e) { /* try again next run */ }
  }
  return { activated };
};

module.exports = {
  PayError, getPlans, createOrder, verifyPayment, handleWebhook, getMyPurchases, getInvoice,
  checkAccess, requestRefund, reviewRefund, reconcilePending, activate, rebuildSummary, checkPlanAndMatch, requireUid,
};
