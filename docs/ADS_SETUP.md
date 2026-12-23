# Ads: AdMob and Remote Config

## What is built
| Placement | Format | Rule |
|---|---|---|
| Existing bottom slots | Adaptive banner | Only when `ads_enabled` and `banner_ads_enabled` are true and consent allows. Otherwise the slot takes no space. |
| After a tournament is **saved** | Interstitial | Once per creation, never on a failed save, gives up after 6 seconds, then the dashboard opens. |
| Older history reports (custom range, lifetime) | Optional rewarded | Free up to `match_history_ad_threshold_days` (60). Declining keeps recent matches and scorecards. |
| Enhanced PDF (fall of wickets, runs per over, highlights) | Optional rewarded | The normal PDF share is always free and instant. |
| Delete Account, login, OTP, live scoring, tournament form, payments, overlays | **No ads** | |

Removed because they are not approved placements: the OTP ad, the News Feed upload ad, the AI-summary ad, the player-stats ad, the tournament delete ad, the match-complete and share interstitials, and the banner inside the delete dialog.

## Test APK vs Play release
`src/ads/adConfig.ts` → `AD_ENVIRONMENT`:
- `'test'` (this APK): Google's **test** ad units are always used, whatever Remote Config says. No production ad is shown or clicked.
- `'production'` (Play release): units come from Remote Config, only if they belong to publisher `ca-app-pub-3320526052532254`.
Your AdMob App ID is in `app.json`. It is in the APK manifest.

`ads_enabled` is `false` by default. **Do not change it in Firebase until the owner approves.**

## Remote Config
The 10 parameters and defaults are read exactly as published. A bad or missing value falls back to the safe default; the master switch is on only for a real `true`. The app re-reads at start and at most every 6 hours.

## Consent
Google's consent form (UMP) runs after sign-in, never on login/OTP. No ad is requested until it allows. A "Privacy options" row appears in Settings where the law requires it. **Owner decisions still open:** the audience / age settings (is the app for children?), the privacy policy text, and the Play Data Safety form.

## Server-side verification (SSV) of rewards: owner steps
1. Deploy functions. The callback URL is: `https://us-central1-crik-runs.cloudfunctions.net/admobRewardSsv`
2. AdMob → Apps → Cric Scores → the **Rewarded** ad unit → *Server-side verification* → turn on → paste that URL.
3. The function checks Google's signature, the ad unit, the age, the feature and that the transaction was not seen before. It records the reward in `userRewards/{uid}`.
The app unlocks on Google's confirmed "reward earned" and records it once per reward. SSV is the server-side check on top; it does not yet block the app's unlock if the callback is late.

## Analytics
Only whitelisted events and fields are sent (placement, format, a short reason or error code). No phone numbers, OTPs or payment data. Revenue is **not** logged by the app: AdMob is linked to Firebase, which already sends `ad_impression` with value, so logging it again would double-count.

## Tests to run on a phone (with the test APK)
Master flag off; banner off; interstitial off; history and PDF flags off; a banner on each screen; tournament saved with and without an ad; interstitial closed; ad unavailable; rewarded finished and declined; a replayed reward; delete account (no ad); live scoring (no ad); payments (no ad); offline; consent refused; a changed ad unit id; threshold changed to 90.

## Known limits
- Ads can only be tested with the live test ad units. Nothing here proves real revenue or real consent behaviour.
- The reward is held for 24 hours per report, kept on the phone and (when SSV is on) on the server.
- Google Play still needs the Data Safety form, the privacy policy update and the ads declaration.
