import { tournamentPlayersPerSide } from '../playersPerSide';

describe('tournamentPlayersPerSide', () => {
  it('uses the smaller squad for Turf, capped at 11', () => {
    expect(tournamentPlayersPerSide('Turf', 4, 6)).toBe(4);
    expect(tournamentPlayersPerSide('Turf', 14, 15)).toBe(11);
  });

  it('keeps 11 for other ball types and for squads too small to play', () => {
    expect(tournamentPlayersPerSide('Tennis Ball', 4, 4)).toBe(11);
    expect(tournamentPlayersPerSide('Turf', 1, 6)).toBe(11);
  });
});
