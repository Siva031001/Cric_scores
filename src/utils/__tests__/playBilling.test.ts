import { NativeModules } from 'react-native';

jest.mock('../broadcast', () => ({ callServer: jest.fn(), payWithRazorpay: jest.fn() }));

const { callServer, payWithRazorpay } = require('../broadcast');
const { billingMode, buyWithPlay, restorePlayPurchases } = require('../playBilling');

const native = { mode: 'choice', purchase: jest.fn(), unconsumed: jest.fn() };
const purchased = { status: 'purchased', productId: 'one_day', purchaseToken: 'tok' };

beforeEach(() => {
  jest.resetAllMocks();
  NativeModules.PlayBilling = native;
  native.mode = 'choice';
  callServer.mockImplementation(async (name: string) =>
    name === 'createPlayPurchase' ? { productId: 'one_day', accountId: 'a', profileId: 'p' } : { status: 'paid' });
});

test('a build without the module is a Razorpay build', () => {
  delete NativeModules.PlayBilling;
  expect(billingMode()).toBe('razorpay');
});

test('a Google purchase is unlocked only through the server', async () => {
  native.purchase.mockResolvedValue(purchased);
  expect(await buyWithPlay('one_day', null, 'KERALA')).toEqual({ result: 'paid' });
  expect(callServer).toHaveBeenCalledWith('verifyPlayPurchase', { productId: 'one_day', purchaseToken: 'tok' });
});

test('choosing Razorpay passes the Google token and state along', async () => {
  native.purchase.mockResolvedValue({ status: 'alternative', externalTransactionToken: 'ext' });
  payWithRazorpay.mockResolvedValue({ result: 'paid' });
  await buyWithPlay('one_day', null, 'KERALA');
  expect(payWithRazorpay).toHaveBeenCalledWith('one_day', null, { externalTransactionToken: 'ext', billingState: 'KERALA' });
});

test('cancel and pending never verify', async () => {
  native.purchase.mockResolvedValueOnce({ status: 'cancelled' }).mockResolvedValueOnce({ status: 'pending' });
  expect((await buyWithPlay('one_day', null, null)).result).toBe('cancelled');
  expect((await buyWithPlay('one_day', null, null)).result).toBe('pending');
  expect(callServer).not.toHaveBeenCalledWith('verifyPlayPurchase', expect.anything());
});

test('an already-owned plan is finished instead of charged again', async () => {
  native.purchase.mockResolvedValue({ status: 'owned' });
  native.unconsumed.mockResolvedValue([purchased]);
  expect((await buyWithPlay('one_day', null, null)).result).toBe('paid');
});

test('restore does nothing in a Razorpay build and never throws', async () => {
  native.mode = 'razorpay';
  expect(await restorePlayPurchases()).toBe(0);
  expect(native.unconsumed).not.toHaveBeenCalled();
  native.mode = 'play';
  native.unconsumed.mockRejectedValue(new Error('no Play'));
  expect(await restorePlayPurchases()).toBe(0);
});
