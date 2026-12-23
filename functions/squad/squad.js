// Captain squad, on the server. The app only sends choices. The server finds players,
// checks the captain, the lock and the limit, and builds the saved entries itself
// (names come from the player record, never from the phone).

const MAX_SQUAD = 15;
const MAX_PER_REQUEST = 30;
const MAX_LOOKUPS_PER_MINUTE = 60;

const fail = (code, message) => Object.assign(new Error(message), { code });

function normalisePhone(raw) {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length === 10 && /^[6-9]/.test(d) ? d : null;
}

const assignment = (t, uid) => (t?.captainInvites ?? []).find((i) => i.captainUid === uid) || null;

async function assertCanEdit({ uid, tournamentId, teamId, db }) {
  if (!uid) throw fail(401, 'Sign in first');
  const t = await db.get(`tournaments/${tournamentId}`);
  if (!t) throw fail(404, 'Tournament not found');
  if (t.teamsLocked) throw fail(403, 'Squads are locked by the organiser');
  const a = assignment(t, uid);
  if (!a || a.teamId !== teamId) throw fail(403, 'Only the assigned captain can edit this squad');
  return t;
}

/** A captain claims the invite for their team, once. Atomic, so two people cannot both win. */
async function claimInvite({ uid, tournamentId, teamId, inviteCode, db, now }) {
  if (!uid) throw fail(401, 'Sign in first');
  let problem = null;
  await db.transaction(`tournaments/${tournamentId}/captainInvites`, (list) => {
    if (!Array.isArray(list)) { problem = fail(404, 'Tournament or invite not found'); return undefined; }
    const i = list.findIndex((x) => x.teamId === teamId && x.inviteCode === inviteCode);
    if (i < 0) { problem = fail(400, 'Invite code does not match this team'); return undefined; }
    if (list[i].captainUid && list[i].captainUid !== uid) { problem = fail(409, 'This invite has already been claimed by another captain'); return undefined; }
    if (list[i].captainUid === uid) return undefined; // already yours: nothing to change
    const next = list.map((x, k) => (k === i ? { ...x, captainUid: uid, claimedAtMs: now } : x));
    return next;
  });
  if (problem) throw problem;
  await db.set(`users/${uid}/tournaments/${tournamentId}`, true);
  return { teamId };
}

/** Looks up REGISTERED players by phone. Rate-limited, and only for the assigned captain. */
async function lookupPlayers({ uid, tournamentId, teamId, phones, db, now }) {
  await assertCanEdit({ uid, tournamentId, teamId, db });
  if (!Array.isArray(phones) || phones.length === 0) throw fail(400, 'Send at least one number');
  if (phones.length > MAX_PER_REQUEST) throw fail(400, `Check up to ${MAX_PER_REQUEST} numbers at a time`);

  const bucket = Math.floor(now / 60000);
  let over = false;
  await db.transaction(`rateLimits/squadLookup/${uid}/${bucket}`, (n) => {
    const next = (n || 0) + phones.length;
    if (next > MAX_LOOKUPS_PER_MINUTE) { over = true; return undefined; }
    return next;
  });
  if (over) throw fail(429, 'Too many searches. Wait a minute and try again.');

  const out = [];
  for (const raw of phones) {
    const phone = normalisePhone(raw);
    if (!phone) { out.push({ status: 'INVALID', raw: String(raw).slice(0, 20) }); continue; }
    const p = await db.findRegisteredPlayerByPhone(phone);
    if (!p) { out.push({ status: 'NOT_REGISTERED', phone }); continue; }
    // Only what the squad needs: no account id, no email.
    out.push({ status: 'FOUND', phone, name: p.name || 'Player', globalPlayerId: p.id, role: p.role, battingStyle: p.battingStyle, bowlingStyle: p.bowlingStyle });
  }
  return { results: out };
}

/**
 * Saves the squad. final=true submits it to the organiser; false keeps a draft for later.
 * Each entry is rebuilt from the player record, so the phone cannot invent a player.
 */
async function saveSquad({ uid, tournamentId, teamId, globalPlayerIds, final, db, now }) {
  const t = await assertCanEdit({ uid, tournamentId, teamId, db });
  if (!Array.isArray(globalPlayerIds)) throw fail(400, 'Send the list of players');
  if (globalPlayerIds.length > MAX_SQUAD) throw fail(400, `A squad can have at most ${MAX_SQUAD} players`);
  if (new Set(globalPlayerIds).size !== globalPlayerIds.length) throw fail(400, 'The same player is in the squad twice');
  if (final && globalPlayerIds.length === 0) throw fail(400, 'Add at least one player before you submit');

  const team = (t.teams ?? []).find((x) => x.teamId === teamId);
  if (!team) throw fail(404, 'Team not found');
  const existing = new Map((team.players ?? []).map((p) => [p.globalPlayerId, p]));
  let nextId = (team.players ?? []).reduce((m, p) => Math.max(m, p.id ?? -1), -1) + 1;

  const players = [];
  for (const gid of globalPlayerIds) {
    const rec = await db.get(`players/${gid}`);
    if (!rec || rec.playerType !== 'REGISTERED') throw fail(400, 'Every player must be a registered user');
    const prev = existing.get(gid);
    players.push({
      id: prev ? prev.id : nextId++, name: rec.name || 'Player', role: prev?.role ?? rec.role ?? 'Batter',
      battingStyle: prev?.battingStyle ?? rec.battingStyle ?? 'Right Hand', bowlingStyle: prev?.bowlingStyle ?? rec.bowlingStyle ?? '',
      isCaptain: !!prev?.isCaptain, isWicketKeeper: !!prev?.isWicketKeeper,
      playerType: 'registered', phoneNumber: rec.phoneNumber ?? null, globalPlayerId: gid,
    });
  }

  // Two small atomic changes: the team's players, then the invite status. Others' teams are untouched.
  await db.transaction(`tournaments/${tournamentId}/teams`, (teams) =>
    Array.isArray(teams) ? teams.map((x) => (x.teamId === teamId ? { ...x, players } : x)) : undefined);
  await db.transaction(`tournaments/${tournamentId}/captainInvites`, (list) =>
    Array.isArray(list) ? list.map((i) => (i.teamId === teamId
      ? { ...i, status: final ? 'submitted' : i.status, submittedPlayers: players, submittedAt: now, draftSavedAt: final ? i.draftSavedAt ?? null : now }
      : i)) : undefined);
  return { saved: players.length, final: !!final };
}

module.exports = { MAX_SQUAD, MAX_PER_REQUEST, MAX_LOOKUPS_PER_MINUTE, normalisePhone, claimInvite, lookupPlayers, saveSquad, fail };
