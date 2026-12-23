// AdMob server-side verification (SSV) of rewarded ads.
// Google calls our URL after a user truly earned a reward. We check Google's signature, the ad
// unit, the age of the request, and that this transaction was not seen before. Only then is the
// reward recorded for that user and feature. Docs: https://support.google.com/admob/answer/9603226

const crypto = require('crypto');

const REWARD_ACCESS_MS = 24 * 3600 * 1000;
const MAX_AGE_MS = 24 * 3600 * 1000;
const ACTIONS = ['historical_report_unlock', 'enhanced_pdf_export_unlock'];
// The rewarded ad units (production and Google's test unit). Only the number after "/" is compared.
const REWARDED_UNITS = new Set(['5858525705', '5224354917']);
const SAFE_REF = /^[A-Za-z0-9_-]{1,40}$/;

const fail = (code, message) => Object.assign(new Error(message), { code });

/** Splits "a=1&b=2&signature=XYZ&key_id=9" into the signed part and the signature. */
function splitSigned(rawQuery) {
  const i = rawQuery.indexOf('&signature=');
  if (i < 0) throw fail(400, 'Missing signature');
  return { content: rawQuery.slice(0, i), params: new URLSearchParams(rawQuery) };
}

function verifySignature({ content, signature, pem }) {
  try {
    return crypto.verify('sha256', Buffer.from(content), { key: pem, dsaEncoding: 'der' }, Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}

/**
 * Handles one callback. Returns { status: 'GRANTED' | 'DUPLICATE' }. Throws code 400 for anything
 * that must be rejected (so Google/the sender does not treat it as paid).
 *  - rawQuery: the exact query string, unchanged (the signature covers the exact text)
 *  - fetchKeys: () => Promise<{ keys: [{ keyId, pem }] }>  (Google's public keys)
 */
async function handleSsv({ rawQuery, fetchKeys, db, now }) {
  const { content, params } = splitSigned(String(rawQuery || ''));
  const signature = params.get('signature');
  const keyId = params.get('key_id');
  if (!signature || !keyId) throw fail(400, 'Missing signature or key');

  const keys = (await fetchKeys())?.keys ?? [];
  const key = keys.find((k) => String(k.keyId) === String(keyId));
  if (!key) throw fail(400, 'Unknown key');
  if (!verifySignature({ content, signature, pem: key.pem })) throw fail(400, 'Signature is not valid');

  // Signed by Google. Now check it is the right thing, for the right feature, and recent.
  const unit = String(params.get('ad_unit') || '').split('/').pop();
  if (!REWARDED_UNITS.has(unit)) throw fail(400, 'Not a rewarded ad unit of this app');
  const ts = Number(params.get('timestamp'));
  if (!Number.isFinite(ts) || Math.abs(now - ts) > MAX_AGE_MS) throw fail(400, 'Reward is too old');
  const transactionId = params.get('transaction_id');
  const uid = params.get('user_id');
  if (!transactionId || !uid) throw fail(400, 'Missing transaction or user');

  let custom;
  try { custom = JSON.parse(params.get('custom_data') || ''); } catch { throw fail(400, 'Bad feature data'); }
  if (!ACTIONS.includes(custom?.action) || !SAFE_REF.test(String(custom?.ref ?? ''))) throw fail(400, 'Unknown feature');

  // The first time this transaction is seen wins. A replay changes nothing.
  const first = await db.transaction(`adRewardTransactions/${transactionId}`, (cur) => (cur ? undefined : { uid, action: custom.action, atMs: now }));
  if (!first.committed) return { status: 'DUPLICATE' };

  await db.set(`userRewards/${uid}/${custom.action}__${custom.ref}`, {
    action: custom.action, ref: custom.ref, rewardId: transactionId, grantedAtMs: ts, expiresAtMs: ts + REWARD_ACCESS_MS,
  });
  return { status: 'GRANTED' };
}

const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
let cache = { at: 0, keys: null };
/** Google's public keys, kept for an hour. */
async function fetchGoogleKeys(fetchImpl = fetch, now = Date.now()) {
  if (cache.keys && now - cache.at < 3600 * 1000) return cache.keys;
  const res = await fetchImpl(KEYS_URL);
  if (!res.ok) throw new Error('Could not load Google verifier keys');
  cache = { at: now, keys: await res.json() };
  return cache.keys;
}
const resetKeyCache = () => { cache = { at: 0, keys: null }; };

module.exports = { handleSsv, fetchGoogleKeys, resetKeyCache, splitSigned, REWARDED_UNITS, ACTIONS, KEYS_URL, fail };
