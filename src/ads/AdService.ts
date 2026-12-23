// The ONE place that talks to the Google Mobile Ads SDK, Firebase Remote Config and the
// consent form. Screens ask this service; it applies the rules from adConfig.ts / guards.ts.
// Nothing here ever blocks the app: every wait has a time limit, and any failure just means
// "no ad", never an error for the user.

import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AD_DEFAULTS, AdConfig, AD_ENVIRONMENT, Placement, REMOTE_CONFIG_KEYS, adBlockedReason, fullscreenAdAllowedOn, parseAdConfig, resolveUnitId,
} from './adConfig';
import { InterstitialGuard, RewardAction, RewardLedger } from './guards';
import { buildAdEvent } from './analytics';

type State = { config: AdConfig; consentAllowsAds: boolean; consentChecked: boolean; privacyOptionsRequired: boolean };

const LOAD_TIMEOUT_MS = 6000;       // never wait longer than this for an ad to load
const FETCH_EVERY_MS = 6 * 3600 * 1000; // re-read Remote Config at most this often (not on every screen)

let state: State = { config: AD_DEFAULTS, consentAllowsAds: false, consentChecked: false, privacyOptionsRequired: false };
const listeners = new Set<() => void>();
const publish = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };

export const getAdState = () => state;
export function useAdState(): State {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return state;
}

export const interstitialGuard = new InterstitialGuard();
export const rewardLedger = new RewardLedger({ getItem: (k) => AsyncStorage.getItem(k), setItem: (k, v) => AsyncStorage.setItem(k, v) });

// ── Analytics (names and fields are whitelisted in analytics.ts) ──
function track(name: string, placement: Placement, extra?: { reason?: string; code?: number }) {
  const e = buildAdEvent(name, placement, extra);
  if (!e) return;
  try { require('@react-native-firebase/analytics').default().logEvent(e.name, e.params); } catch { /* analytics must never affect ads */ }
}

// ── Remote Config ──
let lastFetchAt = 0;
async function loadRemoteConfig(force = false) {
  if (!force && Date.now() - lastFetchAt < FETCH_EVERY_MS) return;
  lastFetchAt = Date.now();
  try {
    const rc = require('@react-native-firebase/remote-config').default();
    await rc.setConfigSettings({ minimumFetchIntervalMillis: AD_ENVIRONMENT === 'test' ? 60 * 1000 : FETCH_EVERY_MS });
    await rc.setDefaults({
      ads_enabled: false, banner_ads_enabled: true, tournament_rewarded_ads_enabled: false, tournament_interstitial_ads_enabled: true,
      match_history_rewarded_ads_enabled: true, match_history_ad_threshold_days: 60, scorecard_pdf_rewarded_ads_enabled: true,
      banner_ad_unit_id: AD_DEFAULTS.bannerUnitId, rewarded_ad_unit_id: AD_DEFAULTS.rewardedUnitId, interstitial_ad_unit_id: AD_DEFAULTS.interstitialUnitId,
    });
    try { await rc.fetchAndActivate(); } catch { /* offline: the last activated values (or defaults) stay */ }
    const raw: Record<string, unknown> = {};
    for (const k of REMOTE_CONFIG_KEYS) raw[k] = rc.getValue(k).asString();
    publish({ config: parseAdConfig(raw) });
  } catch {
    publish({ config: AD_DEFAULTS }); // no valid configuration: ads stay off
  }
}

// ── Consent (Google's UMP form) and SDK start ──
let started = false;
export async function initAds() {
  if (started) return;
  started = true;
  await loadRemoteConfig(true);
  try {
    const { AdsConsent, AdsConsentPrivacyOptionsRequirementStatus } = require('react-native-google-mobile-ads');
    await AdsConsent.requestInfoUpdate();
    const info = await AdsConsent.loadAndShowConsentFormIfRequired();
    publish({
      consentAllowsAds: !!info.canRequestAds, consentChecked: true,
      privacyOptionsRequired: info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED,
    });
    if (info.canRequestAds) await require('react-native-google-mobile-ads').default().initialize();
  } catch {
    publish({ consentAllowsAds: false, consentChecked: true }); // could not confirm consent: request nothing
  }
  AppState.addEventListener('change', (s) => { if (s === 'active') loadRemoteConfig(); });
}

/** The "Privacy options" screen, for people who may change their consent. */
export async function openPrivacyOptions() {
  try { await require('react-native-google-mobile-ads').AdsConsent.showPrivacyOptionsForm(); } catch { /* nothing to do */ }
}

const blocked = (p: Placement, screen?: string): string | null => {
  if (p !== 'banner' && screen && !fullscreenAdAllowedOn(screen)) return 'protected_screen';
  return adBlockedReason(p, state.config, state.consentAllowsAds);
};

// ── Interstitial after a tournament is saved ──
let interstitialBusy = false;
/**
 * Call AFTER the tournament was saved. Resolves when the ad is closed, or at once if there is no ad
 * (disabled, not ready in time, failed, or already shown). The caller then opens the dashboard.
 */
