// Entitlement rules. Pure: the caller passes the SERVER time (nowMs), never a
// device clock. Each paid plan is its own entitlement record, kept separate from
// the payment record, so a refund can revoke exactly one purchase.

const { HOUR_MS } = require('./plans');

/** New expiry for a time plan. It is added after the current expiry, never overwriting it. */
function timePlanExpiry({ nowMs, currentExpiryMs, hours }) {
  if (!Number.isFinite(hours) || hours <= 0) throw new Error('hours must be positive');
  const start = currentExpiryMs && currentExpiryMs > nowMs ? currentExpiryMs : nowMs;
  return start + hours * HOUR_MS;
}

const isLive = (e, nowMs) =>
  e && e.status === 'ACTIVE' && !e.revoked && (e.type !== 'TIME' || (Number.isFinite(e.expiresAtMs) && e.expiresAtMs > nowMs));

/** Latest expiry among valid time plans. `exceptId` lets a retried activation ignore its own record. */
function latestTimeExpiry(entitlements, nowMs, exceptId) {
  let latest = null;
  for (const e of entitlements || []) {
    if (!e || e.type !== 'TIME' || e.id === exceptId || !isLive(e, nowMs)) continue;
    if (latest === null || e.expiresAtMs > latest) latest = e.expiresAtMs;
  }
  return latest;
}

/**
 * Does the user have production broadcast access for this match right now?
 * A time plan covers every match while valid. A One Match plan covers only its own
 * match, survives pauses and postponements, and ends when the match is finalized.
 */
function hasBroadcastAccess({ entitlements, matchId, matchStatus, nowMs }) {
  if (!matchId) return { allowed: false, reason: 'NO_MATCH' };
  const list = Array.isArray(entitlements) ? entitlements : [];
  const time = list.find((e) => e.type === 'TIME' && isLive(e, nowMs));
  if (time) return { allowed: true, reason: 'TIME_PLAN', entitlementId: time.id };
  const one = list.find((e) => e.type === 'ONE_MATCH' && isLive(e, nowMs) && e.matchId === matchId);
  if (one) {
    if (matchStatus === 'completed') return { allowed: false, reason: 'ONE_MATCH_FINALIZED' };
    return { allowed: true, reason: 'ONE_MATCH', entitlementId: one.id };
  }
  return { allowed: false, reason: 'NOT_ENTITLED' };
}

/** The user's best valid plan for display: the time plan that ends last, else a One Match. */
function activeSummary(entitlements, nowMs) {
  const list = (entitlements || []).filter((e) => isLive(e, nowMs));
  const time = list.filter((e) => e.type === 'TIME').sort((a, b) => b.expiresAtMs - a.expiresAtMs)[0];
  return { timeExpiresAtMs: time ? time.expiresAtMs : null, remainingMs: time ? time.expiresAtMs - nowMs : 0, oneMatchIds: list.filter((e) => e.type === 'ONE_MATCH').map((e) => e.matchId) };
}

module.exports = { timePlanExpiry, hasBroadcastAccess, latestTimeExpiry, activeSummary, isLive };
