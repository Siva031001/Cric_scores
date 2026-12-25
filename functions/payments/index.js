// Wires the payment handlers to Firebase. Secrets come from Secret Manager:
//   firebase functions:secrets:set RAZORPAY_KEY_ID
//   firebase functions:secrets:set RAZORPAY_KEY_SECRET
//   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
// Test-mode keys (rzp_test_...) and live-mode keys must be kept as separate
// secret VERSIONS; never put either in the app, source code or Remote Config.
const functions = require('firebase-functions');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const admin = require('firebase-admin');
const H = require('./handlers');

const SECRETS = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'];

const store = {
  get: async (path) => (await admin.database().ref(path).once('value')).val(),
  set: (path, v) => admin.database().ref(path).set(v),
  update: (path, o) => admin.database().ref(path).update(o),
  transaction: async (path, fn) => {
    const r = await admin.database().ref(path).transaction(fn);
    return { committed: r.committed, value: r.snapshot.val() };
  },
};

const makeDeps = () => {
  const Razorpay = require('razorpay');
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  return {
    store, now: () => Date.now(),
    rzp: new Razorpay({ key_id: keyId, key_secret: keySecret }),
    secrets: { keyId, keySecret, webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET },
  };
};

// Turns our PayError into a Firebase error the app can read; hides everything else.
const wrap = (fn) => async (request) => {
  try {
    return await fn(makeDeps(), request.auth && request.auth.uid, request.data || {});
  } catch (e) {
    if (e instanceof H.PayError) throw new functions.https.HttpsError(e.code, e.message);
    console.error('payment function error', e && e.message); // never log secrets or full payloads
    throw new functions.https.HttpsError('internal', 'Something went wrong. Please try again.');
  }
};
const callable = (fn) => functions.https.onCall({ secrets: SECRETS, timeoutSeconds: 60 }, wrap(fn));

exports.getBroadcastPlans = functions.https.onCall(async () => ({ plans: H.getPlans() }));
exports.createBroadcastOrder = callable((d, uid, data) => H.createOrder(d, uid, data));
exports.verifyBroadcastPayment = callable((d, uid, data) => H.verifyPayment(d, uid, data));
exports.getMyPurchases = callable((d, uid) => H.getMyPurchases(d, uid));
exports.getBroadcastInvoice = callable((d, uid, data) => H.getInvoice(d, uid, data.orderId));
exports.checkBroadcastAccess = callable((d, uid, data) => H.checkAccess(d, uid, data.matchId));
exports.requestBroadcastRefund = callable((d, uid, data) => H.requestRefund(d, uid, data));
exports.adminReviewRefund = callable((d, uid, data) => H.reviewRefund(d, uid, data));

// Razorpay -> us. The signature is checked on the RAW body, exactly as received.
exports.razorpayWebhook = functions.https.onRequest({ secrets: SECRETS }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).send('POST only'); return; }
  try {
    const out = await H.handleWebhook(makeDeps(), {
      rawBody: req.rawBody,
      signature: req.get('x-razorpay-signature'),
      eventId: req.get('x-razorpay-event-id'),
    });
    res.status(out.http).send(out.body);
  } catch (e) {
    console.error('webhook error', e && e.message);
    res.status(500).send('error'); // Razorpay retries on non-2xx
  }
});

exports.reconcileBroadcastPayments = onSchedule({ schedule: 'every 30 minutes', secrets: SECRETS }, async () => {
  const r = await H.reconcilePending(makeDeps());
  console.log('reconciled', r.activated);
});
