// Razorpay signature checks (HMAC-SHA256, constant-time compare).
//  - Checkout: sign("order_id|payment_id") with the KEY SECRET.
//  - Webhook: sign the exact raw request body with the WEBHOOK SECRET.
const crypto = require('crypto');

const hex = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const verifyCheckoutSignature = ({ orderId, paymentId, signature, keySecret }) =>
  !!(orderId && paymentId && signature && keySecret) && safeEqual(hex(keySecret, `${orderId}|${paymentId}`), signature);

const verifyWebhookSignature = ({ rawBody, signature, webhookSecret }) =>
  !!(rawBody && signature && webhookSecret) &&
  safeEqual(hex(webhookSecret, Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody))), signature);

module.exports = { verifyCheckoutSignature, verifyWebhookSignature };
