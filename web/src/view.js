import { statKey, getOversString, getRunRate, getRequiredRunRate, ballsRemaining, currentPartnership, fallOfWickets, nameOf } from './formulas';

/** Short team code for tight spaces: "Chennai Kings" -> "CK", "Ahmedabad" -> "AHM". */
export const teamCode = (name) => {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.slice(0, 4).map((w) => w[0]).join('').toUpperCase();
};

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

  // Balls of the current over (every delivery, extras included). Right after
  // an over ends it keeps showing that over until the next ball is bowled.
  // Old matches without over numbers fall back to the last six deliveries.
  const hist = (inn.ballHistory ?? []).filter((b) => b && b.type !== 'NEW_BATSMAN' && typeof b.result === 'string');
  const curOver = inn.overs ?? 0;
  let overBalls = hist.filter((b) => b.over === curOver);
  if (!overBalls.length && curOver > 0) overBalls = hist.filter((b) => b.over === curOver - 1);
  const recent = (overBalls.length ? overBalls : hist.slice(-6)).map((b) => b.result);

  // Projected total at the current run rate (first innings only).
  const oversDone = (inn.overs ?? 0) + (inn.balls ?? 0) / 6;
  const projected = !first || oversDone <= 0 || !(match.totalOvers > 0)
    ? null
    : Math.round((inn.runs ?? 0) + ((inn.runs ?? 0) / oversDone) * (match.totalOvers - oversDone));

  const tossChoice = String(match.tossChoice ?? '');
  const toss = match.tossWinner && tossChoice ? { team: match.tossWinner, bat: /bat/i.test(tossChoice) } : null;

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
    totalOvers: match.totalOvers ?? 0,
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
    projected,
    toss,
    battingCode: teamCode(first ? match.team1 : match.team2),
    bowlingCode: teamCode(first ? match.team2 : match.team1),
    completed: match.status === 'completed',
  };
}

/** Short label for one ball chip: dot for 0, W for any wicket token. */
export const ballLabel = (r) => (r === '0' ? '•' : /W/.test(r) && !/^WD/.test(r) ? 'W' : r);
export const ballClass = (r) => (r === '4' ? 'four' : r === '6' ? 'six' : /W/.test(r) && !/^WD/.test(r) ? 'wkt' : /^(WD|NB)/.test(r) ? 'ext' : '');

// ── Full-card graphics: Batting scorecard, Bowling scorecard, Match summary ──
// Read-only, from the same match node. Names are shown exactly as typed.

const bowlerName = (players, id) => nameOf(players, id);

/** "c Fielder b Bowler" style dismissal line (cricket shorthand, language-neutral). */
export const dismissalText = (bs, bowlers, t) => {
  if (!bs?.isOut) return t('notOut');
  const b = bs.bowlerId != null ? bowlerName(bowlers, bs.bowlerId) : '';
  const f = bs.fielderName && bs.fielderName !== 'Skip' ? bs.fielderName : '';
  switch (bs.dismissalType) {
    case 'CAUGHT': return `c ${f || '—'} b ${b}`;
    case 'CAUGHT_AND_BOWLED': return `c & b ${b}`;
    case 'BOWLED': return `b ${b}`;
    case 'LBW': return `lbw b ${b}`;
    case 'STUMPED': return `st ${f || '—'} b ${b}`;
    case 'RUN_OUT': return `run out${f ? ` (${f})` : ''}`;
    case 'HIT_WICKET': return `hit wkt b ${b}`;
    case 'RETIRED_OUT': return t('retired');
    default: return bs.dismissalType ? String(bs.dismissalType).replace(/_/g, ' ').toLowerCase() : t('notOut');
  }
};

const inningsOf = (match, no) => (no === 2 ? match.innings2 : match.innings1);

/** Which innings a card should show: forced by ?inn=, else the current one. */
export const pickInnings = (match, forced) => {
  if (forced === 1 || forced === 2) return inningsOf(match, forced) ? forced : null;
  const cur = match.currentInnings === 2 ? 2 : 1;
  return inningsOf(match, cur) ? cur : inningsOf(match, 1) ? 1 : null;
};

