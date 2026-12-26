// "Participating" in My Tournaments: a registered player appears under a tournament once
// they are in one of its team squads. Pure rules here; the database calls are in firebase.ts.
//
// Index: playerTournaments/{globalPlayerId}/{tournamentId} = teamId
// It reuses the existing player id, tournament id and team id, and writing the same
// entry twice changes nothing, so no duplicate records can appear.

export interface SquadTeam { teamId?: string; teamName?: string; players?: Array<{ globalPlayerId?: string; isCaptain?: boolean; name?: string }> }

/** Index entries for every registered player in these teams: { "playerTournaments/P1/T1": "teamA" } */
export const playerIndexEntries = (tournamentId: string, teams: SquadTeam[] | undefined | null): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!tournamentId) return out;
  for (const team of teams ?? []) {
    if (!team || !team.teamId) continue;
    for (const p of team.players ?? []) {
      if (p && p.globalPlayerId) out[`playerTournaments/${p.globalPlayerId}/${tournamentId}`] = team.teamId;
    }
  }
  return out;
};

/** The team this player is in right now, or null. The index can be stale, so always check this. */
export const findPlayerTeam = (tournament: { teams?: SquadTeam[] } | null | undefined, globalPlayerId: string | null | undefined): SquadTeam | null => {
  if (!tournament || !globalPlayerId) return null;
  for (const team of tournament.teams ?? []) {
    if ((team?.players ?? []).some((p) => p?.globalPlayerId === globalPlayerId)) return team;
  }
  return null;
};

export const captainName = (team: SquadTeam | null | undefined): string | null =>
  (team?.players ?? []).find((p) => p?.isCaptain)?.name ?? null;

/** Has any match of this tournament been started or finished? (fixtures in the overall list, pools or knockout) */
export const hasPlayedMatches = (t: any): boolean => {
  const fixtures: any[] = [
    ...(t?.matches ?? []),
    ...((t?.pools ?? []).flatMap((p: any) => p?.matches ?? [])),
    ...(t?.knockoutFixtures ?? []),
  ];
  return fixtures.some((f) => f && (f.status === 'live' || f.status === 'completed' || !!f.matchId));
};
