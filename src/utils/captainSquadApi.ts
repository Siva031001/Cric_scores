// Firebase side of the captain squad flow. Squad data lives where it always
// has: tournaments/{id}/teams[i].players (the organizer already reads it
// there) and tournaments/{id}/captainInvites[i] (status, captainUid, squadFinal).
import database from '@react-native-firebase/database';
import { getCurrentUser, areTeamsLockedNow, indexTournamentPlayers } from './firebase';
import { normalizeMobile, checkCanAdd, nextPlayerId, createLookupLimiter, maskMobile } from './captainSquad';

const allowLookup = createLookupLimiter();

export interface FoundPlayer { globalPlayerId: string; name: string; maskedMobile: string; mobile: string }

/** Registered players only. Never creates a record for an unknown number. */
export const lookupRegisteredPlayer = async (rawMobile: string): Promise<FoundPlayer | null> => {
  const mobile = normalizeMobile(rawMobile);
  if (!mobile) throw new Error('Enter a valid 10-digit mobile number.');
  if (!allowLookup()) throw new Error('Too many searches. Please wait a minute and try again.');
  const snap = await database().ref('players').orderByChild('phoneNumber').equalTo(mobile).once('value');
  let found: FoundPlayer | null = null;
  snap.forEach((c: any) => {
    const v = c.val();
    if (v && v.playerType === 'REGISTERED' && v.accountId) {
      found = { globalPlayerId: v.playerId ?? c.key, name: v.name ?? 'Player', maskedMobile: maskMobile(mobile), mobile };
    }
    return undefined;
  });
  return found;
};

/** Called when a captain accepts an invite: remembers WHO the captain is. */
export const claimCaptainInvite = async (tournamentId: string, teamId: string) => {
  const user = getCurrentUser();
  if (!user) throw new Error('Not authenticated');
  const ref = database().ref(`tournaments/${tournamentId}/captainInvites`);
  const res = await ref.transaction((cur: any[] | null) => {
    if (!cur) return cur;
    return cur.map(inv => {
      if (inv.teamId !== teamId) return inv;
      if (inv.captainUid && inv.captainUid !== user.uid) return inv; // already taken
      return { ...inv, captainUid: user.uid, claimedAt: inv.claimedAt ?? Date.now() };
    });
  });
  const invite = (res.snapshot.val() ?? []).find((i: any) => i.teamId === teamId);
  if (!invite || invite.captainUid !== user.uid) throw new Error('This invite already belongs to another captain.');
  // Saved at once, so the captain can come back any time: the tournament list entry and the team id.
  await database().ref().update({
    [`users/${user.uid}/tournaments/${tournamentId}`]: true,
    [`users/${user.uid}/captainTeams/${tournamentId}`]: teamId,
  });
};

export interface MySquad {
  tournamentId: string; teamId: string; teamName: string;
  players: any[]; finalized: boolean; locked: boolean; tournamentName: string;
}

const squadFrom = (tournamentId: string, t: any, teamId: string): MySquad | null => {
  const team = (t?.teams ?? []).find((x: any) => x.teamId === teamId);
  const invite = (t?.captainInvites ?? []).find((i: any) => i.teamId === teamId);
  if (!team || !invite) return null;
  return {
    tournamentId, teamId, teamName: team.teamName, players: team.players ?? [],
    finalized: !!invite.squadFinal, locked: areTeamsLockedNow(t), tournamentName: t.name,
  };
};

export type SquadLoad = { squad: MySquad | null; isCaptain: boolean; reason?: 'no-tournament' | 'no-team' | 'error' };

