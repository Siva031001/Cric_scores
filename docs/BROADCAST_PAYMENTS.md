# Live Score Broadcast: plans, payments, receipts, refunds

## How it works (short)
1. **Free preview** (templates, designs, fonts, colours, quick styles, language, cards) uses **sample data**. It needs no plan and works after a plan ends.
2. **Production overlay link** and **live data** need a plan. The server checks it, not the app.
3. The phone never decides anything. It asks the server, which:
   - sets the price from `config/broadcastPlans` and creates the Razorpay order,
   - checks the payment signature **and** asks Razorpay if the payment was captured, for the right amount,
   - starts the plan once (an atomic claim), stores a price snapshot, and issues the receipt.
4. The overlay page reads only `overlayFeed/{token}`. The server fills that node while the owner has a valid plan for the match and **removes it** the moment the plan ends, is refunded, or the match is finalised (One Match).

## Plans (approved launch prices, in paise)
| Plan | Price | Validity |
|---|---|---|
| One Match | 9,900 (₹99) | one match; ends when it is finalised |
| One Day | 29,900 (₹299) | 24 hours |
| One Week | 69,900 (₹699) | 168 hours |
| One Month | 1,49,900 (₹1,499) | 720 hours |
| One Year | 9,99,900 (₹9,999) | 8,760 hours |

Prices live in the database at `config/broadcastPlans/{PLAN_ID}/pricePaise` (whole paise, 1 to 1,00,00,000). Change them in the Firebase console, no app release. A bad value is rejected, never silently replaced. Old purchases keep their own price snapshot and receipt.
Plan ids: `ONE_MATCH`, `ONE_DAY`, `ONE_WEEK`, `ONE_MONTH`, `ONE_YEAR`.

Time plans stack: a new plan starts when the current one ends (4 days left + One Week = 11 days). A valid time plan covers every match, so no One Match purchase is needed.

## One-time setup (the owner does this)
Do **not** put these values in the app, the repository, a document or Remote Config.

1. Set the three secrets in your own Terminal (the CLI asks you to type each value):
   ```
   firebase functions:secrets:set RAZORPAY_KEY_ID
   firebase functions:secrets:set RAZORPAY_KEY_SECRET
   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
   ```
   Use the **Test Mode** values for now.
2. Deploy: `firebase deploy --only functions,database,storage,hosting`
3. Razorpay Dashboard (Test Mode) → Webhooks → add:
   - URL: `https://us-central1-crik-runs.cloudfunctions.net/razorpayWebhook`
   - Secret: the same webhook secret you set above
   - Events: `payment.captured`, `payment.failed`, `refund.created`, `refund.processed`, `refund.failed`
4. Make yourself the owner (can review refunds): in the database add `admins/<your uid>` = `true`.
5. Optional seller details (defaults are already filled in): `config/seller` = `{ legalName, address, supportContact, gstin }`.
6. Tax: leave `config/tax` empty. While empty (or in Test Mode) every document is a **receipt**, no GST is added, and no GSTIN is assumed. Only after your accountant confirms: `config/tax` = `{ "mode": "TAX_INVOICE", "gstin": "...", "ratePercent": ... }`.

> The Razorpay key id, key secret and webhook secret were pasted into a chat while this was built. They are Test Mode keys, but please regenerate them in the Razorpay Dashboard and set the new values with the commands above.

## Receipts
- Numbered `CS-<year>-<6 digits>` from a counter that never repeats. Issued once, never changed.
- Shown in My Purchases → a purchase → "View / Share Invoice or Receipt (PDF)".
- A Test Mode payment is always marked "TEST RECEIPT (not a tax invoice)".

## Refunds (owner policy, built in)
Nothing is automatic. The user asks; the owner approves or rejects in My Purchases ("Refund requests to review").
- One Day: ask within 24 hours and before it ends. One Week / Month / Year: within 48 hours, unused. One Match: before it is used.
- "Use" = the first time live match data was delivered to the production overlay. Preview, choosing a match, or copying a link is not use.
- Duplicate payment and "paid but not started": full refund claim. Technical problems: reviewed one by one.
- A refund is capped at the amount captured less earlier and pending refunds.
- Only a **fully processed** refund (confirmed by Razorpay) revokes that purchase's plan. Partial, pending, rejected and failed refunds do not. Other purchases are kept.

## Google Play: NOT ready
Google Play's payments policy generally requires Google Play Billing for digital features sold inside an app. A Razorpay-only checkout inside the Play version is not compliant, so:
- `src/constants/distribution.ts` has `DISTRIBUTION = 'direct'` for this test / direct APK. Checkout works.
- For the Play Store build set it to `'play'`. Checkout is then **off** and the plans screen says purchases are not available yet.
- Before launch on Play you must add Google Play Billing (products for the 5 plans, purchase verification with the Google Play Developer API on the server) or confirm an eligible alternative billing arrangement. This is not built.

## Known limits
- Checkout runs in a WebView with Razorpay's web checkout. The native Razorpay SDK handles UPI apps better and is recommended before launch.
- The overlay page reads `overlayFeed` only, but the scorer's `matches` record is still readable by any signed-in user (existing rule). Only the overlay path is gated.
- Refund "usage" is detected when live data is delivered, which is a close, not perfect, stand-in for "someone watched".
- No invoice email. Receipts are viewed and shared from the app.

## Before live payments
Test in Test Mode: a payment, a failed payment, closing the app mid-payment, a duplicate webhook, a full and a partial refund, a refund started from the Razorpay Dashboard, an expired plan, and One Match ending. Do not switch to Live keys until you confirm.
