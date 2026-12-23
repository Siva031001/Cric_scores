// Server-side gate for production overlays. The overlay page can only read
// overlayFeed/{token}. This module keeps that node in step with the owner's
// entitlement: present (and updated on every score) while a valid plan covers
// the match, removed the moment it does not (expiry, refund, match finalized).

const { projectMatch } = require('./projection');
const { hasBroadcastAccess } = require('./entitlements');

/**
 * Brings overlayFeed/{token} in line with the truth. Safe to call from any trigger, any number of times.
 * Returns what it did, for logging and tests.
 */
async function syncOverlayFeed({ token, db, now }) {
  const overlay = await db.get(`overlays/${token}`);
  if (!overlay) { await db.set(`overlayFeed/${token}`, null); return { action: 'REMOVED', reason: 'NO_OVERLAY' }; }
  if (overlay.active === false) { await db.set(`overlayFeed/${token}`, null); return { action: 'REMOVED', reason: 'SWITCHED_OFF' }; }

  const [match, ents] = await Promise.all([db.get(`matches/${overlay.matchId}`), db.get(`entitlements/${overlay.ownerUid}`)]);
  if (!match) { await db.set(`overlayFeed/${token}`, null); return { action: 'REMOVED', reason: 'NO_MATCH' }; }
  // The overlay belongs to the match's scorer. If the scorer changed, the old link stops.
  if (match.scorerId !== overlay.ownerUid) { await db.set(`overlayFeed/${token}`, null); return { action: 'REMOVED', reason: 'NOT_SCORER' }; }

  const access = hasBroadcastAccess({ entitlements: Object.values(ents || {}), matchId: overlay.matchId, matchStatus: match.status, nowMs: now });
  if (!access.allowed) { await db.set(`overlayFeed/${token}`, null); return { action: 'REMOVED', reason: access.reason }; }

  let tournamentName = null;
  if (match.tournamentId) tournamentName = await db.get(`tournaments/${match.tournamentId}/name`);
  await db.set(`overlayFeed/${token}`, { ...projectMatch(match, tournamentName), updatedAtMs: now });

  // First time live data is delivered under this plan = "used" (for the refund rule).
  // Only a live match counts; choosing a match, a preview or copying a link never does.
  if (match.status === 'live' && access.entitlementId) {
    await db.transaction(`entitlements/${overlay.ownerUid}/${access.entitlementId}/firstUsedAtMs`, (cur) => (cur ? undefined : now));
  }
  return { action: 'WRITTEN', reason: access.reason };
}

module.exports = { syncOverlayFeed };
