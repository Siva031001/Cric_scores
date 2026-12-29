// App side of the broadcast plans. The app never decides who has paid:
// every call below goes to the backend, which checks Razorpay and the database.
import { getCurrentUser } from './firebase';

export interface BroadcastPlan { id: string; name: string; amount: number; currency: string; hours: number | null; scope: 'match' | 'time' }

// The library reports codes like 'unauthenticated' (older versions: 'functions/unauthenticated').
const codeOf = (e: any): string => String(e?.code ?? '').replace(/^functions\//, '');
const RETRYABLE = ['deadline-exceeded', 'unavailable', 'unauthenticated', 'internal'];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Makes sure a fresh sign-in token is attached before every server call.
// Without this the server can see "unauthenticated" while the session is still waking up.
const freshToken = async (force: boolean) => {
  const user = require('@react-native-firebase/auth').default().currentUser;
  if (!user) throw new Error('Please sign in again to continue.');
  await user.getIdToken(force);
};

const friendly = (e: any): string => {
  const code = codeOf(e);
  if (code === 'deadline-exceeded') return 'The server is taking too long. Please check your internet and try again.';
  if (code === 'unauthenticated') return 'Please sign in again to continue.';
  if (code === 'unavailable') return 'Cannot reach the server. Please check your internet and try again.';
  // Server messages we wrote ("Select the match...", "Unknown plan.") are safe to show. Library text is not.
  return e?.message && !/^\[?functions\//.test(e.message) && !/^unauthenticated$/i.test(e.message) ? e.message : 'Something went wrong. Please try again.';
};

// Retrying is safe: createBroadcastOrder reuses an open order, and verify / reads are idempotent.
export const callServer = async (name: string, data: any = {}, attempts = 3): Promise<any> => {
  const fn = require('@react-native-firebase/functions').default;
  let last: any;
  for (let i = 0; i < attempts; i++) {
    try {
      await freshToken(i > 0);
      const res = await fn().httpsCallable(name, { timeout: 40000 })(data);
      return res.data;
    } catch (e: any) {
      last = e;
      if (!RETRYABLE.includes(codeOf(e)) || i === attempts - 1) break;
      await wait(800 * (i + 1));
    }
  }
  throw Object.assign(new Error(friendly(last)), { code: codeOf(last) });
};

/** Plain-words validity for a plan, shown on the plan cards. */
export const planValidity = (p: BroadcastPlan): string =>
  p.scope === 'match' ? 'One selected match' : p.hours === 24 ? '24 hours' : p.hours === 168 ? '7 days' : p.hours === 720 ? '30 days' : '365 days';

export const formatMoney = (paise: number, currency = 'INR') =>
  (currency === 'INR' ? '₹' : currency + ' ') + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const getPlans = (): Promise<{ plans: BroadcastPlan[]; states?: string[] }> => callServer('getBroadcastPlans');

export const checkAccess = async (matchId?: string | null): Promise<boolean> => {
  try { return !!(await callServer('checkBroadcastAccess', { matchId: matchId ?? null })).allowed; } catch { return false; }
};

export const getMyPurchases = (): Promise<{ purchases: any[]; refunds: any[] }> => callServer('getMyPurchases');
export const getInvoiceData = (orderId: string): Promise<any> => callServer('getBroadcastInvoice', { orderId });
export const requestRefund = (orderId: string, reason: string, comments: string) => callServer('requestBroadcastRefund', { orderId, reason, comments });

export type PayResult = 'paid' | 'pending' | 'cancelled' | 'failed';

/** Set when the buyer picked Razorpay on Google Play's choice screen. */
export interface ExternalSale { externalTransactionToken: string; billingState: string }

/** Whole purchase: order (backend) -> Razorpay checkout -> verification (backend). */
export const payWithRazorpay = async (planId: string, matchId?: string | null, external?: ExternalSale): Promise<{ result: PayResult; message?: string }> => {
  const user = getCurrentUser();
  if (!user) throw new Error('Please sign in first.');
  const order = await callServer('createBroadcastOrder', { planId, matchId: matchId ?? null, ...external });
  let checkout: any;
  try {
    const Razorpay = require('react-native-razorpay').default;
    checkout = await Razorpay.open({
      key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
      name: 'Cric Scores', description: order.planName,
      prefill: { contact: user.uid.startsWith('phone_') ? user.uid.slice(6) : '' },
      theme: { color: '#7654E8' },
    });
  } catch (e: any) {
    // code 0 / 2 = user closed the sheet. If they paid but the app closed, the backend
    // webhook / reconciler still activates the plan; My Purchases will show it.
    const cancelled = e?.code === 0 || e?.code === 2 || /cancel/i.test(e?.description ?? '');
    return { result: cancelled ? 'cancelled' : 'failed', message: cancelled ? undefined : (e?.description ?? 'Payment did not complete.') };
  }
  try {
    const v = await callServer('verifyBroadcastPayment', { orderId: order.orderId, paymentId: checkout.razorpay_payment_id, signature: checkout.razorpay_signature });
    return { result: v.status === 'paid' ? 'paid' : 'pending' };
  } catch (e: any) {
    return { result: 'pending', message: e?.message };
  }
};
