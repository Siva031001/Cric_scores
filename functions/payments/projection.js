// The overlay never reads the scorer's match record. Instead the server copies
// ONLY what the on-screen graphics need into overlayFeed/{token}, and only while
// the owner is entitled. That keeps phone numbers, account ids and payment data
// out of reach of anyone holding an overlay link, and lets access stop the moment
// a plan ends or is refunded.

const pickPlayers = (list) => (Array.isArray(list) ? list : []).map((p) => ({ id: p.id, name: p.name, isCaptain: !!p.isCaptain, isWicketKeeper: !!p.isWicketKeeper }));

// Copy only named fields. A whole stats object could carry account ids.
const BAT_FIELDS = ['playerId', 'runs', 'balls', 'fours', 'sixes', 'dots', 'isOut', 'dismissalType', 'fielderName', 'bowlerId', 'retired', 'canReturn'];
const BOWL_FIELDS = ['playerId', 'overs', 'balls', 'maidens', 'runs', 'wickets', 'wides', 'noBalls', 'dots'];
const pickStats = (map, fields) => {
  const out = {};
  for (const [k, v] of Object.entries(map ?? {})) {
    if (!v || typeof v !== 'object') continue;
    out[k] = {};
    for (const f of fields) if (v[f] !== undefined) out[k][f] = v[f];
  }
  return out;
};
const EXTRA_FIELDS = ['wides', 'noBalls', 'byes', 'legByes', 'penalty'];
const pickExtras = (e) => Object.fromEntries(EXTRA_FIELDS.map((f) => [f, (e ?? {})[f] ?? 0]));

const pickInnings = (inn) => {
  if (!inn) return null;
  return {
    runs: inn.runs ?? 0, wickets: inn.wickets ?? 0, overs: inn.overs ?? 0, balls: inn.balls ?? 0,
    strikerId: inn.strikerId ?? -1, nonStrikerId: inn.nonStrikerId ?? -1, currentBowlerId: inn.currentBowlerId ?? -1,
    freeHit: !!inn.freeHit, battingOrder: inn.battingOrder ?? [],
    batsmanStats: pickStats(inn.batsmanStats, BAT_FIELDS), bowlerStats: pickStats(inn.bowlerStats, BOWL_FIELDS), extras: pickExtras(inn.extras),
    ballHistory: (inn.ballHistory ?? []).map((b) => ({
      result: b.result, over: b.over, ball: b.ball, batsmanId: b.batsmanId, bowlerId: b.bowlerId, fielderName: b.fielderName, type: b.type,
    })),
    retired: (inn.retired ?? []).map((r) => ({ playerId: r.playerId, type: r.type, returned: !!r.returned })),
  };
};

/** The minimal match the overlay is allowed to see. Returns null when there is no match. */
function projectMatch(match, tournamentName) {
  if (!match) return null;
  return {
    team1: match.team1 ?? '', team2: match.team2 ?? '', team1Logo: match.team1Logo ?? null, team2Logo: match.team2Logo ?? null,
    totalOvers: match.totalOvers ?? 0, currentInnings: match.currentInnings ?? 1, status: match.status ?? 'scheduled',
    tossWinner: match.tossWinner ?? null, tossChoice: match.tossChoice ?? null,
    team1Players: pickPlayers(match.team1Players), team2Players: pickPlayers(match.team2Players),
    innings1: pickInnings(match.innings1), innings2: pickInnings(match.innings2),
    winner: match.winner ?? null, result: match.result ?? null, manOfMatch: match.manOfMatch ? { name: match.manOfMatch.name } : null,
    lastMilestone: match.lastMilestone ?? null, tournamentName: tournamentName || null,
  };
}

/** Fields that must never reach an overlay feed. Used by tests to prove nothing leaks. */
const FORBIDDEN_KEYS = ['scorerId', 'phoneNumber', 'globalPlayerId', 'createdBy', 'assignedScorerPhone', 'mobile', 'email', 'uid'];

module.exports = { projectMatch, FORBIDDEN_KEYS };
