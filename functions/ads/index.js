// Cloud Function that receives Google's reward callbacks. Set this URL in AdMob:
// Apps > Cric Scores > Rewarded ad unit > Server-side verification.
const { onRequest } = require('firebase-functions/v2/https');
const { rtdb, nowMs } = require('../shared/rtdb');
const { handleSsv, fetchGoogleKeys } = require('./ssv');

exports.admobRewardSsv = onRequest(async (req, res) => {
  if (req.method !== 'GET') { res.status(405).send('GET only'); return; }
  try {
    const rawQuery = req.url.includes('?') ? req.url.slice(req.url.indexOf('?') + 1) : '';
    const out = await handleSsv({ rawQuery, fetchKeys: () => fetchGoogleKeys(), db: rtdb(), now: nowMs() });
    res.status(200).json({ ok: true, status: out.status });
  } catch (e) {
    if (e.code === 400) { res.status(400).send('Invalid'); return; }
    console.error('ssv error', e.message);
    res.status(500).send('Error'); // Google retries on a non-200
  }
});