// Finds the captain's squad. If the team id passed in is stale or missing, falls back to the
// invite this user claimed, so the same team is found again (no second team is ever created).
export const loadMySquad = async (tournamentId: string, teamId?: string | null): Promise<SquadLoad> => {
  const user = getCurrentUser();
  try {
    const t = (await database().ref(`tournaments/${tournamentId}`).once('value')).val();
    if (!t) return { squad: null, isCaptain: false, reason: 'no-tournament' };
    const invites: any[] = t.captainInvites ?? [];
    let invite = teamId ? invites.find((i) => i.teamId === teamId) : undefined;
    if (!invite && user) invite = invites.find((i) => i.captainUid === user.uid);
    if (!invite) return { squad: null, isCaptain: false, reason: 'no-team' };
    const squad = squadFrom(tournamentId, t, invite.teamId);
    if (!squad) return { squad: null, isCaptain: false, reason: 'no-team' };
    return { squad, isCaptain: !!user && invite.captainUid === user.uid };
  } catch {
    return { squad: null, isCaptain: false, reason: 'error' };
  }
};

/** The team (if any) this user captains inside one tournament. */
export const findMyCaptainTeam = (tournament: any): { teamId: string; teamName: string } | null => {
  const user = getCurrentUser();
  const inv = (tournament?.captainInvites ?? []).find((i: any) => user && i.captainUid === user.uid);
  return inv ? { teamId: inv.teamId, teamName: inv.teamName } : null;
};

const mutate = async (tournamentId: string, teamId: string, fn: (players: any[], t: any) => any[] | string) => {
  const user = getCurrentUser();
  if (!user) throw new Error('Not authenticated');
  let error: string | null = null;
  const ref = database().ref(`tournaments/${tournamentId}`);
  await ref.transaction((t: any) => {
    error = null;
    if (!t) return t;
    const invite = (t.captainInvites ?? []).find((i: any) => i.teamId === teamId);
    if (!invite || invite.captainUid !== user.uid) { error = 'Only the captain of this team can change the squad.'; return; }
    if (areTeamsLockedNow(t)) { error = 'The organizer has locked the squads.'; return; }
    if (invite.squadFinal) { error = 'This squad is finalized.'; return; }
    const team = (t.teams ?? []).find((x: any) => x.teamId === teamId);
    if (!team) { error = 'Team not found.'; return; }
    const next = fn(team.players ?? [], t);
    if (typeof next === 'string') { error = next; return; }
    t.teams = t.teams.map((x: any) => (x.teamId === teamId ? { ...x, players: next } : x));
    t.captainInvites = t.captainInvites.map((i: any) => (i.teamId === teamId ? { ...i, status: i.status === 'approved' ? 'approved' : 'submitted', submittedAt: Date.now() } : i));
    return t;
  });
  if (error) throw new Error(error);
  const after = (await ref.once('value')).val();
  await indexTournamentPlayers(tournamentId, after?.teams);
};

export const addPlayerToSquad = (tournamentId: string, teamId: string, found: FoundPlayer) =>
  mutate(tournamentId, teamId, (players) => {
    const check = checkCanAdd(players, { globalPlayerId: found.globalPlayerId, phoneNumber: found.mobile }, { locked: false, finalized: false, isCaptain: true });
    if (!check.ok) return check.reason;
    return [...players, {
      id: nextPlayerId(players), name: found.name, role: 'Batter', battingStyle: 'Right Hand', bowlingStyle: '',
      isCaptain: false, isWicketKeeper: false, playerType: 'registered',
      phoneNumber: found.mobile, globalPlayerId: found.globalPlayerId,
    }];
  });

export const removePlayerFromSquad = (tournamentId: string, teamId: string, playerId: number | string) =>
  mutate(tournamentId, teamId, (players) => players.filter(p => p.id !== playerId));

export const finalizeSquad = async (tournamentId: string, teamId: string) => {
  const user = getCurrentUser();
  if (!user) throw new Error('Not authenticated');
  const ref = database().ref(`tournaments/${tournamentId}/captainInvites`);
  await ref.transaction((cur: any[] | null) => (cur ?? []).map(i =>
    i.teamId === teamId && i.captainUid === user.uid ? { ...i, squadFinal: true, status: i.status === 'approved' ? 'approved' : 'submitted' } : i));
};
