// Google Play Billing on the app side. As with Razorpay, the app never decides who has
// paid: it passes Google's tokens to the server, which checks them and unlocks the plan.
import { NativeModules } from 'react-native';
import { callServer, payWithRazorpay, PayResult } from './broadcast';

/** 'razorpay' (direct APK), 'play' (Google only) or 'choice' (Google or Razorpay). */
export type BillingMode = 'razorpay' | 'play' | 'choice';
export const billingMode = (): BillingMode => NativeModules.PlayBilling?.mode ?? 'razorpay';

type Outcome = { result: PayResult; message?: string };
interface Purchased { status: string; productId?: string; purchaseToken?: string; externalTransactionToken?: string }

const verify = async (p: Purchased): Promise<Outcome> => {
  try {
    const v = await callServer('verifyPlayPurchase', { productId: p.productId, purchaseToken: p.purchaseToken });
    return { result: v.status === 'paid' ? 'paid' : 'pending' };
  } catch (e: any) {
    return { result: 'pending', message: e?.message };
  }
};

/**
 * Sends the server any purchase it has not finished yet, e.g. when the app closed right
 * after payment. Returns how many plans are now active. Never throws.
 */
export const restorePlayPurchases = async (): Promise<number> => {
  if (billingMode() === 'razorpay') return 0;
  try {
    const open: Purchased[] = await NativeModules.PlayBilling.unconsumed();
    const results = await Promise.all(open.map(verify));
    return results.filter((r) => r.result === 'paid').length;
  } catch {
    return 0;
  }
};

/** billingState is needed only if the buyer picks Razorpay on Google's choice screen. */
export const buyWithPlay = async (planId: string, matchId: string | null, billingState: string | null): Promise<Outcome> => {
  const intent = await callServer('createPlayPurchase', { planId, matchId });
  let bought: Purchased;
  try {
    bought = await NativeModules.PlayBilling.purchase(intent.productId, intent.accountId, intent.profileId);
  } catch (e: any) {
    return { result: 'failed', message: e?.message ?? 'Payment did not complete.' };
  }
  if (bought.status === 'cancelled') return { result: 'cancelled' };
  if (bought.status === 'alternative') {
    return payWithRazorpay(planId, matchId, { externalTransactionToken: bought.externalTransactionToken!, billingState: billingState! });
  }
  if (bought.status === 'owned') {
    // An earlier purchase of this plan was never finished. Finish it instead of charging again.
    return { result: (await restorePlayPurchases()) > 0 ? 'paid' : 'pending' };
  }
  return bought.status === 'purchased' ? verify(bought) : { result: 'pending' };
};
