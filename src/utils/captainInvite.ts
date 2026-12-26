// Creating a captain invite: pure rules, so they can be tested without a database.
// Returns the updated tournament and the invite code. Asking twice for the same team name
// (a double tap, a retry) gives back the SAME code and does not add a second team.

export interface InviteResult { tournament: any; inviteCode: string; reused: boolean }

export const planCaptainInvite = (
  t: any, teamName: string, makeCode: () => string, now: number, rand: () => number = Math.random,
): InviteResult => {
  const name = String(teamName ?? '').trim();
  const invites: any[] = t?.captainInvites ?? [];
  const same = invites.find((i) => i.status === 'pending' && String(i.teamName ?? '').trim().toLowerCase() === name.toLowerCase());
  if (same) return { tournament: t, inviteCode: same.inviteCode, reused: true };

  let code = makeCode();
  while (invites.some((i) => i.inviteCode === code)) code = makeCode();
  const teamId = 'invited_' + now.toString(36) + rand().toString(36).slice(2, 5);
  return {
    reused: false,
    inviteCode: code,
    tournament: {
      ...t,
      teams: [...(t.teams ?? []), { teamId, teamName: name, players: [], played: 0, won: 0, lost: 0, tied: 0, nrr: 0, points: 0 }],
      captainInvites: [...invites, { teamId, teamName: name, inviteCode: code, status: 'pending' }],
    },
  };
};
