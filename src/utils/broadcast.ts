// Live Score Broadcast: plans, checkout page, receipts and refunds (app side).
// The server decides prices, activation, validity and access. This file only talks to it.

export type Plan = {
  planId: 'ONE_MATCH' | 'ONE_DAY' | 'ONE_WEEK' | 'ONE_MONTH' | 'ONE_YEAR';
  name: string; validityHours: number | null; basePaise: number; taxPaise: number; totalPaise: number;
  currency: 'INR'; taxMode: string; needsMatch: boolean;
};

/** 69900 -> "₹699", 149900 -> "₹1,499", 12582 -> "₹125.82". Paise are whole numbers; no float maths. */
export function formatRupees(paise: number): string {
  const whole = Math.floor(paise / 100);
  const frac = paise % 100;
  // Indian grouping: last three digits, then pairs (1,00,000).
  const ind = whole < 1000 ? whole.toString() : whole.toString().slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + whole.toString().slice(-3);
  return '₹' + ind + (frac ? '.' + String(frac).padStart(2, '0') : '');
}

export function validityText(p: Pick<Plan, 'validityHours'>): string {
  const h = p.validityHours;
  if (h == null) return 'One selected match';
  if (h === 24) return '24 hours';
  if (h === 168) return '7 days';
  if (h === 720) return '30 days';
  if (h === 8760) return '365 days';
  return `${h} hours`;
}

/** "11 days 2 hours left", "5 hours left", "Expired". Uses the SERVER time you pass in. */
export function remainingText(expiresAtMs: number, nowMs: number): string {
  const ms = expiresAtMs - nowMs;
  if (ms <= 0) return 'Expired';
  const h = Math.floor(ms / 3600000);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d} day${d === 1 ? '' : 's'}${h % 24 ? ` ${h % 24} hour${h % 24 === 1 ? '' : 's'}` : ''} left`;
  const m = Math.floor((ms % 3600000) / 60000);
  return h >= 1 ? `${h} hour${h === 1 ? '' : 's'} left` : `${Math.max(1, m)} minute${m === 1 ? '' : 's'} left`;
}

export const REFUND_REASONS: Array<{ id: string; label: string }> = [
  { id: 'DUPLICATE_PAYMENT', label: 'I paid twice' },
  { id: 'ACTIVATION_FAILED', label: 'Paid, but the plan did not start' },
  { id: 'TECHNICAL_ISSUE', label: 'A technical problem' },
  { id: 'FEATURE_NOT_WORKING', label: 'The feature is not working' },
  { id: 'WRONG_PLAN', label: 'I bought the wrong plan' },
  { id: 'CHANGE_OF_MIND', label: 'I changed my mind' },
  { id: 'OTHER', label: 'Other' },
];

/** Plain words for each refund state. Never says money reached the bank until the provider confirms. */
export const REFUND_STATUS_TEXT: Record<string, string> = {
  REQUESTED: 'Requested. Waiting for the owner to review.',
  UNDER_REVIEW: 'Under review',
  APPROVED: 'Approved. Sending to the payment provider.',
  REJECTED: 'Not approved',
  PROCESSING: 'Processing. Refunds usually reach your bank in about 5 to 7 working days. This depends on your bank.',
  PROCESSED: 'Refund processed by the payment provider',
  FAILED: 'The refund failed. Contact support.',
};

export const PAYMENT_STATUS_TEXT: Record<string, string> = {
  PENDING: 'Waiting for payment', ACTIVATING: 'Starting your plan', ACTIVATED: 'Paid', FAILED: 'Payment failed', REFUNDED: 'Refunded',
};

export const ENTITLEMENT_STATUS_TEXT = (e: { status?: string; revoked?: boolean; expiresAtMs?: number }, nowMs: number): string => {
  if (e.status === 'REFUNDED' || e.revoked) return 'Revoked (refunded)';
  if (e.expiresAtMs != null && e.expiresAtMs <= nowMs) return 'Expired';
  return 'Active';
};

/** Terms shown before payment. Plain wording; does not limit anyone's legal rights. */
export const PAYMENT_TERMS: string[] = [
  'This is a one-time purchase. It does not renew by itself.',
  'Free graphics preview is always available. The plan unlocks your live overlay link.',
  'A time plan covers all your matches while it is active. One Match covers only the match you choose and ends when that match is finalised.',
  'Refunds are reviewed by the owner. Unused plans can be requested within 48 hours (One Day: within 24 hours and before it ends). A One Match plan must be unused. Double payments and plans that did not start are refunded in full.',
  'This does not limit your legal rights as a consumer.',
];

// ── Razorpay checkout page ──────────────────────────────────

/** Safe to place inside a <script>: no `</script>`, no line-separator tricks. */
export const jsString = (v: unknown): string =>
  JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export type CheckoutInput = { keyId: string; orderId: string; amountPaise: number; planName: string };

/** The HTML the WebView loads. The key id is public; the secret never reaches the phone. */
export function buildCheckoutHtml(i: CheckoutInput): string {
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8">
<style>html,body{margin:0;background:#101019;color:#fff;font-family:sans-serif}p{padding:24px;text-align:center}</style>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script></head>
<body><p id="m">Opening secure checkout…</p><script>
function post(o){window.ReactNativeWebView.postMessage(JSON.stringify(o));}
try{
var rz=new Razorpay({key:${jsString(i.keyId)},amount:${jsString(i.amountPaise)},currency:"INR",order_id:${jsString(i.orderId)},name:"Cric Scores",description:${jsString(i.planName)},theme:{color:"#7654E8"},
handler:function(r){post({type:"success",orderId:r.razorpay_order_id,paymentId:r.razorpay_payment_id,signature:r.razorpay_signature});},
modal:{ondismiss:function(){post({type:"dismissed"});}}});
rz.on("payment.failed",function(r){post({type:"failed",description:(r&&r.error&&r.error.description)||"Payment failed"});});
rz.open();
}catch(e){post({type:"failed",description:"Could not open checkout"});}
</script></body></html>`;
}