export async function showTournamentInterstitial(creationId: string): Promise<'shown' | 'skipped'> {
  const p: Placement = 'tournament_interstitial';
  const reason = blocked(p);
  if (reason) { track('ad_blocked', p, { reason }); interstitialGuard.markHandled(creationId); return 'skipped'; }
  if (interstitialBusy || !interstitialGuard.shouldShow(creationId, Date.now())) { interstitialGuard.markHandled(creationId); return 'skipped'; }
  interstitialBusy = true;
  interstitialGuard.markHandled(creationId); // whatever happens, this creation is never offered an ad twice
  try {
    const { InterstitialAd, AdEventType } = require('react-native-google-mobile-ads');
    const ad = InterstitialAd.createForAdRequest(resolveUnitId('interstitial', state.config), { requestNonPersonalizedAdsOnly: false });
    track('ad_requested', p);
    return await new Promise<'shown' | 'skipped'>((resolve) => {
      let done = false;
      const off: Array<() => void> = [];
      const finish = (r: 'shown' | 'skipped') => { if (done) return; done = true; clearTimeout(timer); off.forEach((f) => f()); resolve(r); };
      const timer = setTimeout(() => { track('ad_load_failed', p, { reason: 'timeout' }); finish('skipped'); }, LOAD_TIMEOUT_MS);
      off.push(ad.addAdEventListener(AdEventType.LOADED, () => {
        track('ad_loaded', p);
        // Re-check at the last moment: never show a loaded ad if its flag was turned off meanwhile.
        if (blocked(p)) { finish('skipped'); return; }
        interstitialGuard.markShown(creationId, Date.now());
        track('ad_shown', p);
        ad.show().catch(() => finish('skipped'));
      }));
      off.push(ad.addAdEventListener(AdEventType.CLOSED, () => { track('ad_dismissed', p); finish('shown'); }));
      off.push(ad.addAdEventListener(AdEventType.ERROR, (e: any) => { track('ad_load_failed', p, { code: e?.code }); finish('skipped'); }));
      ad.load();
    });
  } catch {
    return 'skipped';
  } finally {
    interstitialBusy = false;
  }
}

// ── Optional rewarded ads (historical reports and enhanced PDF share ONE ad unit) ──
export type RewardedResult = { status: 'rewarded'; rewardId: string } | { status: 'declined' | 'unavailable' };
let rewardedBusy = false;
const ACTION_PLACEMENT: Record<RewardAction, Placement> = { historical_report_unlock: 'history_rewarded', enhanced_pdf_export_unlock: 'pdf_rewarded' };

/** Can the optional offer be made at all right now? (Use this to decide whether to show the offer.) */
export const canOfferReward = (action: RewardAction, screen?: string) => blocked(ACTION_PLACEMENT[action], screen) === null;

/**
 * Shows a rewarded ad for ONE feature. The reward is given only when Google's SDK confirms the
 * user EARNED it (not for opening or closing the ad). `userId` and the feature are attached so the
 * server callback (admobRewardSsv) can verify the same reward.
 */
export async function showRewarded(action: RewardAction, ref: string, userId: string | null, screen?: string): Promise<RewardedResult> {
  const p = ACTION_PLACEMENT[action];
  const reason = blocked(p, screen);
  if (reason) { track('ad_blocked', p, { reason }); return { status: 'unavailable' }; }
  if (rewardedBusy) return { status: 'unavailable' }; // one ad at a time; a double tap cannot stack ads
  rewardedBusy = true;
  try {
    const { RewardedAd, RewardedAdEventType, AdEventType } = require('react-native-google-mobile-ads');
    const ad = RewardedAd.createForAdRequest(resolveUnitId('rewarded', state.config), {
      requestNonPersonalizedAdsOnly: false,
      serverSideVerificationOptions: { userId: userId ?? undefined, customData: JSON.stringify({ action, ref }) },
    });
    track('ad_requested', p);
    return await new Promise<RewardedResult>((resolve) => {
      let done = false, earned = false;
      const off: Array<() => void> = [];
      const finish = (r: RewardedResult) => { if (done) return; done = true; clearTimeout(timer); off.forEach((f) => f()); resolve(r); };
      const timer = setTimeout(() => { track('ad_load_failed', p, { reason: 'timeout' }); finish({ status: 'unavailable' }); }, LOAD_TIMEOUT_MS);
      off.push(ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        track('ad_loaded', p);
        clearTimeout(timer); // loaded: the user is now watching, so no load timeout applies
        if (blocked(p, screen)) { finish({ status: 'unavailable' }); return; }
        track('ad_shown', p);
        ad.show().catch(() => finish({ status: 'unavailable' }));
      }));
      off.push(ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { earned = true; }));
      off.push(ad.addAdEventListener(AdEventType.CLOSED, () => {
        track('ad_dismissed', p);
        if (earned) { track('ad_reward_completed', p); finish({ status: 'rewarded', rewardId: `${action}:${ref}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}` }); }
        else { track('ad_reward_declined', p); finish({ status: 'declined' }); }
      }));
      off.push(ad.addAdEventListener(AdEventType.ERROR, (e: any) => { track('ad_load_failed', p, { code: e?.code }); finish({ status: 'unavailable' }); }));
      ad.load();
    });
  } catch {
    return { status: 'unavailable' };
  } finally {
    rewardedBusy = false;
  }
}

export const trackBanner = (name: 'ad_loaded' | 'ad_load_failed' | 'ad_shown', code?: number) => track(name, 'banner', code === undefined ? undefined : { code });
