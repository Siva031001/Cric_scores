// Sample match used by the free graphics preview (?demo=1). No database access,
// so previewing is free and never touches anyone's real match.
export const SAMPLE_MATCH = {
  team1: 'Chennai Kings', team2: 'Madurai XI', team1Logo: null, team2Logo: null,
  totalOvers: 20, currentInnings: 2, status: 'live',
  team1Players: [
    { id: 0, name: 'Raja' }, { id: 1, name: 'Kumar' }, { id: 2, name: 'Vijay' }, { id: 3, name: 'Siva' },
    { id: 4, name: 'Mani' }, { id: 5, name: 'Ganesh' },
  ],
  team2Players: [
    { id: 10, name: 'Arun' }, { id: 11, name: 'Suresh' }, { id: 12, name: 'Prakash' }, { id: 13, name: 'Karthik' },
    { id: 14, name: 'Bala' }, { id: 15, name: 'Dinesh' },
  ],
  innings1: {
    runs: 168, wickets: 6, overs: 20, balls: 0, strikerId: 0, nonStrikerId: 1, currentBowlerId: 10,
    batsmanStats: {
      p0: { playerId: 0, runs: 74, balls: 48, fours: 7, sixes: 3, isOut: true, dismissalType: 'CAUGHT', bowlerId: 10, fielderName: 'Suresh' },
      p1: { playerId: 1, runs: 41, balls: 30, fours: 4, sixes: 1, isOut: true, dismissalType: 'BOWLED', bowlerId: 11 },
      p2: { playerId: 2, runs: 28, balls: 17, fours: 2, sixes: 1, isOut: false },
    },
    bowlerStats: { p10: { playerId: 10, overs: 4, balls: 0, maidens: 0, runs: 31, wickets: 2 }, p11: { playerId: 11, overs: 4, balls: 0, maidens: 1, runs: 27, wickets: 2 } },
    extras: { wides: 4, noBalls: 1, byes: 2, legByes: 1, penalty: 0 },
    ballHistory: [{ result: '1' }, { result: '4' }, { result: '0' }, { result: '6' }, { result: '1' }, { result: '2' }],
  },
  innings2: {
    runs: 112, wickets: 3, overs: 13, balls: 2, strikerId: 10, nonStrikerId: 11, currentBowlerId: 3,
    batsmanStats: {
      p10: { playerId: 10, runs: 52, balls: 36, fours: 5, sixes: 2, isOut: false },
      p11: { playerId: 11, runs: 33, balls: 25, fours: 3, sixes: 1, isOut: false },
      p12: { playerId: 12, runs: 11, balls: 9, fours: 1, sixes: 0, isOut: true, dismissalType: 'LBW', bowlerId: 3 },
    },
    bowlerStats: { p3: { playerId: 3, overs: 3, balls: 2, maidens: 0, runs: 29, wickets: 2 } },
    extras: { wides: 2, noBalls: 0, byes: 0, legByes: 1, penalty: 0 },
    ballHistory: [{ result: '1' }, { result: '4' }, { result: '1' }, { result: '0' }, { result: '6' }, { result: '1' }],
  },
};
