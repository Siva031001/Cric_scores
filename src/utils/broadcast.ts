// App side of the broadcast plans. The app never decides who has paid:
// every call below goes to the backend, which checks Razorpay and the database.
import { getCurrentUser } from './firebase';

export interface BroadcastPlan { id: string; name: string; amount: number; currency: string; hours: number | null; scope: 'match' | 'time' }

const call = async (name: string, data: any = {}): Promise<any> => {
  const fn = require('@react-native-firebase/functions').default;
  try {
    const res = await fn().httpsCallable(name)(data);
    return res.data;
  } catch (e: any) {
    throw new Error(e?.message && !/^functions\//.test(e.message) ? e.message : 'Something went wrong. Please try again.');
  }
};

export const formatMoney = (paise: number, currency = 'INR') =>
  (currency === 'INR' ? '₹' : currency + ' ') + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const getPlans = async (): Promise<BroadcastPlan[]> => (await call('getBroadcastPlans')).plans;

export const checkAccess = async (matchId?: string | null): Promise<boolean> => {
  try { return !!(await call('checkBroadcastAccess', { matchId: matchId ?? null })).allowed; } catch { return false; }
};

export const getMyPurchases = (): Promise<{ purchases: any[]; refunds: any[] }> => call('getMyPurchases');
export const getInvoiceData = (orderId: string): Promise<any> => call('getBroadcastInvoice', { orderId });
export const requestRefund = (orderId: string, reason: string, comments: string) => call('requestBroadcastRefund', { orderId, reason, comments });

export type PayResult = 'paid' | 'pending' | 'cancelled' | 'failed';

/** Whole purchase: order (backend) -> Razorpay checkout -> verification (backend). */
export const buyPlan = async (planId: string, matchId?: string | null): Promise<{ result: PayResult; message?: string }> => {
  const user = getCurrentUser();
  if (!user) throw new Error('Please sign in first.');
  const order = await call('createBroadcastOrder', { planId, matchId: matchId ?? null });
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
    const v = await call('verifyBroadcastPayment', { orderId: order.orderId, paymentId: checkout.razorpay_payment_id, signature: checkout.razorpay_signature });
    return { result: v.status === 'paid' ? 'paid' : 'pending' };
  } catch (e: any) {
    return { result: 'pending', message: e?.message };
  }
};
