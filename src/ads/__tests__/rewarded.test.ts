import { showRewarded } from '../AdService';

let mockScript: string[] = [];
const mockListeners: Record<string, () => void> = {};

jest.mock('@react-native-firebase/remote-config', () => ({ default: () => ({
  setDefaults: async () => {},
  setConfigSettings: async () => {},
  fetchAndActivate: async () => {},
  getValue: (k: string) => (k === 'ads_enabled' ? { asBoolean: () => true, getSource: () => 'remote' } : undefined),
}) }), { virtual: true });

jest.mock('react-native-google-mobile-ads', () => {
  const ad = () => ({
    addAdEventListener: (type: string, fn: () => void) => { mockListeners[type] = fn; },
    load: () => { mockScript.forEach((type) => mockListeners[type]?.()); },
    show: async () => {},
  });
  return {
    default: () => ({ initialize: async () => {} }),
    AdEventType: { LOADED: 'loaded', CLOSED: 'closed', ERROR: 'error' },
    RewardedAdEventType: { LOADED: 'r_loaded', EARNED_REWARD: 'r_earned' },
    InterstitialAd: { createForAdRequest: ad },
    RewardedAd: { createForAdRequest: ad },
  };
}, { virtual: true });

test('earned when the user watches to the end', async () => {
  mockScript = ['r_loaded', 'r_earned', 'closed'];
  await expect(showRewarded()).resolves.toBe('earned');
});

test('skipped when the user closes the ad early', async () => {
  mockScript = ['r_loaded', 'closed'];
  await expect(showRewarded()).resolves.toBe('skipped');
});

test('unavailable when the ad fails to load', async () => {
  mockScript = ['error'];
  await expect(showRewarded()).resolves.toBe('unavailable');
});
