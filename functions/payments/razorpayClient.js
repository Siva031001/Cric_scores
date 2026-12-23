// Thin Razorpay REST client using Node's built-in fetch (no extra dependency).
// The key id and secret are passed in from Firebase's secret store at run time;
// they are never written to code, config files or the repository.
// Docs: https://razorpay.com/docs/api/

const BASE = 'https://api.razorpay.com/v1';

function makeRazorpayClient({ keyId, keySecret, fetchImpl = fetch }) {
  if (!keyId || !keySecret) throw new Error('Razorpay credentials are not configured');
  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  async function call(method, path, body) {
    const res = await fetchImpl(BASE + path, {
      method,
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* keep null */ }
    if (!res.ok) {
      // Keep Razorpay's reason, but never echo credentials or the full response.
      const reason = json?.error?.description || `HTTP ${res.status}`;
      const err = new Error(`Razorpay: ${reason}`);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  return {
    createOrder: ({ amountPaise, currency, receipt }) => call('POST', '/orders', { amount: amountPaise, currency, receipt, payment_capture: 1 }),
    fetchPayment: (paymentId) => call('GET', `/payments/${encodeURIComponent(paymentId)}`),
    refund: (paymentId, { amountPaise, notes }) => call('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, speed: 'normal', notes }),
  };
}

module.exports = { makeRazorpayClient, BASE };
