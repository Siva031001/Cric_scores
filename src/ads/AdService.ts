// One shared place for all ads. Everything here fails safe: if ads are off,
// the SDK is missing, a request fails or times out, the caller just carries on.
import { AdConfig, AD_DEFAULTS, InterstitialPlacement, isPlacementEnabled, parseAdConfig } from './adConfig';
import { AdGuardState, blockReason, markShown, newGuardState } from './guards';

let config: AdConfig = AD_DEFAULTS;
let initPromise: Promise<void> | null = null;
let interstitial: any = null;
let interstitialLoaded = false;
const guard: AdGuardState = newGuardState();

const lib = (): any => { try { return require('react-native-google-mobile-ads'); } catch { return null; } };
const unitId = () => (__DEV__ ? (lib()?.TestIds?.INTERSTITIAL ?? config.interstitial_ad_unit_id) : config.interstitial_ad_unit_id);
export const bannerUnitId = () => (__DEV__ ? (lib()?.TestIds?.BANNER ?? config.banner_ad_unit_id) : config.banner_ad_unit_id);

const rewardedUnitId = () => (__DEV__ ? (lib()?.TestIds?.REWARDED ?? config.rewarded_ad_unit_id) : config.rewarded_ad_unit_id);

export const getAdConfig = (): AdConfig => config;
export const aiRewardedAdEnabled = (): boolean => config.ads_enabled && config.ai_summary_rewarded_ads_enabled;
export const bannersEnabled = (): boolean => config.ads_enabled && config.banner_ads_enabled;

const logPaid = (placement: string, e: any) => {
  try {
    require('@react-native-firebase/analytics').default().logEvent('ad_impression', {
      ad_platform: 'AdMob', ad_format: placement, value: e?.value ?? 0, currency: e?.currencyCode ?? 'USD',
    });
  } catch { /* analytics is optional */ }
};

const preload = () => {
  const L = lib();
  if (!L || !config.ads_enabled || interstitialLoaded || interstitial) return;
  try {
    const ad = L.InterstitialAd.createForAdRequest(unitId());
    interstitial = ad;
    ad.addAdEventListener(L.AdEventType.LOADED, () => { interstitialLoaded = true; });
    ad.addAdEventListener(L.AdEventType.ERROR, () => { interstitial = null; interstitialLoaded = false; });
    ad.load();
  } catch { interstitial = null; }
};

/** Call once at app start. Safe to call again. */
export const initAds = (): Promise<void> => {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const rc = require('@react-native-firebase/remote-config').default();
      await rc.setDefaults(AD_DEFAULTS as any);
      await rc.setConfigSettings({ minimumFetchIntervalMillis: __DEV__ ? 0 : 3_600_000 });
      await rc.fetchAndActivate().catch(() => {});
      config = parseAdConfig((k) => rc.getValue(k));
    } catch (e: any) { if (__DEV__) console.warn('[ads] remote config failed, ads stay off:', e?.message); config = AD_DEFAULTS; }
    // Why a banner may be a placeholder: the first two lines are the usual reason.
    if (__DEV__) console.log('[ads] ads_enabled=%s banner_ads_enabled=%s', config.ads_enabled, config.banner_ads_enabled);
    if (!config.ads_enabled) return;
    const L = lib();
    if (!L) return;
    try {
      // Privacy: ask for consent where the law requires it before any ad request.
      await L.AdsConsent?.gatherConsent?.().catch(() => {});
      await L.default().initialize();
      preload();
    } catch { /* ads simply stay off */ }
  })();
  return initPromise;
};

/**
 * Shows an interstitial if allowed, and resolves when the user closes it.
 * Resolves false at once (never blocks) when ads are off, not loaded, or
 * blocked by the "not too often" rules. `key` makes it show once per view
 * (for example one date range).
 */
export const showInterstitial = async (placement: InterstitialPlacement, key?: string): Promise<boolean> => {
  try {
    await Promise.race([initAds(), new Promise((r) => setTimeout(r, 2500))]);
    if (!isPlacementEnabled(config, placement)) return false;
    const now = Date.now();
    if (blockReason(guard, now, key ? `${placement}:${key}` : undefined)) return false;
    const L = lib();
    if (!L || !interstitial || !interstitialLoaded) { preload(); return false; }
    const ad = interstitial;
    guard.showing = true;
    return await new Promise<boolean>((resolve) => {
      const done = (shown: boolean) => {
        guard.showing = false; interstitial = null; interstitialLoaded = false;
        if (shown) markShown(guard, Date.now(), key ? `${placement}:${key}` : undefined);
        preload();
        resolve(shown);
      };
      ad.addAdEventListener(L.AdEventType.CLOSED, () => done(true));
      ad.addAdEventListener(L.AdEventType.ERROR, () => done(false));
      if (L.AdEventType.PAID) ad.addAdEventListener(L.AdEventType.PAID, (e: any) => logPaid(placement, e));
      try { ad.show(); } catch { done(false); }
    });
  } catch {
    guard.showing = false;
    return false;
  }
};

export type RewardResult = 'earned' | 'skipped' | 'unavailable';
const REWARD_LOAD_TIMEOUT_MS = 8000;

/**
 * Loads and shows the reward ad for AI Summary. 'skipped' means the user closed
 * the ad before earning the reward. 'unavailable' means no ad could be shown
 * (ads off, no ad, error, too slow), so the caller carries on without one.
 */
export const showRewarded = async (): Promise<RewardResult> => {
  try {
    await Promise.race([initAds(), new Promise((r) => setTimeout(r, 2500))]);
    const L = lib();
    if (!L || !aiRewardedAdEnabled() || guard.showing) return 'unavailable';
    const ad = L.RewardedAd.createForAdRequest(rewardedUnitId());
    guard.showing = true;
    return await new Promise<RewardResult>((resolve, reject) => {
      let earned = false;
      let settled = false;
      const done = (result: RewardResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        guard.showing = false;
        if (result !== 'unavailable') markShown(guard, Date.now());
        resolve(result);
      };
      const timer = setTimeout(() => done('unavailable'), REWARD_LOAD_TIMEOUT_MS);
      ad.addAdEventListener(L.RewardedAdEventType.LOADED, () => {
        if (settled) return; // too slow: the caller has already moved on
        clearTimeout(timer);
        Promise.resolve(ad.show()).catch(() => done('unavailable'));
      });
      ad.addAdEventListener(L.RewardedAdEventType.EARNED_REWARD, () => { earned = true; });
      ad.addAdEventListener(L.AdEventType.CLOSED, () => done(earned ? 'earned' : 'skipped'));
      ad.addAdEventListener(L.AdEventType.ERROR, () => done('unavailable'));
      if (L.AdEventType.PAID) ad.addAdEventListener(L.AdEventType.PAID, (e: any) => logPaid('ai_summary', e));
      try { ad.load(); } catch (e) { clearTimeout(timer); reject(e); }
    });
  } catch {
    guard.showing = false;
    return 'unavailable';
  }
};
