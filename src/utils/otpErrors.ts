// Turns Firebase phone-auth errors into short, plain messages.
// Never includes the phone number or the code in the text.

export function friendlyOtpError(e: any): string {
  const code = String(e?.code ?? '');
  const has = (s: string) => code.includes(s);
  if (has('invalid-phone-number')) return 'This mobile number is not valid. Enter the 10-digit number.';
  if (has('too-many-requests')) return 'Too many OTP requests from this phone. Please wait an hour and try again.';
  if (has('quota-exceeded')) return 'We have reached the SMS limit for today. Please try again tomorrow.';
  if (has('network-request-failed')) return 'No internet. Check your connection and try again.';
  if (has('billing-not-enabled')) return 'SMS is not switched on for this app yet. Please contact support.';
  if (has('operation-not-allowed')) return 'SMS login is not allowed for this region. Please contact support.';
  if (has('captcha-check-failed') || has('missing-client-identifier') || has('app-not-authorized') || has('invalid-app-credential') || has('internal-error'))
    return 'We could not verify this app with Google. Please update Cric Scores from the Play Store and try again.';
  if (has('session-expired') || has('code-expired')) return 'The code has expired. Request a new OTP.';
  if (has('invalid-verification-code')) return 'The code is not correct. Check it and try again.';
  return 'Could not send the OTP. Please try again in a minute.';
}
