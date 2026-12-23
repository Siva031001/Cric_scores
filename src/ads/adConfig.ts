// Advertisement settings and the decisions built on them. Pure functions: no SDK, no
// network. Remote Config supplies the values; this file validates them and decides what
// may be shown. If anything is missing or invalid, ads stay OFF.

// The owner's AdMob publisher. A unit id from a different publisher is never accepted from
// Remote Config, so a typo or a bad edit cannot send ads (and revenue) elsewhere.
export const PUBLISHER_ID = 'ca-app-pub-3320526052532254';

// Production ad units, used only as the in-app fallback for the Play Store release.
export const PROD_UNITS = {
  banner: 'ca-app-pub-3320526052532254/1009202904',
  rewarded: 'ca-app-pub-3320526052532254/5858525705',
  interstitial: 'ca-app-pub-3320526052532254/8797027738',
} as const;

// 'test'       = this direct / test APK. Google's test ad units are used, whatever Remote Config says,
//                so no production ad is ever shown or clicked while testing.
// 'production' = the Play Store release. Units come from Remote Config (with PROD_UNITS as fallback).
export type AdEnvironment = 'test' | 'production';
export const AD_ENVIRONMENT: AdEnvironment = 'test';

export const REMOTE_CONFIG_KEYS = [
  'ads_enabled', 'banner_ads_enabled', 'tournament_rewarded_ads_enabled', 'tournament_interstitial_ads_enabled',
  'match_history_rewarded_ads_enabled', 'match_history_ad_threshold_days', 'scorecard_pdf_rewarded_ads_enabled',
  'banner_ad_unit_id', 'rewarded_ad_unit_id', 'interstitial_ad_unit_id',
] as const;

export type AdConfig = {
  adsEnabled: boolean; bannerEnabled: boolean; tournamentRewardedEnabled: boolean; tournamentInterstitialEnabled: boolean;
  historyRewardedEnabled: boolean; historyThresholdDays: number; pdfRewardedEnabled: boolean;
  bannerUnitId: string; rewardedUnitId: string; interstitialUnitId: string;
};

/** Safe starting values (the owner's published defaults). The master switch is OFF. */
export const AD_DEFAULTS: AdConfig = {
  adsEnabled: false, bannerEnabled: true, tournamentRewardedEnabled: false, tournamentInterstitialEnabled: true,
  historyRewardedEnabled: true, historyThresholdDays: 60, pdfRewardedEnabled: true,
  bannerUnitId: PROD_UNITS.banner, rewardedUnitId: PROD_UNITS.rewarded, interstitialUnitId: PROD_UNITS.interstitial,
};

const asBool = (v: unknown, fallback: boolean): boolean => {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') { const t = v.trim().toLowerCase(); if (t === 'true') return true; if (t === 'false') return false; }
  return fallback;
};
const asDays = (v: unknown, fallback: number): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 3650 ? n : fallback;
};
const UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;
const asUnit = (v: unknown, fallback: string): string =>
  typeof v === 'string' && UNIT_RE.test(v.trim()) && v.trim().startsWith(PUBLISHER_ID + '/') ? v.trim() : fallback;

/**
 * Turns raw Remote Config values into a checked AdConfig. Each bad or missing value falls back to
 * the safe default on its own, and `adsEnabled` is true only for a real boolean true.
 */
export function parseAdConfig(raw: Record<string, unknown> | null | undefined): AdConfig {
  const r = raw ?? {};
  return {
    adsEnabled: asBool(r.ads_enabled, AD_DEFAULTS.adsEnabled),
    bannerEnabled: asBool(r.banner_ads_enabled, AD_DEFAULTS.bannerEnabled),
    tournamentRewardedEnabled: asBool(r.tournament_rewarded_ads_enabled, AD_DEFAULTS.tournamentRewardedEnabled),
    tournamentInterstitialEnabled: asBool(r.tournament_interstitial_ads_enabled, AD_DEFAULTS.tournamentInterstitialEnabled),
    historyRewardedEnabled: asBool(r.match_history_rewarded_ads_enabled, AD_DEFAULTS.historyRewardedEnabled),
    historyThresholdDays: asDays(r.match_history_ad_threshold_days, AD_DEFAULTS.historyThresholdDays),
    pdfRewardedEnabled: asBool(r.scorecard_pdf_rewarded_ads_enabled, AD_DEFAULTS.pdfRewardedEnabled),
    bannerUnitId: asUnit(r.banner_ad_unit_id, AD_DEFAULTS.bannerUnitId),
    rewardedUnitId: asUnit(r.rewarded_ad_unit_id, AD_DEFAULTS.rewardedUnitId),
    interstitialUnitId: asUnit(r.interstitial_ad_unit_id, AD_DEFAULTS.interstitialUnitId),
  };
}

export type Placement = 'banner' | 'tournament_interstitial' | 'history_rewarded' | 'pdf_rewarded';

/** Why an ad may not be requested (null = allowed). The master switch always wins. */
export function adBlockedReason(placement: Placement, cfg: AdConfig, consentAllowsAds: boolean): string | null {
  if (!cfg.adsEnabled) return 'ads_disabled';       // master flag: no individual flag can override it
  if (!consentAllowsAds) return 'no_consent';        // never request without permission
  switch (placement) {
    case 'banner': return cfg.bannerEnabled ? null : 'banner_disabled';
    case 'tournament_interstitial': return cfg.tournamentInterstitialEnabled ? null : 'tournament_interstitial_disabled';
    case 'history_rewarded': return cfg.historyRewardedEnabled ? null : 'history_rewarded_disabled';
    case 'pdf_rewarded': return cfg.pdfRewardedEnabled ? null : 'pdf_rewarded_disabled';
  }
}
export const canRequestAd = (p: Placement, cfg: AdConfig, consent: boolean) => adBlockedReason(p, cfg, consent) === null;

// Google's published test units. Used in the test APK; never a production unit.
export const TEST_UNITS = {
  banner: 'ca-app-pub-3940256099942544/9214589741',     // adaptive banner test unit
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
} as const;

export type UnitKind = 'banner' | 'rewarded' | 'interstitial';
export function resolveUnitId(kind: UnitKind, cfg: AdConfig, env: AdEnvironment = AD_ENVIRONMENT): string {
  if (env === 'test') return TEST_UNITS[kind];
  return kind === 'banner' ? cfg.bannerUnitId : kind === 'rewarded' ? cfg.rewardedUnitId : cfg.interstitialUnitId;
}

/** A match is "historical" when it is OLDER than the threshold (exactly at the threshold is not). */
export function isHistoricalMatch(matchTimeMs: number | null | undefined, nowMs: number, thresholdDays: number): boolean {
  if (!matchTimeMs || !Number.isFinite(matchTimeMs)) return false; // unknown date: keep normal access
  return nowMs - matchTimeMs > thresholdDays * 24 * 3600 * 1000;
}

// Screens where a full-screen ad must never appear (login, OTP, deletion, live scoring, payments...).
export const NO_FULLSCREEN_ADS_ON = [
  'Login', 'ForgotPassword', 'OTP', 'Register', 'Settings', 'Scoring', 'CreateTournament',
  'BroadcastPlans', 'MyPurchases', 'PaymentDetail', 'TickerStudio',
] as const;
export const fullscreenAdAllowedOn = (screen: string) => !(NO_FULLSCREEN_ADS_ON as readonly string[]).includes(screen);
