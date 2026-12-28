// The 16 Remote Config parameters for ads, with safe defaults.
// Ads stay OFF until ads_enabled is switched on in the Firebase console.

export interface AdConfig {
  ads_enabled: boolean;
  banner_ads_enabled: boolean;
  tournament_interstitial_ads_enabled: boolean;
  match_history_interstitial_ads_enabled: boolean;
  scorecard_pdf_interstitial_ads_enabled: boolean;
  news_poster_interstitial_ads_enabled: boolean;
  lifetime_stats_interstitial_ads_enabled: boolean;
  custom_range_stats_interstitial_ads_enabled: boolean;
  match_history_ad_threshold_days: number;
  tournament_rewarded_ads_enabled: boolean;
  match_history_rewarded_ads_enabled: boolean;
  scorecard_pdf_rewarded_ads_enabled: boolean;
  ai_summary_rewarded_ads_enabled: boolean;
  banner_ad_unit_id: string;
  interstitial_ad_unit_id: string;
  rewarded_ad_unit_id: string;
}

// Unit IDs are public identifiers (not secrets).
export const AD_DEFAULTS: AdConfig = {
  ads_enabled: false,
  banner_ads_enabled: true,
  tournament_interstitial_ads_enabled: true,
  match_history_interstitial_ads_enabled: true,
  scorecard_pdf_interstitial_ads_enabled: true,
  news_poster_interstitial_ads_enabled: true,
  lifetime_stats_interstitial_ads_enabled: true,
  custom_range_stats_interstitial_ads_enabled: true,
  match_history_ad_threshold_days: 60,
  tournament_rewarded_ads_enabled: false,
  match_history_rewarded_ads_enabled: false,
  scorecard_pdf_rewarded_ads_enabled: false,
  ai_summary_rewarded_ads_enabled: true,
  banner_ad_unit_id: 'ca-app-pub-3320526052532254/1009202904',
  interstitial_ad_unit_id: 'ca-app-pub-3320526052532254/8797027738',
  rewarded_ad_unit_id: 'ca-app-pub-3320526052532254/5858525705',
};

export type InterstitialPlacement =
  | 'tournament' | 'match_history' | 'scorecard_pdf' | 'lifetime_stats' | 'custom_range_stats' | 'news_poster';

export const PLACEMENT_FLAG: Record<InterstitialPlacement, keyof AdConfig> = {
  tournament: 'tournament_interstitial_ads_enabled',
  match_history: 'match_history_interstitial_ads_enabled',
  scorecard_pdf: 'scorecard_pdf_interstitial_ads_enabled',
  lifetime_stats: 'lifetime_stats_interstitial_ads_enabled',
  custom_range_stats: 'custom_range_stats_interstitial_ads_enabled',
  news_poster: 'news_poster_interstitial_ads_enabled',
};

/** Reads every key from a Remote Config-like getter; bad or missing values fall back to defaults. */
export function parseAdConfig(get: (key: string) => { asBoolean(): boolean; asNumber(): number; asString(): string; getSource?(): string } | undefined): AdConfig {
  const out: any = { ...AD_DEFAULTS };
  (Object.keys(AD_DEFAULTS) as (keyof AdConfig)[]).forEach((k) => {
    let v: any;
    try { v = get(k); } catch { v = undefined; }
    if (!v || v.getSource?.() === 'static') return; // not fetched: keep default
    const d = AD_DEFAULTS[k];
    if (typeof d === 'boolean') out[k] = v.asBoolean();
    else if (typeof d === 'number') { const n = v.asNumber(); if (Number.isFinite(n) && n >= 0) out[k] = n; }
    else { const s = String(v.asString() ?? '').trim(); if (/^ca-app-pub-\d+\/\d+$/.test(s)) out[k] = s; }
  });
  return out as AdConfig;
}

/** Is this placement allowed to show right now? */
export const isPlacementEnabled = (c: AdConfig, p: InterstitialPlacement): boolean =>
  c.ads_enabled && !!c[PLACEMENT_FLAG[p]];

/** Match History: only matches older than the threshold get an interstitial. */
export const needsHistoryAd = (matchTimeMs: number, c: AdConfig, now = Date.now()): boolean =>
  now - matchTimeMs > c.match_history_ad_threshold_days * 86_400_000;
