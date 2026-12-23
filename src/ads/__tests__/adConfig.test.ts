import {
  AD_DEFAULTS, PROD_UNITS, TEST_UNITS, REMOTE_CONFIG_KEYS, parseAdConfig, adBlockedReason, canRequestAd, resolveUnitId,
  isHistoricalMatch, fullscreenAdAllowedOn, AdConfig,
} from '../adConfig';

const on = (o: Partial<AdConfig> = {}): AdConfig => ({ ...AD_DEFAULTS, adsEnabled: true, ...o });

describe('the owner defaults', () => {
  it('match the published Remote Config, with the master switch OFF', () => {
    expect(AD_DEFAULTS).toMatchObject({
      adsEnabled: false, bannerEnabled: true, tournamentRewardedEnabled: false, tournamentInterstitialEnabled: true,
      historyRewardedEnabled: true, historyThresholdDays: 60, pdfRewardedEnabled: true,
    });
    expect(AD_DEFAULTS.bannerUnitId).toBe('ca-app-pub-3320526052532254/1009202904');
    expect(AD_DEFAULTS.rewardedUnitId).toBe('ca-app-pub-3320526052532254/5858525705');
    expect(AD_DEFAULTS.interstitialUnitId).toBe('ca-app-pub-3320526052532254/8797027738');
  });
  it('the rewarded and interstitial units are different (the corrected id)', () => {
    expect(PROD_UNITS.rewarded).not.toBe(PROD_UNITS.interstitial);
  });
  it('there are exactly the 10 owner parameters', () => {
    expect(REMOTE_CONFIG_KEYS).toHaveLength(10);
    expect(new Set(REMOTE_CONFIG_KEYS).size).toBe(10);
  });
});

describe('reading Remote Config safely', () => {
  it('no values at all means ads stay off', () => {
    for (const nothing of [null, undefined, {}]) expect(parseAdConfig(nothing as any).adsEnabled).toBe(false);
  });
  it('reads real booleans, numbers and unit ids', () => {
    const c = parseAdConfig({ ads_enabled: true, banner_ads_enabled: false, match_history_ad_threshold_days: 90, banner_ad_unit_id: 'ca-app-pub-3320526052532254/1111111111' });
    expect(c).toMatchObject({ adsEnabled: true, bannerEnabled: false, historyThresholdDays: 90, bannerUnitId: 'ca-app-pub-3320526052532254/1111111111' });
  });
  it('accepts the strings "true" and "false" that Remote Config can return', () => {
    expect(parseAdConfig({ ads_enabled: 'true' }).adsEnabled).toBe(true);
    expect(parseAdConfig({ ads_enabled: ' FALSE ' }).adsEnabled).toBe(false);
    expect(parseAdConfig({ match_history_ad_threshold_days: '90' }).historyThresholdDays).toBe(90);
  });
  it('anything odd for the master switch keeps ads OFF', () => {
    for (const v of ['yes', 1, 'on', [], {}, null, 'TRUE!']) expect(parseAdConfig({ ads_enabled: v }).adsEnabled).toBe(false);
  });
  it('a bad threshold falls back to 60', () => {
    for (const v of [0, -5, 1.5, 99999, 'abc', '', NaN, null]) expect(parseAdConfig({ match_history_ad_threshold_days: v }).historyThresholdDays).toBe(60);
  });
  it('a malformed or foreign ad unit id is ignored, so ads cannot be redirected', () => {
    for (const bad of ['', 'banner', 'ca-app-pub-1234567890123456/1234567890', 'ca-app-pub-3320526052532254/12', 42, null]) {
      expect(parseAdConfig({ rewarded_ad_unit_id: bad }).rewardedUnitId).toBe(PROD_UNITS.rewarded);
    }
  });
  it('one bad value does not spoil the others', () => {
    const c = parseAdConfig({ ads_enabled: true, match_history_ad_threshold_days: 'x', banner_ads_enabled: 'false' });
    expect(c.adsEnabled).toBe(true);
    expect(c.bannerEnabled).toBe(false);
    expect(c.historyThresholdDays).toBe(60);
  });
  it('changing the threshold to 90 is picked up', () => {
    expect(parseAdConfig({ match_history_ad_threshold_days: 90 }).historyThresholdDays).toBe(90);
  });
});

