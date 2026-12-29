# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Cric Scores: a React Native 0.81 (TypeScript) cricket-scoring Android app, package `com.cricscores.live` (the code namespace is still `com.cricketscorer`), Firebase project `crik-runs`. The README is the default React Native template and has nothing project-specific.

## Commands

| Task | Command |
|---|---|
| Start Metro | `npm start` (debug APKs load JS from it; on a USB phone also run `adb reverse tcp:8081 tcp:8081`) |
| Run on device | `npm run android` |
| Unit tests | `npm test` (Jest). One file: `npx jest src/engine/__tests__/runOutExtended.test.ts`. One test: add `-t "name"` |
| Lint | `npm run lint` |
| Type check | `npx tsc --noEmit` (noisy: many existing errors in `src/utils/firebase.ts` and in test typings; compare against a baseline) |
| Database rules tests | `npm run test:rules` and `npm run test:rules:hardened` (Firebase emulator on ports 9000/9099; fails if another emulator holds them) |
| Cloud Functions tests | `cd functions && node --test payments/` (Node's built-in runner, not Jest) |
| Overlay site tests | `cd web && npm test` |
| Debug APK | `cd android && JAVA_HOME=<JDK 17> ./gradlew :app:assembleDebug` |
| Release APK | same with `:app:assembleRelease` (JS is bundled inside; still signed with the debug keystore) |

- Jest ignores `functions/` and `web/` (`jest.config.js`).
- `__tests__/App.test.tsx` already fails (gesture-handler parse error). Ignore it.
- Gradle needs JDK 17. Under the Apple Claude Code sandbox, Gradle fails with `SocketException: Operation not permitted`, so ask the user to run builds in their own terminal.

## Architecture

**Four deployables share one Firebase project:**
1. App: `App.tsx` (React Navigation stack) plus `src/`.
2. Cloud Functions: `functions/` (v2, Node 24).
3. Overlay site: `web/` (Vite + React), served from `web/dist` by Firebase Hosting at `crik-runs.web.app`. It renders live-stream graphics from a token link.
4. `admin/` and `server/` are separate small apps with their own `package.json`.

**Scoring engine (`src/engine/`).**
- It is pure and event-sourced. A UI action goes through `deriveEvent` (`derive.ts`) to an event, and the reducer (`reduce.ts`) folds events into match state.
- Screens must import from `src/engine` (`index.ts`) only, never from individual engine files.
- Nothing in the engine may import react-native or Firebase. `persistence.ts` is the only boundary to the database.
- Rule sets live in `profiles.ts`.

**Data and auth.**
- `src/utils/firebase.ts` is the main database access layer.
- Phone users have a stable uid `phone_<10 digits>`, minted by the `mintPhoneSessionToken` function. Admins are `admins/<uid> === true`.
- Security rules are `database.rules.json`, with a stricter `database.rules.hardened.json`. Keep the two in sync, and add attack cases to `scripts/rules-test.mjs` when you change either.

**Broadcast plans and payments** (`functions/payments/`, client side in `src/utils/broadcast.ts` and `src/screens/broadcast/`).
- Plans and prices are defined once in `plans.js` (amounts in paise). Do not change prices without the user's approval.
- The backend verifies every payment (checkout HMAC, webhook raw-body signature, a reconciler job) and then writes `entitlements/` and `entitlementSummary/`.
- Those paths are backend-write-only in the rules. The overlay rules require an active entitlement to create or read an overlay token.
- A paid plan must never be unlocked from the Android callback alone.
- The build picks the payment screen: `-PbillingMode=razorpay` (default, direct APK), `play` or `choice` (Play Store builds; `choice` also offers Razorpay). Google Play code: `android/.../billing/`, `src/utils/playBilling.ts`, `functions/payments/play.js`. Razorpay sales made through `choice` are queued in `externalReports/` and sent to Google by `reports.js`. Play product IDs are the plan IDs, and their Play Console prices must match `plans.js`.
- Razorpay secrets (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) live only in Google Secret Manager. Never put them in source, the APK, logs or Remote Config.

**Ads** (`src/ads/`).
- AdMob via `react-native-google-mobile-ads`, configured by 16 Remote Config params in `adConfig.ts`. `ads_enabled` defaults to false.
- The AI Summary reward ad goes through `showRewarded()`. All interstitials go through `showInterstitial(placement)` in `AdService.ts`, which applies the guards in `guards.ts` (minimum gap between ads, and so on).
- `AdPlaceholder.tsx` renders a real banner only when ads are enabled. `AdInterstitial.tsx` is a legacy no-op.
- The AdMob App ID is read from `app.json` (`react-native-google-mobile-ads.android_app_id`), not from the manifest.
- Do not add an `AD_SERVICES_CONFIG` property to the manifest. The ad library no longer ships `gma_ad_services_config`, so pointing at it breaks the build.
- Use the AdMob test unit IDs in `__DEV__`.

**Captain squad and tournaments.** Pure rules are in `src/utils/captainSquad.ts` and Firebase calls in `captainSquadApi.ts`. Pure helpers are kept apart from API code so they can be unit tested, and the same pattern is used for `tournamentStats.ts`, `newsWindow.ts` and `liveStreamBuckets.ts`.

## Conventions and gotchas

- Put new logic in a pure `src/utils/*.ts` module with a test in `src/utils/__tests__/`, and keep screens thin.
- `package-lock.json` and `functions/package-lock.json` must resolve to `https://registry.npmjs.org/`. Internal `npm.apple.com` URLs break Cloud Build with ENOTFOUND.
- OTP SMS and browser redirects need the release SHA-1 and SHA-256 in the Firebase console and an updated `android/app/google-services.json`. Only the debug SHA-1 is registered today.
- Only `docs/RULES_TESTING.md` and `docs/LIVE_TICKER.md` are real how-to docs. `src_structure.txt` is a stale snapshot.
