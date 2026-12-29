// Google Play purchases. The app only hands over a purchase token; Google is asked
// whether it is real, and the plan is unlocked through the same path as Razorpay.
//
// deps = { store, play, now }
const crypto = require('crypto');
const H = require('./handlers');
const { PACKAGE_NAME } = require('./googleApi');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
/** What we give Google to identify the buyer. A hash, because uids contain phone numbers. */
const accountId = (uid) => sha256(uid);
const paymentKey = (token) => `gp_${sha256(token).slice(0, 40)}`;
const fail = (code, message) => { throw new H.PayError(code, message); };

/** Before the Google sheet opens: check the purchase is allowed and remember what it is for. */
const startPurchase = async (deps, uid, { planId, matchId } = {}) => {
  H.requireUid(uid);
  const plan = await H.checkPlanAndMatch(deps, uid, planId, matchId);
  const intentId = crypto.randomBytes(16).toString('hex');
  await deps.store.set(`playIntents/${intentId}`, {
    uid, planId: plan.id, matchId: plan.scope === 'match' ? matchId : null, createdAt: deps.now(),
  });
  return { productId: plan.id, accountId: accountId(uid), profileId: intentId };
};

/**
 * Verifies a purchase token, unlocks the plan and consumes the purchase so the same plan
 * can be bought again. Safe to repeat. `callerUid` is null for Google's own notification.
 */
const completePurchase = async (deps, callerUid, { productId, purchaseToken } = {}) => {
  const { store, play, now } = deps;
  if (typeof productId !== 'string' || typeof purchaseToken !== 'string' || !productId || !purchaseToken) fail('invalid-argument', 'Missing purchase details.');
  let bought;
  try {
    bought = await play.getProductPurchase(productId, purchaseToken);
  } catch (e) {
    if (e.status === 400 || e.status === 404 || e.status === 410) fail('not-found', 'Google Play does not recognise this purchase.');
    throw e;
  }
  if (bought.purchaseState === 2) return { status: 'pending' };
  if (bought.purchaseState !== 0) fail('failed-precondition', 'This purchase was cancelled.');

  const intentId = bought.obfuscatedExternalProfileId;
  const intent = /^[0-9a-f]{32}$/.test(intentId || '') ? await store.get(`playIntents/${intentId}`) : null;
  if (!intent || intent.planId !== productId || bought.obfuscatedExternalAccountId !== accountId(intent.uid)) {
    fail('permission-denied', 'This purchase does not match a request from this app.');
  }
  if (callerUid !== null && callerUid !== intent.uid) fail('permission-denied', 'This purchase belongs to another account.');

  const key = paymentKey(purchaseToken);
  if (await store.get(`playVoided/${key}`)) fail('failed-precondition', 'This purchase was refunded.');
  const plan = require('./plans').getPlan(intent.planId);
  await store.transaction(`payments/${key}`, (cur) => (cur ? undefined : {
    orderId: key, provider: 'google', uid: intent.uid, planId: plan.id, planName: plan.name, scope: plan.scope,
    matchId: intent.matchId || null, amount: plan.amount, currency: plan.currency, status: 'created', createdAt: now(),
    purchaseToken, testPurchase: bought.purchaseType === 0,
  }));
  await store.set(`userPayments/${intent.uid}/${key}`, true);
  const { payment } = await H.activate(deps, key, { id: bought.orderId || null, method: 'google_play' });
  if (payment.status === 'refunded') fail('failed-precondition', 'This purchase was refunded.');

  if (bought.consumptionState !== 1) {
    try {
      await play.consume(productId, purchaseToken);
    } catch (e) {
      // The plan is already unlocked. The app sends the purchase again on its next visit.
      console.error('consume failed', e.message);
    }
  }
  return { status: 'paid', matchId: intent.matchId || null };
};

/** Google refunded or charged back a purchase: take the plan away again. */
const revokePurchase = async (deps, purchaseToken) => {
  const { store, now } = deps;
  const key = paymentKey(purchaseToken);
  await store.set(`playVoided/${key}`, now()); // also covers a refund that arrives before the purchase
  const pay = await store.get(`payments/${key}`);
  if (!pay) return;
  await store.update(`payments/${key}`, { status: 'refunded', refundedAmount: pay.amount, refundReserved: 0 });
  await store.update(`entitlements/${pay.uid}/${key}`, { status: 'refunded', revokedAt: now() });
  const requests = (await store.get(`userRefunds/${pay.uid}`)) || {};
  for (const id of Object.keys(requests)) {
    const r = await store.get(`refunds/${id}`);
    if (r && r.orderId === key && r.status !== 'rejected') {
      await store.update(`refunds/${id}`, { status: 'processed', refundedAmount: pay.amount, processedAt: now() });
    }
  }
  await H.rebuildSummary(deps, pay.uid);
};

// Real-time developer notification (Pub/Sub). Throwing makes Pub/Sub deliver it again.
const handleNotification = async (deps, message) => {
  if (!message || message.packageName !== PACKAGE_NAME) return 'ignored';
  if (message.testNotification) return 'test';
  const one = message.oneTimeProductNotification;
  if (one && one.notificationType === 1) { // 1 = purchased (2 = a pending purchase was cancelled)
    try {
      await completePurchase(deps, null, { productId: one.sku, purchaseToken: one.purchaseToken });
    } catch (e) {
      if (e instanceof H.PayError) return 'rejected'; // retrying cannot change the answer
      throw e;
    }
    return 'purchased';
  }
  const voided = message.voidedPurchaseNotification;
  if (voided && voided.purchaseToken) {
    await revokePurchase(deps, voided.purchaseToken);
    return 'voided';
  }
  return 'ignored';
};

module.exports = { accountId, paymentKey, startPurchase, completePurchase, revokePurchase, handleNotification };
