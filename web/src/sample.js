// Sample match for the FREE preview. The preview never reads a real match, so it
// is free to use before buying a plan, and it shows every graphic with believable data.
const players1 = [{ id: 0, name: 'Arun' }, { id: 1, name: 'Bala' }, { id: 2, name: 'Kumar' }, { id: 3, name: 'Prakash' }];
const players2 = [{ id: 10, name: 'Siva' }, { id: 11, name: 'Vijay' }, { id: 12, name: 'Ravi' }];
const hist = [
  { result: '1', over: 14, ball: 0, batsmanId: 0, bowlerId: 10 }, { result: '0', over: 14, ball: 1, batsmanId: 1, bowlerId: 10 },
  { result: '4', over: 14, ball: 2, batsmanId: 1, bowlerId: 10 }, { result: 'WD', over: 14, ball: 2, batsmanId: 1, bowlerId: 10 },
  { result: '6', over: 14, ball: 3, batsmanId: 1, bowlerId: 10 }, { result: '1', over: 14, ball: 4, batsmanId: 1, bowlerId: 10 },
];
const innings = (runs, wickets, overs, balls) => ({
  runs, wickets, overs, balls, strikerId: 0, nonStrikerId: 1, currentBowlerId: 10, battingOrder: [0, 1, 2, 3],
  batsmanStats: {
    p0: { runs: 48, balls: 32, fours: 5, sixes: 2, isOut: false }, p1: { runs: 22, balls: 16, fours: 1, sixes: 1, isOut: false },
    p2: { runs: 9, balls: 8, fours: 1, sixes: 0, isOut: true, dismissalType: 'BOWLED', bowlerId: 11 },
  },
  bowlerStats: { p10: { overs: 2, balls: 4, maidens: 0, runs: 21, wickets: 1 }, p11: { overs: 3, balls: 0, maidens: 1, runs: 18, wickets: 1 } },
  extras: { wides: 3, noBalls: 1, byes: 0, legByes: 2, penalty: 0 }, ballHistory: hist,
});

export const SAMPLE_MATCH = {
  team1: 'Chennai Kings', team2: 'Madurai Warriors', team1Logo: null, team2Logo: null, totalOvers: 20, currentInnings: 1, status: 'live',
  tossWinner: 'Chennai Kings', tossChoice: 'bat', team1Players: players1, team2Players: players2,
  innings1: innings(125, 3, 14, 4), innings2: null, tournamentName: 'Sample Premier Cup',
};

export const SAMPLE_CHASE = {
  ...SAMPLE_MATCH, currentInnings: 2,
  innings1: innings(160, 6, 20, 0),
  innings2: { ...innings(98, 2, 11, 2), strikerId: 10, nonStrikerId: 11, currentBowlerId: 0 },
  team2Players: [{ id: 10, name: 'Siva' }, { id: 11, name: 'Vijay' }, { id: 12, name: 'Ravi' }],
};

export const sampleFor = (kind) => (kind === 'chase' ? SAMPLE_CHASE : SAMPLE_MATCH);
