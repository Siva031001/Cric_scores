import { formatRupees, validityText, remainingText, buildCheckoutHtml, parseCheckoutMessage, jsString, PAYMENT_TERMS, ENTITLEMENT_STATUS_TEXT, REFUND_REASONS } from '../broadcast';
import { paymentsAllowed } from '../../constants/distribution';

describe('money', () => {
  it('shows rupees from paise with Indian grouping and no float errors', () => {
    expect(formatRupees(9900)).toBe('₹99');
    expect(formatRupees(29900)).toBe('₹299');
    expect(formatRupees(69900)).toBe('₹699');
    expect(formatRupees(149900)).toBe('₹1,499');
    expect(formatRupees(999900)).toBe('₹9,999');
    expect(formatRupees(10000000)).toBe('₹1,00,000');
    expect(formatRupees(12582)).toBe('₹125.82');
    expect(formatRupees(5)).toBe('₹0.05');
  });
  it('describes each validity', () => {
    expect(validityText({ validityHours: null })).toBe('One selected match');
    expect(validityText({ validityHours: 24 })).toBe('24 hours');
    expect(validityText({ validityHours: 168 })).toBe('7 days');
    expect(validityText({ validityHours: 720 })).toBe('30 days');
    expect(validityText({ validityHours: 8760 })).toBe('365 days');
  });
  it('says how long is left, from the server time given', () => {
    const H = 3600000;
    expect(remainingText(11 * 24 * H, 0)).toBe('11 days left');
    expect(remainingText(26 * H, 0)).toBe('1 day 2 hours left');
    expect(remainingText(5 * H, 0)).toBe('5 hours left');
    expect(remainingText(30 * 60000, 0)).toBe('30 minutes left');
    expect(remainingText(10, 10)).toBe('Expired');
  });
});

describe('checkout page', () => {
  const html = buildCheckoutHtml({ keyId: 'rzp_test_abc', orderId: 'order_1', amountPaise: 69900, planName: 'One Week' });
  it('loads Razorpay checkout and passes only the public key, the order and the amount', () => {
    expect(html).toContain('https://checkout.razorpay.com/v1/checkout.js');
    expect(html).toContain('"rzp_test_abc"');
    expect(html).toContain('order_id:"order_1"');
    expect(html).toContain('amount:69900');
    expect(html).toContain('currency:"INR"');
  });
  it('cannot be broken out of by a hostile plan name', () => {
    const evil = buildCheckoutHtml({ keyId: 'k', orderId: 'o', amountPaise: 1, planName: '</script><script>alert(1)</script>' });
    expect(evil.match(/<script>/g)?.length).toBe(1);
    expect(evil).not.toContain('</script><script>alert');
    expect(jsString('a</script>b')).toBe('"a\\u003c/script\\u003eb"');
  });
  it('contains no secret-looking material', () => {
    expect(html).not.toMatch(/secret/i);
  });
});

describe('messages from checkout', () => {
  it('accepts a real success message', () => {
    expect(parseCheckoutMessage(JSON.stringify({ type: 'success', orderId: 'o', paymentId: 'p', signature: 's' }))).toEqual({ type: 'success', orderId: 'o', paymentId: 'p', signature: 's' });
  });
  it('success needs all three ids', () => {
    expect(parseCheckoutMessage(JSON.stringify({ type: 'success', orderId: 'o', paymentId: 'p' }))).toBeNull();
    expect(parseCheckoutMessage(JSON.stringify({ type: 'success', orderId: '', paymentId: 'p', signature: 's' }))).toBeNull();
    expect(parseCheckoutMessage(JSON.stringify({ type: 'success', orderId: 5, paymentId: 'p', signature: 's' }))).toBeNull();
  });
  it('handles failed and dismissed, and ignores junk', () => {
    expect(parseCheckoutMessage(JSON.stringify({ type: 'failed', description: 'Card declined' }))).toEqual({ type: 'failed', description: 'Card declined' });
    expect(parseCheckoutMessage(JSON.stringify({ type: 'failed' }))?.type).toBe('failed');
    expect(parseCheckoutMessage('{"type":"dismissed"}')).toEqual({ type: 'dismissed' });
    for (const junk of ['', 'nope', '{}', 'null', '[]', JSON.stringify({ type: 'hack' })]) expect(parseCheckoutMessage(junk)).toBeNull();
  });
});

describe('text and rules for screens', () => {
  it('terms say one-time, no auto-renew, refund review and consumer rights', () => {
    const t = PAYMENT_TERMS.join(' ');
    expect(t).toMatch(/one-time/i);
    expect(t).toMatch(/does not renew/i);
    expect(t).toMatch(/48 hours/);
    expect(t).toMatch(/consumer/i);
  });
  it('entitlement status text', () => {
    expect(ENTITLEMENT_STATUS_TEXT({ status: 'ACTIVE', expiresAtMs: 100 }, 50)).toBe('Active');
    expect(ENTITLEMENT_STATUS_TEXT({ status: 'ACTIVE', expiresAtMs: 100 }, 100)).toBe('Expired');
    expect(ENTITLEMENT_STATUS_TEXT({ status: 'REFUNDED', revoked: true }, 0)).toBe('Revoked (refunded)');
  });
  it('refund reasons match the server list', () => {
    expect(REFUND_REASONS.map((r) => r.id).sort()).toEqual(['ACTIVATION_FAILED', 'CHANGE_OF_MIND', 'DUPLICATE_PAYMENT', 'FEATURE_NOT_WORKING', 'OTHER', 'TECHNICAL_ISSUE', 'WRONG_PLAN']);
  });
  it('payments are off in the Google Play build and on in the direct build', () => {
    expect(paymentsAllowed('direct')).toBe(true);
    expect(paymentsAllowed('play')).toBe(false);
  });
});
