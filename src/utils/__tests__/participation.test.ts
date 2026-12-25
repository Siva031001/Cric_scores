import { playerIndexEntries, findPlayerTeam, captainName } from '../participation';

const teams = [
  { teamId: 'tA', teamName: 'Lions', players: [{ globalPlayerId: 'P1', isCaptain: true, name: 'Ravi' }, { name: 'Guest' }] },
  { teamId: 'tB', teamName: 'Tigers', players: [{ globalPlayerId: 'P2' }] },
];

describe('participation', () => {
  it('indexes only registered players, by player, tournament and team id', () => {
    expect(playerIndexEntries('T1', teams)).toEqual({ 'playerTournaments/P1/T1': 'tA', 'playerTournaments/P2/T1': 'tB' });
  });
  it('is the same on a second run, so there are no duplicates', () => {
    expect(playerIndexEntries('T1', teams)).toEqual(playerIndexEntries('T1', teams));
  });
  it('handles empty input', () => {
    expect(playerIndexEntries('T1', undefined)).toEqual({});
    expect(playerIndexEntries('', teams)).toEqual({});
  });
  it('finds the player team and ignores a removed player', () => {
    expect(findPlayerTeam({ teams }, 'P2')?.teamName).toBe('Tigers');
    expect(findPlayerTeam({ teams }, 'P9')).toBeNull();
    expect(findPlayerTeam({ teams }, null)).toBeNull();
  });
  it('reads the captain name', () => {
    expect(captainName(teams[0])).toBe('Ravi');
    expect(captainName(teams[1])).toBeNull();
  });
});
