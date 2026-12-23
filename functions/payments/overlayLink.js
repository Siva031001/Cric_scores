// Creates the permanent production overlay link for a match. The server checks
// that the caller scores the match AND holds a valid plan for it. A free user can
// still use the graphics preview, but never receives a production link.

const { checkAccess, fail } = require('./handlers');
const { syncOverlayFeed } = require('./overlayFeed');

const DEFAULT_LOOK = { template: 'classic', themeId: 'classic', font: 'sans', scale: 1, position: 'bottom', lang: 'en' };

async function createOverlayLink({ uid, matchId, db, now, makeToken }) {
  if (!uid) throw fail(401, 'Sign in first');
  if (!matchId) throw fail(400, 'Choose a match first');
  const match = await db.get(`matches/${matchId}`);
  if (!match) throw fail(404, 'Match not found');
  if (match.scorerId !== uid) throw fail(403, 'Only the scorer of this match can make its link');

  const access = await checkAccess({ uid, matchId, db, now });
  if (!access.allowed) throw fail(402, 'A broadcast plan is needed for this match');

  // Same match, same link: never a new one after every delivery.
  const existing = await db.get(`overlaysByMatch/${matchId}`);
  let token = existing?.ownerUid === uid ? existing.token : null;
  if (!token) {
    token = makeToken();
    await db.update({
      [`overlays/${token}`]: { token, matchId, ownerUid: uid, active: true, config: DEFAULT_LOOK, createdAtMs: now },
      [`overlaysByMatch/${matchId}`]: { token, ownerUid: uid },
      [`overlaysByUser/${uid}/${token}`]: true,
    });
  } else {
    await db.update({ [`overlays/${token}/active`]: true });
  }
  await syncOverlayFeed({ token, db, now });
  return { token, created: !existing?.token || existing.ownerUid !== uid };
}

module.exports = { createOverlayLink, DEFAULT_LOOK };
