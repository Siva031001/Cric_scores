// Ad analytics events. Only the names and fields listed here can be sent, so no phone number,
// OTP, payment detail or other personal data can ever reach analytics by accident.
//
// Revenue is NOT logged here. AdMob is linked to Firebase with impression-level revenue on, so
// Google already sends `ad_impression` with value and currency. Sending it again would count
// the revenue twice.

export type AdEventName = 'ad_requested' | 'ad_loaded' | 'ad_load_failed' | 'ad_shown' | 'ad_dismissed' | 'ad_reward_completed' | 'ad_reward_declined' | 'ad_blocked';
export type AdPlacementName = 'banner' | 'tournament_interstitial' | 'history_rewarded' | 'pdf_rewarded';

const NAMES: AdEventName[] = ['ad_requested', 'ad_loaded', 'ad_load_failed', 'ad_shown', 'ad_dismissed', 'ad_reward_completed', 'ad_reward_declined', 'ad_blocked'];
const PLACEMENTS: AdPlacementName[] = ['banner', 'tournament_interstitial', 'history_rewarded', 'pdf_rewarded'];
// Short machine words only (a code, never free text).
const REASON_RE = /^[a-z0-9_]{1,40}$/;

export type AdEvent = { name: AdEventName; params: { placement: AdPlacementName; ad_format: 'banner' | 'interstitial' | 'rewarded'; reason?: string; code?: number } };

const FORMAT: Record<AdPlacementName, AdEvent['params']['ad_format']> = {
  banner: 'banner', tournament_interstitial: 'interstitial', history_rewarded: 'rewarded', pdf_rewarded: 'rewarded',
};

/** Builds an event, or null if anything is not on the allowed list. */
export function buildAdEvent(name: string, placement: string, extra?: { reason?: string; code?: number }): AdEvent | null {
  if (!NAMES.includes(name as AdEventName) || !PLACEMENTS.includes(placement as AdPlacementName)) return null;
  const p = placement as AdPlacementName;
  const params: AdEvent['params'] = { placement: p, ad_format: FORMAT[p] };
  if (extra?.reason !== undefined) { if (!REASON_RE.test(extra.reason)) return null; params.reason = extra.reason; }
  if (extra?.code !== undefined && Number.isInteger(extra.code)) params.code = extra.code;
  return { name: name as AdEventName, params };
}