export type CheckoutMessage =
  | { type: 'success'; orderId: string; paymentId: string; signature: string }
  | { type: 'failed'; description: string }
  | { type: 'dismissed' };

/** Reads a message from the checkout page. Anything unexpected is ignored (returns null). */
export function parseCheckoutMessage(raw: unknown): CheckoutMessage | null {
  let m: any;
  try { m = JSON.parse(String(raw)); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  const str = (v: any, max = 200) => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (m.type === 'success' && str(m.orderId) && str(m.paymentId) && str(m.signature, 300)) {
    return { type: 'success', orderId: m.orderId, paymentId: m.paymentId, signature: m.signature };
  }
  if (m.type === 'failed') return { type: 'failed', description: typeof m.description === 'string' ? m.description.slice(0, 200) : 'Payment failed' };
  if (m.type === 'dismissed') return { type: 'dismissed' };
  return null;
}

// ── Server calls ────────────────────────────────────────────

const call = async (name: string, data?: any): Promise<any> => {
  const functionsMod = require('@react-native-firebase/functions').default;
  try {
    const { data: out } = await functionsMod().httpsCallable(name)(data ?? {});
    return out;
  } catch (e: any) {
    // The server's message is already written for users.
    throw new Error(e?.message ?? 'Something went wrong. Please try again.');
  }
};

export const getBroadcastPlans = async (): Promise<Plan[]> => (await call('getBroadcastPlans')).plans as Plan[];
export const createBroadcastOrder = (planId: string, matchId?: string) => call('createBroadcastOrder', { planId, matchId });
export const verifyBroadcastPayment = (orderId: string, paymentId: string, signature: string) => call('verifyBroadcastPayment', { orderId, paymentId, signature });
export const createBroadcastLink = (matchId: string): Promise<{ token: string; created: boolean }> => call('createBroadcastLink', { matchId });
export const getBroadcastInvoicePdf = (internalId: string): Promise<{ base64: string; fileName: string; number: string }> => call('getBroadcastInvoicePdf', { internalId });
export const requestBroadcastRefund = (internalId: string, reason: string, notes: string) => call('requestBroadcastRefund', { internalId, reason, notes });
export const reviewBroadcastRefund = (refundId: string, decision: 'APPROVE' | 'REJECT', amountPaise?: number, note?: string) =>
  call('reviewBroadcastRefund', { refundId, decision, amountPaise, note });
