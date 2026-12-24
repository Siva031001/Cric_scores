// Pure helpers for payments. No network, no database.
const crypto = require('crypto');

const hmacHex = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ''), 'utf8');
  const y = Buffer.from(String(b || ''), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Checkout signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
const verifyCheckoutSignature = (secret, orderId, paymentId, signature) =>
  !!secret && safeEqual(hmacHex(secret, `${orderId}|${paymentId}`), signature);

/** Webhook signature: HMAC_SHA256(RAW request body, webhook secret). */
const verifyWebhookSignature = (secret, rawBody, signature) =>
  !!secret && Buffer.isBuffer(rawBody) && safeEqual(hmacHex(secret, rawBody), signature);

/** Status of one entitlement record at time `now`. */
const entitlementStatus = (e, now) => {
  if (!e) return 'none';
  if (e.status === 'refunded') return 'refunded';
  if (e.status === 'revoked') return 'revoked';
  if (e.status === 'pending') return 'pending';
  if (now < e.activatedAt) return 'pending';
  if (now >= e.expiresAt) return 'expired';
  return 'active';
};

/**
 * Summary the database rules read: the latest active time-plan expiry and the
 * set of matches covered by One Match passes. Rebuilt from entitlements.
 */
const buildSummary = (entitlements, now) => {
  let activeUntil = 0;
  const matches = {};
  Object.values(entitlements || {}).forEach((e) => {
    if (entitlementStatus(e, now) !== 'active') return;
    if (e.scope === 'match' && e.matchId) matches[e.matchId] = e.expiresAt;
    else if (e.expiresAt > activeUntil) activeUntil = e.expiresAt;
  });
  return { activeUntil, matches, updatedAt: now };
};

const hasAccess = (summary, matchId, now) => {
  if (!summary) return false;
  if ((summary.activeUntil || 0) > now) return true;
  return !!(matchId && summary.matches && (summary.matches[matchId] || 0) > now);
};

/** Money left to refund for one payment (paise). */
const refundable = (payment) => Math.max(0, (payment.amount || 0) - (payment.refundedAmount || 0) - (payment.refundReserved || 0));

const REFUND_REASONS = ['duplicate_payment', 'plan_not_activated', 'technical_issue', 'incorrect_plan', 'feature_not_working', 'other'];
const REFUND_WINDOW_DAYS = 7; // ASSUMPTION awaiting owner confirmation

const refundEligibility = (payment, now, hasOpenRefund) => {
  if (!payment || payment.status !== 'paid') return { ok: false, reason: 'Only paid purchases can be refunded.' };
  if (hasOpenRefund) return { ok: false, reason: 'A refund request is already open for this purchase.' };
  if (refundable(payment) <= 0) return { ok: false, reason: 'This purchase has already been refunded.' };
  if (now - payment.paidAt > REFUND_WINDOW_DAYS * 86400000) return { ok: false, reason: `Refund requests are accepted within ${REFUND_WINDOW_DAYS} days of purchase.` };
  return { ok: true };
};

/** Next invoice number like CS-2627-000012 (Indian financial year Apr-Mar). */
const invoiceNumber = (now, seq) => {
  const d = new Date(now);
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  const fy = `${String(y).slice(2)}${String(y + 1).slice(2)}`;
  return `CS-${fy}-${String(seq).padStart(6, '0')}`;
};

module.exports = {
  hmacHex, verifyCheckoutSignature, verifyWebhookSignature, entitlementStatus, buildSummary, hasAccess,
  refundable, REFUND_REASONS, REFUND_WINDOW_DAYS, refundEligibility, invoiceNumber,
};
