// Run with:  node --test functions/payments/
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeRazorpayClient } = require('./razorpayClient');
const { projectMatch, FORBIDDEN_KEYS } = require('./projection');
const { invoiceLines, invoicePdfBuffer } = require('./invoice');

function fakeFetch(responses) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, ...init });
    const r = responses.shift();
    return { ok: r.status < 400, status: r.status, text: async () => JSON.stringify(r.body) };
  };
  f.calls = calls;
  return f;
}

test('razorpay client: order request has the right URL, basic auth, amount and no secret in the body', async () => {
  const f = fakeFetch([{ status: 200, body: { id: 'order_1' } }]);
  const rz = makeRazorpayClient({ keyId: 'rzp_test_abc', keySecret: 'shh', fetchImpl: f });
  const out = await rz.createOrder({ amountPaise: 69900, currency: 'INR', receipt: 'P1' });
  assert.equal(out.id, 'order_1');
  assert.equal(f.calls[0].url, 'https://api.razorpay.com/v1/orders');
  assert.equal(f.calls[0].method, 'POST');
  assert.equal(f.calls[0].headers.Authorization, 'Basic ' + Buffer.from('rzp_test_abc:shh').toString('base64'));
  assert.deepEqual(JSON.parse(f.calls[0].body), { amount: 69900, currency: 'INR', receipt: 'P1', payment_capture: 1 });
  assert.equal(f.calls[0].body.includes('shh'), false);
});
test('razorpay client: fetch payment and refund calls', async () => {
  const f = fakeFetch([{ status: 200, body: { id: 'pay_1', status: 'captured' } }, { status: 200, body: { id: 'rfnd_1' } }]);
  const rz = makeRazorpayClient({ keyId: 'k', keySecret: 's', fetchImpl: f });
  assert.equal((await rz.fetchPayment('pay_1')).status, 'captured');
  assert.equal(f.calls[0].url, 'https://api.razorpay.com/v1/payments/pay_1');
  await rz.refund('pay_1', { amountPaise: 500, notes: { refundId: 'R1' } });
  assert.equal(f.calls[1].url, 'https://api.razorpay.com/v1/payments/pay_1/refund');
  assert.deepEqual(JSON.parse(f.calls[1].body), { amount: 500, speed: 'normal', notes: { refundId: 'R1' } });
});
test('razorpay client: provider errors become short messages without credentials', async () => {
  const f = fakeFetch([{ status: 400, body: { error: { description: 'The amount must be at least INR 1.00' } } }]);
  const rz = makeRazorpayClient({ keyId: 'rzp_test_abc', keySecret: 'topsecret', fetchImpl: f });
  await assert.rejects(rz.createOrder({ amountPaise: 1, currency: 'INR', receipt: 'x' }), (e) => /at least INR 1.00/.test(e.message) && !/topsecret|rzp_test_abc/.test(e.message) && e.status === 400);
});
test('razorpay client: refuses to start without credentials', () => {
  assert.throws(() => makeRazorpayClient({ keyId: '', keySecret: 's' }), /not configured/);
  assert.throws(() => makeRazorpayClient({ keyId: 'k', keySecret: undefined }), /not configured/);
});

