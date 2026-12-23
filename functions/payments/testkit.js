// Test helpers only: an in-memory stand-in for the Realtime Database and a fake Razorpay.
const crypto = require('node:crypto');

function fakeDb(seed = {}) {
  const data = JSON.parse(JSON.stringify(seed));
  const get = (p) => p.split('/').reduce((o, k) => (o == null ? undefined : o[k]), data) ?? null;
  const put = (p, v) => {
    const keys = p.split('/'); let o = data;
    keys.slice(0, -1).forEach((k) => { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; });
    if (v === null) delete o[keys[keys.length - 1]]; else o[keys[keys.length - 1]] = JSON.parse(JSON.stringify(v));
  };
  return {
    data,
    get: async (p) => { await Promise.resolve(); return get(p); },
    set: async (p, v) => { put(p, v); },
    update: async (o) => { Object.entries(o).forEach(([p, v]) => put(p, v)); },
    // Atomic read-modify-write (no await between read and write, like the real database).
    transaction: async (p, fn) => {
      await Promise.resolve();
      const cur = get(p);
      const next = fn(cur === null ? null : JSON.parse(JSON.stringify(cur)));
      if (next === undefined) return { committed: false, value: cur };
      put(p, next);
      return { committed: true, value: next };
    },
  };
}

function fakeRz(payment = {}, opts = {}) {
  const calls = { orders: [], refunds: [] };
  const prefix = opts.prefix || '';
  return {
    calls,
    createOrder: async (o) => { calls.orders.push(o); return { id: 'order_' + prefix + calls.orders.length }; },
    fetchPayment: async (id) => ({ id, order_id: 'order_' + prefix + '1', status: 'captured', amount: 69900, currency: 'INR', ...payment }),
    refund: async (paymentId, o) => {
      if (opts.refundFails) throw new Error('provider says no');
      calls.refunds.push({ paymentId, ...o });
      return { id: 'rfnd_' + calls.refunds.length };
    },
  };
}

const KEY_SECRET = 'test_key_secret_for_unit_tests';
const WH_SECRET = 'test_webhook_secret_for_unit_tests';
const sign = (orderId, paymentId) => crypto.createHmac('sha256', KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
const whSig = (raw) => crypto.createHmac('sha256', WH_SECRET).update(raw).digest('hex');
const webhook = (event, id) => { const raw = JSON.stringify(event); return { rawBody: raw, signature: whSig(raw), webhookSecret: WH_SECRET, event, eventId: id }; };

module.exports = { fakeDb, fakeRz, KEY_SECRET, WH_SECRET, sign, whSig, webhook };