export function buildBattingCard(match, no, t) {
  const inn = inningsOf(match, no);
  if (!inn) return null;
  const batP = no === 1 ? match.team1Players : match.team2Players;
  const bolP = no === 1 ? match.team2Players : match.team1Players;
  const atCrease = new Set([inn.strikerId, inn.nonStrikerId].filter((x) => x != null && x >= 0));
  const order = Array.isArray(inn.battingOrder) && inn.battingOrder.length ? inn.battingOrder : (batP ?? []).map((p) => p.id);
  const known = new Set(order);
  const ids = [...order, ...(batP ?? []).map((p) => p.id).filter((id) => !known.has(id))];
  const rows = [];
  const yet = [];
  for (const id of ids) {
    const bs = inn.batsmanStats?.[statKey(id)];
    const playing = bs && (bs.balls > 0 || bs.isOut || bs.runs > 0);
    if (playing || (atCrease.has(id) && no === (match.currentInnings === 2 ? 2 : 1))) {
      rows.push({
        id, name: nameOf(batP, id), runs: bs?.runs ?? 0, balls: bs?.balls ?? 0, fours: bs?.fours ?? 0, sixes: bs?.sixes ?? 0,
        sr: bs?.balls ? ((bs.runs / bs.balls) * 100).toFixed(1) : '0.0', how: dismissalText(bs, bolP, t), out: !!bs?.isOut,
        striker: inn.strikerId === id && match.status !== 'completed',
      });
    } else if (id != null) yet.push(nameOf(batP, id));
  }
  const ex = inn.extras ?? {};
  const extrasTotal = (ex.wides ?? 0) + (ex.noBalls ?? 0) + (ex.byes ?? 0) + (ex.legByes ?? 0) + (ex.penalty ?? 0);
  return {
    team: no === 1 ? match.team1 : match.team2, logo: no === 1 ? match.team1Logo : match.team2Logo, no,
    runs: inn.runs ?? 0, wickets: inn.wickets ?? 0, oversText: getOversString(inn.overs, inn.balls),
    rows, yet, extrasTotal, extrasDetail: `${ex.wides ?? 0}w ${ex.noBalls ?? 0}nb ${ex.byes ?? 0}b ${ex.legByes ?? 0}lb`,
    fow: fallOfWickets(inn.ballHistory, inn.wickets),
  };
}

export function buildBowlingCard(match, no) {
  const inn = inningsOf(match, no);
  if (!inn) return null;
  const bolP = no === 1 ? match.team2Players : match.team1Players;
  const rows = Object.entries(inn.bowlerStats ?? {})
    .map(([k, b]) => ({ id: Number(k.slice(1)), b }))
    .filter(({ b }) => b && ((b.overs ?? 0) > 0 || (b.balls ?? 0) > 0 || (b.wides ?? 0) > 0 || (b.noBalls ?? 0) > 0))
    .map(({ id, b }) => {
      const total = (b.overs ?? 0) + (b.balls ?? 0) / 6;
      return {
        id, name: nameOf(bolP, id), overs: `${b.overs ?? 0}.${b.balls ?? 0}`, maidens: b.maidens ?? 0, runs: b.runs ?? 0,
        wickets: b.wickets ?? 0, eco: total > 0 ? (b.runs / total).toFixed(1) : '0.0', current: inn.currentBowlerId === id,
      };
    });
  return { team: no === 1 ? match.team2 : match.team1, battingTeam: no === 1 ? match.team1 : match.team2, no, runs: inn.runs ?? 0, wickets: inn.wickets ?? 0, oversText: getOversString(inn.overs, inn.balls), rows };
}

export function buildSummary(match, t) {
  const side = (no) => {
    const inn = inningsOf(match, no);
    if (!inn) return null;
    const batP = no === 1 ? match.team1Players : match.team2Players;
    const bolP = no === 1 ? match.team2Players : match.team1Players;
    const bats = Object.entries(inn.batsmanStats ?? {}).map(([k, s]) => ({ id: Number(k.slice(1)), s })).filter(({ s }) => s && (s.balls > 0 || s.isOut));
    const top = bats.sort((a, b) => b.s.runs - a.s.runs)[0];
    const bowls = Object.entries(inn.bowlerStats ?? {}).map(([k, b]) => ({ id: Number(k.slice(1)), b })).filter(({ b }) => b && ((b.overs ?? 0) > 0 || (b.balls ?? 0) > 0));
    const best = bowls.sort((a, b) => b.b.wickets - a.b.wickets || a.b.runs - b.b.runs)[0];
    return {
      team: no === 1 ? match.team1 : match.team2, logo: no === 1 ? match.team1Logo : match.team2Logo,
      score: `${inn.runs ?? 0}/${inn.wickets ?? 0}`, overs: getOversString(inn.overs, inn.balls),
      top: top ? { name: nameOf(batP, top.id), line: `${top.s.runs} (${top.s.balls})` } : null,
      best: best ? { name: nameOf(bolP, best.id), line: `${best.b.wickets}/${best.b.runs}` } : null,
    };
  };
  const a = side(1);
  const b = side(2);
  let status = '';
  if (match.status === 'completed') status = match.result?.text ?? (match.winner ? `${match.winner} ${t('won')}` : t('draw'));
  else if (match.currentInnings === 2 && match.innings2 && match.innings1) {
    const target = (match.innings1.runs ?? 0) + 1;
    const need = Math.max(0, target - (match.innings2.runs ?? 0));
    status = `${match.team2} ${t('chasing')} ${need} ${t('fromBalls')} ${ballsRemaining(match.totalOvers, match.innings2.overs, match.innings2.balls)} ${t('ballsWord')}`;
  } else status = t('inProgress');
  return { title: `${match.team1} ${t('vs')} ${match.team2}`, a, b, status, mom: match.manOfMatch?.name ?? null };
}
