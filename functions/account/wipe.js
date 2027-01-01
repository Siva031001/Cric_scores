// Account deletion on the server. Phone accounts share one stable uid ("phone_<number>"),
// so a person who deletes and registers again with the same number would get the same uid
// back and see their old data. This removes everything the old account owned and detaches
// what other people's records still point at. Payment records are kept (legal), but the
// link from the user to them is closed, so a new account with the same number starts empty.

const PLAYER_FIELDS_TO_CLEAR = ['accountId', 'phoneNumber', 'photo', 'role', 'battingStyle', 'bowlingStyle', 'linkedAt'];

const wipeAccount = async (deps, uid) => {
  const { store, now, removeFile, deleteAuthUser } = deps;
  if (!uid || typeof uid !== 'string') throw new Error('uid required');
  const t = now();
  const phone = uid.startsWith('phone_') ? uid.slice('phone_'.length) : null;
  const updates = {};

  updates[`users/${uid}`] = null;
  if (phone) updates[`pinAuth/${phone}`] = null;
  updates[`entitlements/${uid}`] = null;
  updates[`entitlementSummary/${uid}`] = null;

  // Money records stay. Only the user -> payment index is closed (moved aside, not deleted).
  const archive = `closedAccounts/${uid}_${t}`;
  for (const key of ['userPayments', 'userRefunds']) {
    const idx = await store.get(`${key}/${uid}`);
    if (!idx) continue;
    updates[`${archive}/${key}`] = idx;
    updates[`${key}/${uid}`] = null;
    if (key === 'userPayments') for (const id of Object.keys(idx)) updates[`payments/${id}/accountClosedAt`] = t;
  }
  const open = await store.get(`openOrders/${uid}`);
  if (open) updates[`openOrders/${uid}`] = null;

  // Who this user blocked, and the poster reports they filed (keyed by their uid).
  updates[`userHidden/${uid}`] = null;
  updates[`notifications/${uid}`] = null;
  const reports = (await store.get('posterReports')) || {};
  for (const [postId, byUser] of Object.entries(reports)) {
    if (byUser && byUser[uid]) updates[`posterReports/${postId}/${uid}`] = null;
  }

  // The player record stays (old scorecards use it) but becomes an anonymous guest:
  // no account, no phone number, no photo, so nothing can re-link to it.
  const players = (await store.queryEqual('players', 'accountId', uid)) || {};
  for (const id of Object.keys(players)) {
    for (const f of PLAYER_FIELDS_TO_CLEAR) updates[`players/${id}/${f}`] = null;
    updates[`players/${id}/playerType`] = 'GUEST';
    updates[`players/${id}/detachedAt`] = t;
  }

  // Live-stream links this user owned stop working.
  const overlays = (await store.queryEqual('overlays', 'ownerUid', uid)) || {};
  for (const token of Object.keys(overlays)) {
    updates[`overlays/${token}`] = null;
    const matchId = overlays[token] && overlays[token].matchId;
    if (matchId) updates[`overlaysByMatch/${matchId}`] = null;
  }

  await store.multiUpdate(updates);
  await removeFile(`profile_photos/${uid}.jpg`);
  await deleteAuthUser(uid);
  return { ok: true, playersDetached: Object.keys(players).length, overlaysRemoved: Object.keys(overlays).length };
};

module.exports = { wipeAccount, PLAYER_FIELDS_TO_CLEAR };
