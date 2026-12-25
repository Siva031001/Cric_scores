import { AD_DEFAULTS, parseAdConfig, isPlacementEnabled, needsHistoryAd } from '../adConfig';
import { blockReason, markShown, newGuardState, MIN_GAP_MS } from '../guards';

const val = (v: any, source = 'remote') => ({ asBoolean: () => v === true || v === 'true', asNumber: () => Number(v), asString: () => String(v), getSource: () => source });

describe('ad config', () => {
  it('has the 15 parameters with ads off by default', () => {
    expect(Object.keys(AD_DEFAULTS).length).toBe(15);
    expect(AD_DEFAULTS.ads_enabled).toBe(false);
    expect(AD_DEFAULTS.match_history_ad_threshold_days).toBe(60);
    expect(AD_DEFAULTS.tournament_rewarded_ads_enabled).toBe(false);
  });
  it('uses fetched values, ignores bad ones and static defaults', () => {
    const c = parseAdConfig((k) => k === 'ads_enabled' ? val(true) : k === 'match_history_ad_threshold_days' ? val('abc') : k === 'banner_ad_unit_id' ? val('hack') : undefined);
    expect(c.ads_enabled).toBe(true);
    expect(c.match_history_ad_threshold_days).toBe(60);
    expect(c.banner_ad_unit_id).toBe(AD_DEFAULTS.banner_ad_unit_id);
    expect(parseAdConfig(() => val(true, 'static')).ads_enabled).toBe(false);
  });
  it('master switch beats placement switch', () => {
    expect(isPlacementEnabled({ ...AD_DEFAULTS, ads_enabled: false }, 'lifetime_stats')).toBe(false);
    expect(isPlacementEnabled({ ...AD_DEFAULTS, ads_enabled: true }, 'lifetime_stats')).toBe(true);
    expect(isPlacementEnabled({ ...AD_DEFAULTS, ads_enabled: true, custom_range_stats_interstitial_ads_enabled: false }, 'custom_range_stats')).toBe(false);
  });
  it('only matches older than 60 days need an ad', () => {
    const day = 86_400_000, now = 100 * day;
    expect(needsHistoryAd(now - 59 * day, AD_DEFAULTS, now)).toBe(false);
    expect(needsHistoryAd(now - 61 * day, AD_DEFAULTS, now)).toBe(true);
  });
});

describe('ad guards', () => {
  it('blocks overlap, rapid repeats and repeats for the same key', () => {
    const st = newGuardState();
    expect(blockReason(st, 1_000_000)).toBeNull();
    markShown(st, 1_000_000, 'k');
    expect(blockReason(st, 1_000_000 + 1000)).toBe('too-soon');
    expect(blockReason(st, 1_000_000 + MIN_GAP_MS + 1, 'k')).toBe('already-shown-for-this-view');
    expect(blockReason(st, 1_000_000 + MIN_GAP_MS + 1, 'other')).toBeNull();
    st.showing = true;
    expect(blockReason(st, 9e9)).toBe('another-ad-showing');
  });
});
