/**
 * Players per side for a tournament match. Turf squads are often smaller than
 * eleven, so they play with the smaller squad's size. Other ball types stay at 11.
 */
export const tournamentPlayersPerSide = (
  ballType: string | undefined,
  team1Count: number,
  team2Count: number,
): number => {
  if (ballType !== 'Turf') return 11;
  const smallest = Math.min(team1Count, team2Count);
  return smallest >= 2 ? Math.min(smallest, 11) : 11;
};
