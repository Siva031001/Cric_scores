// Cloud Functions for broadcast payments. This is the ONLY file in the payments
// code that touches Firebase or the secret store. The Razorpay key id, key secret
// and webhook secret are Firebase secrets (set with `firebase functions:secrets:set`),
// read here at run time. They are never in the app, the repository or Remote Config.

const crypto = require('crypto');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { rtdb, nowMs, newId, wrap, need } = require('../shared/rtdb');
const { onValueWritten } = require('firebase-functions/v2/database');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret } = require('firebase-functions/params');

const handlers = require('./handlers');
const { makeRazorpayClient } = require('./razorpayClient');
const { syncOverlayFeed } = require('./overlayFeed');
const { createOverlayLink } = require('./overlayLink');
const { invoicePdfBuffer } = require('./invoice');

const RZ_KEY_ID = defineSecret('RAZORPAY_KEY_ID');
const RZ_KEY_SECRET = defineSecret('RAZORPAY_KEY_SECRET');
const RZ_WEBHOOK_SECRET = defineSecret('RAZORPAY_WEBHOOK_SECRET');

const razorpay = () => makeRazorpayClient({ keyId: RZ_KEY_ID.value(), keySecret: RZ_KEY_SECRET.value() });
const SECRETS = [RZ_KEY_ID, RZ_KEY_SECRET];

// ── Plan list with final amounts (read by the plan screen) ───
exports.getBroadcastPlans = onCall(wrap(async (request) => {
  need(request);
  return { plans: await handlers.quotePlans({ db: rtdb() }) };
}));

// ── Buying a plan ────────────────────────────────────────────
exports.createBroadcastOrder = onCall({ secrets: SECRETS }, wrap(async (request) => {
  const uid = need(request);
  const { planId, matchId } = request.data ?? {};
  return handlers.createOrder({ uid, planId: String(planId || ''), matchId: matchId ? String(matchId) : undefined, db: rtdb(), rz: razorpay(), keyId: RZ_KEY_ID.value(), now: nowMs(), internalId: newId() });
}));

exports.verifyBroadcastPayment = onCall({ secrets: SECRETS }, wrap(async (request) => {
  const uid = need(request);
  const { orderId, paymentId, signature } = request.data ?? {};
  return handlers.verifyPayment({ uid, orderId: String(orderId || ''), paymentId: String(paymentId || ''), signature: String(signature || ''), keySecret: RZ_KEY_SECRET.value(), db: rtdb(), rz: razorpay(), now: nowMs() });
}));

// ── Razorpay webhook (raw body is required for the signature) ─
exports.razorpayWebhook = onRequest({ secrets: [RZ_KEY_ID, RZ_KEY_SECRET, RZ_WEBHOOK_SECRET] }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).send('POST only'); return; }
  try {
    const out = await handlers.handleWebhook({
      rawBody: req.rawBody, signature: req.get('x-razorpay-signature'), webhookSecret: RZ_WEBHOOK_SECRET.value(),
      event: req.body, eventId: req.get('x-razorpay-event-id'), db: rtdb(), rz: razorpay(), now: nowMs(),
    });
    res.status(200).json({ ok: true, result: out.reason || (out.activated ? 'ACTIVATED' : 'OK') });
  } catch (e) {
    if (e.code === 400) { res.status(400).send('Invalid request'); return; }
    console.error('webhook error', e.message);
    res.status(500).send('Error'); // Razorpay retries on a non-200
  }
});

// ── Receipts ─────────────────────────────────────────────────
exports.getBroadcastInvoicePdf = onCall(wrap(async (request) => {
  const uid = need(request);
  const internalId = String(request.data?.internalId || '');
  const db = rtdb();
  const inv = await db.get(`invoices/${internalId}`);
  if (!inv) throw new HttpsError('not-found', 'Receipt not found');
  const isOwner = (await db.get(`admins/${uid}`)) === true;
  if (inv.uid !== uid && !isOwner) throw new HttpsError('permission-denied', 'Not your receipt');
  const pdf = await invoicePdfBuffer(inv);
  return { base64: pdf.toString('base64'), fileName: `${inv.number}.pdf`, number: inv.number };
}));

// ── Refunds: the user asks, only the owner decides ───────────
exports.requestBroadcastRefund = onCall(wrap(async (request) => {
  const uid = need(request);
  const { internalId, reason, notes } = request.data ?? {};
  return handlers.requestRefund({ uid, internalId: String(internalId || ''), reason: String(reason || ''), notes, db: rtdb(), now: nowMs(), refundId: newId() });
}));

exports.reviewBroadcastRefund = onCall({ secrets: SECRETS }, wrap(async (request) => {
  const uid = need(request);
  const { refundId, decision, amountPaise, note } = request.data ?? {};
  return handlers.reviewRefund({ reviewerUid: uid, refundId: String(refundId || ''), decision: String(decision || ''), amountPaise: Number.isInteger(amountPaise) ? amountPaise : undefined, note, db: rtdb(), rz: razorpay(), now: nowMs() });
}));

// ── Production overlay link ──────────────────────────────────
exports.createBroadcastLink = onCall(wrap(async (request) => {
  const uid = need(request);
  return createOverlayLink({ uid, matchId: String(request.data?.matchId || ''), db: rtdb(), now: nowMs(), makeToken });
}));

// ── Keep overlayFeed in step with scoring and entitlements ───
// Runs on every score; a match with no overlay costs one small read and stops.
// Database triggers must run in the database's own region (asia-southeast1 for this project).
const DB_TRIGGER = { instance: 'crik-runs-default-rtdb', region: 'asia-southeast1' };
exports.syncOverlayOnScore = onValueWritten({ ref: '/matches/{matchId}', ...DB_TRIGGER }, async (event) => {
  const db = rtdb();
  const link = await db.get(`overlaysByMatch/${event.params.matchId}`);
  if (!link?.token) return;
  await syncOverlayFeed({ token: link.token, db, now: nowMs() });
});

exports.syncOverlayOnEntitlement = onValueWritten({ ref: '/entitlements/{uid}/{entId}', ...DB_TRIGGER }, async (event) => {
  const db = rtdb();
  const tokens = Object.keys((await db.get(`overlaysByUser/${event.params.uid}`)) || {});
  for (const token of tokens) await syncOverlayFeed({ token, db, now: nowMs() });
});

// Plans end by time, not by a database write, so check regularly.
exports.expireOverlayFeeds = onSchedule('every 15 minutes', async () => {
  const db = rtdb();
  const feeds = Object.keys((await db.get('overlayFeed')) || {});
  for (const token of feeds) await syncOverlayFeed({ token, db, now: nowMs() });
});
