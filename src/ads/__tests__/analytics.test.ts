import { buildAdEvent } from '../analytics';

describe('ad analytics events', () => {
  it('names the placement and the format, so the shared Rewarded unit can be told apart', () => {
    expect(buildAdEvent('ad_shown', 'history_rewarded')).toEqual({ name: 'ad_shown', params: { placement: 'history_rewarded', ad_format: 'rewarded' } });
    expect(buildAdEvent('ad_shown', 'pdf_rewarded')?.params.placement).toBe('pdf_rewarded');
    expect(buildAdEvent('ad_shown', 'pdf_rewarded')?.params.ad_format).toBe('rewarded');
    expect(buildAdEvent('ad_loaded', 'tournament_interstitial')?.params.ad_format).toBe('interstitial');
    expect(buildAdEvent('ad_loaded', 'banner')?.params.ad_format).toBe('banner');
  });
  it('carries a short reason code and an error code, nothing else', () => {
    const e = buildAdEvent('ad_load_failed', 'banner', { reason: 'no_fill', code: 3 })!;
    expect(e.params).toEqual({ placement: 'banner', ad_format: 'banner', reason: 'no_fill', code: 3 });
  });
  it('refuses free text, so personal data cannot slip in', () => {
    for (const bad of ['call me on 9876543210', 'OTP 123456', 'Razorpay pay_ABC', 'a b', '', 'x'.repeat(50), 'A_B']) {
      expect(buildAdEvent('ad_blocked', 'banner', { reason: bad })).toBeNull();
    }
  });
  it('refuses unknown events and placements', () => {
    expect(buildAdEvent('purchase', 'banner')).toBeNull();
    expect(buildAdEvent('ad_shown', 'login_screen')).toBeNull();
  });
  it('never sends a revenue event (Firebase already does, via the AdMob link)', () => {
    expect(buildAdEvent('ad_revenue', 'banner')).toBeNull();
    expect(buildAdEvent('ad_impression', 'banner')).toBeNull();
  });
});
