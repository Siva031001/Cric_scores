// How this build is distributed. Payments are decided by this, not by a runtime switch a
// user could flip.
//
//  'direct' = a test or direct-install APK. Razorpay checkout is allowed (Test Mode for now).
//  'play'   = the Google Play Store build. Razorpay-only purchase of a digital feature is NOT
//             compliant with Google Play's payments policy, so checkout stays OFF until a
//             Google Play Billing flow (with server-side verification) is added.
//
// Change this to 'play' when building the Store release. See docs/BROADCAST_PAYMENTS.md.
export type Distribution = 'direct' | 'play';
export const DISTRIBUTION: Distribution = 'direct';

export const paymentsAllowed = (d: Distribution = DISTRIBUTION) => d === 'direct';
