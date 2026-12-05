import { statKey, getOversString, getRunRate, getRequiredRunRate, ballsRemaining, currentPartnership, fallOfWickets, nameOf } from './formulas';

/**
 * Everything a template needs, derived read-only from the match node the
 * scorer already writes to. No scoring decisions are made here.
 * Returns null while the innings isn't ready (nothing is drawn).
 */
export function buildView(match) {
  const first = match.currentInnings === 1;
  const inn = first ? match.innings1 : match.innings2;
  if (!inn || inn.strikerId === -1) return null;

  const batP = first ? match.team1Players : match.team2Players;
  const bolP = first ? match.team2Players : match.team1Players;
  const target = first ? null : (match.innings1?.runs ?? 0) + 1;
  const ss = inn.batsmanStats?.[statKey(inn.strikerId)];
  const ns = inn.batsmanStats?.[statKey(inn.nonStrikerId)];
  const bws = inn.bowlerStats?.[statKey(inn.currentBowlerId)];
  const hasActiveRetirement = (inn.retired ?? []).some((r) => !r.returned);

  const recent = (inn.ballHistory ?? [])
    .filter((b) => b && b.type !== 'NEW_BATSMAN' && typeof b.result === 'string')
    .slice(-6)
    .map((b) => b.result);

  return {
    inn,
    inningsNo: first ? 1 : 2,
    battingTeam: first ? match.team1 : match.team2,
    bowlingTeam: first ? match.team2 : match.team1,
    battingLogo: first ? match.team1Logo : match.team2Logo,
    bowlingLogo: first ? match.team2Logo : match.team1Logo,
    runs: inn.runs ?? 0,
    wickets: inn.wickets ?? 0,
    oversText: getOversString(inn.overs, inn.balls),
    crr: getRunRate(inn.runs, inn.overs, inn.balls),
    target,
    need: target != null ? Math.max(0, target - (inn.runs ?? 0)) : null,
    ballsLeft: target != null ? ballsRemaining(match.totalOvers, inn.overs, inn.balls) : null,
    rrr: target != null ? getRequiredRunRate(target, inn.runs, match.totalOvers, inn.overs, inn.balls) : null,
    striker: { name: nameOf(batP, inn.strikerId), runs: ss?.runs ?? 0, balls: ss?.balls ?? 0 },
    nonStriker: { name: nameOf(batP, inn.nonStrikerId), runs: ns?.runs ?? 0, balls: ns?.balls ?? 0 },
    bowler: {
      name: nameOf(bolP, inn.currentBowlerId),
      overs: bws?.overs ?? 0, balls: bws?.balls ?? 0, maidens: bws?.maidens ?? 0, runs: bws?.runs ?? 0, wickets: bws?.wickets ?? 0,
    },
    partnership: currentPartnership(inn.ballHistory, hasActiveRetirement),
    fow: fallOfWickets(inn.ballHistory, inn.wickets),
    recent,
    completed: match.status === 'completed',
  };
}

/** Short label for one ball chip: dot for 0, W for any wicket token. */
export const ballLabel = (r) => (r === '0' ? '•' : /W/.test(r) && !/^WD/.test(r) ? 'W' : r);
export const ballClass = (r) => (r === '4' ? 'four' : r === '6' ? 'six' : /W/.test(r) && !/^WD/.test(r) ? 'wkt' : /^(WD|NB)/.test(r) ? 'ext' : '');
