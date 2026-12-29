// Razorpay sales made through Google Play's choice screen must be reported to Google
// within 24 hours. Payment code only writes a queue record here; a separate scheduled
// function (with the Play service account) sends it and retries until it succeeds.
const createOnce = (store, path, value) => store.transaction(path, (cur) => (cur ? undefined : value));

const queueSale = (store, payment, t) => createOnce(store, `externalReports/${payment.orderId}`, {
  kind: 'sale', orderId: payment.orderId, status: 'pending', attempts: 0, createdAt: t,
  amount: payment.amount, currency: payment.currency,
  token: payment.externalTransactionToken, state: payment.billingState,
});

const queueRefund = (store, payment, refundId, amount, t) => createOnce(store, `externalReports/${payment.orderId}_${refundId}`, {
  kind: 'refund', orderId: payment.orderId, refundId, status: 'pending', attempts: 0, createdAt: t,
  amount, currency: payment.currency, full: amount >= payment.amount,
});

// Prices are what the buyer paid. No GST is charged or shown (same as our invoices), so tax is 0.
const money = (paise, currency) => ({ currency, priceMicros: String(paise * 10000) });

const saleBody = (r) => ({
  originalPreTaxAmount: money(r.amount, r.currency),
  originalTaxAmount: money(0, r.currency),
  transactionTime: new Date(r.createdAt).toISOString(),
  userTaxAddress: { regionCode: 'IN', administrativeArea: r.state },
  oneTimeTransaction: { externalTransactionToken: r.token },
});

const refundBody = (r) => ({
  refundTime: new Date(r.createdAt).toISOString(),
  ...(r.full ? { fullRefund: {} } : { partialRefund: { refundId: r.refundId, refundPreTaxAmount: money(r.amount, r.currency) } }),
});

/** deps = { store, play, now } */
const sendPending = async (deps) => {
  const { store, play, now } = deps;
  const all = (await store.get('externalReports')) || {};
  let sent = 0; let failed = 0;
  // Sales first: Google rejects a refund for a sale it has not heard about.
  const ordered = Object.entries(all).sort(([, a], [, b]) => (a.kind === 'sale' ? 0 : 1) - (b.kind === 'sale' ? 0 : 1));
  for (const [id, r] of ordered) {
    if (r.status !== 'pending') continue;
    if (r.kind === 'refund' && (await store.get(`externalReports/${r.orderId}/status`)) !== 'sent') continue;
    try {
      if (r.kind === 'sale') await play.createExternalTransaction(r.orderId, saleBody(r));
      else await play.refundExternalTransaction(r.orderId, refundBody(r));
    } catch (e) {
      if (!(r.kind === 'sale' && e.status === 409)) { // 409: Google already has this sale
        failed += 1;
        await store.update(`externalReports/${id}`, { attempts: (r.attempts || 0) + 1, lastError: String(e.message).slice(0, 300), lastTriedAt: now() });
        continue;
      }
    }
    sent += 1;
    await store.update(`externalReports/${id}`, { status: 'sent', sentAt: now() });
  }
  return { sent, failed };
};

module.exports = { queueSale, queueRefund, saleBody, refundBody, sendPending };