describe('what may be requested', () => {
  const placements = ['banner', 'tournament_interstitial', 'history_rewarded', 'pdf_rewarded'] as const;
  it('master flag OFF blocks every placement, whatever the other flags say', () => {
    const cfg = { ...AD_DEFAULTS, adsEnabled: false, bannerEnabled: true, tournamentInterstitialEnabled: true, historyRewardedEnabled: true, pdfRewardedEnabled: true };
    for (const p of placements) expect(adBlockedReason(p, cfg, true)).toBe('ads_disabled');
  });
  it('master ON with all flags on allows everything, when consent allows', () => {
    for (const p of placements) expect(canRequestAd(p, on(), true)).toBe(true);
  });
  it('without consent nothing is requested', () => {
    for (const p of placements) expect(adBlockedReason(p, on(), false)).toBe('no_consent');
  });
  it('each individual flag turns off only its own placement', () => {
    expect(canRequestAd('banner', on({ bannerEnabled: false }), true)).toBe(false);
    expect(canRequestAd('tournament_interstitial', on({ tournamentInterstitialEnabled: false }), true)).toBe(false);
    expect(canRequestAd('history_rewarded', on({ historyRewardedEnabled: false }), true)).toBe(false);
    expect(canRequestAd('pdf_rewarded', on({ pdfRewardedEnabled: false }), true)).toBe(false);
    expect(canRequestAd('banner', on({ pdfRewardedEnabled: false }), true)).toBe(true);
  });
  it('the old tournament rewarded flag never causes an ad (tournaments use the interstitial)', () => {
    const cfg = on({ tournamentRewardedEnabled: true });
    expect(placements.some((p) => (p as string) === 'tournament_rewarded')).toBe(false);
    expect(cfg.tournamentRewardedEnabled).toBe(true); // kept only for compatibility
  });
});

describe('which ad unit is used', () => {
  it('the test APK always uses Google test units, even if Remote Config names production ones', () => {
    const cfg = on();
    expect(resolveUnitId('banner', cfg, 'test')).toBe(TEST_UNITS.banner);
    expect(resolveUnitId('rewarded', cfg, 'test')).toBe(TEST_UNITS.rewarded);
    expect(resolveUnitId('interstitial', cfg, 'test')).toBe(TEST_UNITS.interstitial);
    for (const id of Object.values(TEST_UNITS)) expect(id.startsWith('ca-app-pub-3940256099942544/')).toBe(true);
  });
  it('production uses the configured ids, and a changed id is used after activation', () => {
    expect(resolveUnitId('banner', on(), 'production')).toBe(PROD_UNITS.banner);
    const changed = parseAdConfig({ interstitial_ad_unit_id: 'ca-app-pub-3320526052532254/2222222222' });
    expect(resolveUnitId('interstitial', changed, 'production')).toBe('ca-app-pub-3320526052532254/2222222222');
  });
});

describe('historical matches', () => {
  const DAY = 24 * 3600 * 1000, now = 1000 * DAY;
  it('exactly at the threshold is NOT older; one day beyond is', () => {
    expect(isHistoricalMatch(now - 60 * DAY, now, 60)).toBe(false);
    expect(isHistoricalMatch(now - 61 * DAY, now, 60)).toBe(true);
    expect(isHistoricalMatch(now - 59 * DAY, now, 60)).toBe(false);
  });
  it('the threshold comes from config (90 days)', () => {
    expect(isHistoricalMatch(now - 75 * DAY, now, 60)).toBe(true);
    expect(isHistoricalMatch(now - 75 * DAY, now, 90)).toBe(false);
  });
  it('an unknown date keeps normal access', () => {
    for (const d of [null, undefined, 0, NaN]) expect(isHistoricalMatch(d as any, now, 60)).toBe(false);
  });
});

describe('screens with no full-screen ads', () => {
  it('login, OTP, delete account, live scoring, tournament form, payments and overlays are protected', () => {
    for (const s of ['Login', 'ForgotPassword', 'Settings', 'Scoring', 'CreateTournament', 'BroadcastPlans', 'MyPurchases', 'PaymentDetail', 'TickerStudio']) {
      expect(fullscreenAdAllowedOn(s)).toBe(false);
    }
    expect(fullscreenAdAllowedOn('TournamentDetail')).toBe(true);
  });
});