const secretMatch = () => ({
  team1: 'CK', team2: 'MX', scorerId: 'uid_secret', createdBy: 'uid_secret', totalOvers: 20, currentInnings: 1, status: 'live',
  tossWinner: 'CK', tossChoice: 'bat', assignedScorerPhone: '9876543210',
  team1Players: [{ id: 0, name: 'Raja', phoneNumber: '9000000001', globalPlayerId: 'G1', isCaptain: true }],
  team2Players: [{ id: 10, name: 'Arun', phoneNumber: '9000000002', globalPlayerId: 'G2' }],
  innings1: { runs: 50, wickets: 1, overs: 6, balls: 2, strikerId: 0, nonStrikerId: 1, currentBowlerId: 10, batsmanStats: { p0: { runs: 20, globalPlayerId: 'G1' } }, bowlerStats: {}, ballHistory: [{ result: '4', over: 5, ball: 1, batsmanId: 0, bowlerId: 10, secret: 'x' }] },
  innings2: null, manOfMatch: { name: 'Raja', playerId: 'G1', mobile: '9' },
});
test('overlay feed: keeps what the graphics need', () => {
  const p = projectMatch(secretMatch(), 'Premier Cup');
  assert.equal(p.team1, 'CK'); assert.equal(p.tournamentName, 'Premier Cup'); assert.equal(p.innings1.runs, 50);
  assert.equal(p.team1Players[0].name, 'Raja'); assert.equal(p.team1Players[0].isCaptain, true);
  assert.equal(p.innings1.ballHistory[0].result, '4');
  assert.equal(p.manOfMatch.name, 'Raja');
});
test('overlay feed: no phone numbers, account ids or other private fields', () => {
  const json = JSON.stringify(projectMatch(secretMatch(), null));
  for (const k of FORBIDDEN_KEYS) assert.equal(json.includes(`"${k}"`), false, `leaked key ${k}`);
  for (const v of ['uid_secret', '9876543210', '9000000001', '9000000002']) assert.equal(json.includes(v), false, `leaked value ${v}`);
  assert.equal(json.includes('"secret"'), false);
});
test('overlay feed: missing match or innings are handled', () => {
  assert.equal(projectMatch(null), null);
  const p = projectMatch({ team1: 'A', team2: 'B' });
  assert.equal(p.innings1, null); assert.equal(p.team1Players.length, 0); assert.equal(p.status, 'scheduled');
});

const inv = (o = {}) => ({
  number: 'CS-2026-000007', issuedAtMs: Date.UTC(2026, 5, 1, 6, 30), docType: 'RECEIPT', testMode: false,
  seller: { brand: 'Cric Scores', legalName: 'A Siva Prasanth', businessType: 'Individual', address: 'Addr', supportContact: null },
  planName: 'One Week', validityHours: 168, matchId: null, basePaise: 69900, taxPaise: 0, totalPaise: 69900, paidAtMs: Date.UTC(2026, 5, 1, 6, 30), orderId: 'order_1', paymentId: 'pay_1', ...o,
});
test('invoice: lines show seller, plan, amount, ids and the no-GST note', () => {
  const t = invoiceLines(inv()).map(([k, v]) => `${k}=${v}`).join('|');
  for (const s of ['PAYMENT RECEIPT', 'CS-2026-000007', 'A Siva Prasanth', 'One Week (168 hours)', 'INR 699.00', 'order_1', 'pay_1', 'No GST']) assert.ok(t.includes(s), s);
  assert.equal(t.includes('GSTIN'), false);
});
test('invoice: test payments are labelled; tax invoices show GSTIN and tax; one-match shows the match', () => {
  assert.ok(invoiceLines(inv({ testMode: true }))[0][0].includes('TEST RECEIPT'));
  const t = invoiceLines(inv({ docType: 'TAX_INVOICE', gstin: '33AAAAA0000A1Z5', basePaise: 10000, taxPaise: 1800, totalPaise: 11800 })).map(([k, v]) => `${k}=${v}`).join('|');
  assert.ok(t.includes('TAX INVOICE') && t.includes('GSTIN=33AAAAA0000A1Z5') && t.includes('Tax=INR 18.00') && t.includes('INR 118.00'));
  assert.ok(invoiceLines(inv({ planName: 'One Match', validityHours: null, matchId: 'M1' })).some(([k, v]) => k === 'Match' && v === 'M1'));
});
test('invoice: the PDF is a real PDF file', async () => {
  const buf = await invoicePdfBuffer(inv({ testMode: true }));
  assert.equal(buf.slice(0, 5).toString(), '%PDF-');
  assert.ok(buf.length > 1000);
});
