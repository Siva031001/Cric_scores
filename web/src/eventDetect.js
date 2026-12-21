import { statKey, isWicketResult, currentPartnership, nameOf, ballsRemaining } from './formulas';

// Spots "moments" by comparing the previous snapshot of the match with the new
// one. Pure (no timers, no React) so it can be tested without a live match.
// Reads only what every other screen already reads from matches/{id}.

export const snapshotOf = (match) => {
  const no = match.currentInnings === 2 ? 2 : 1;
  const inn = no === 1 ? match.innings1 : match.innings2;
  if (!inn) return null;
  const bw = {};
  for (const [k, b] of Object.entries(inn.bowlerStats ?? {})) bw[k] = b?.wickets ?? 0;
  const part = currentPartnership(inn.ballHistory, (inn.retired ?? []).some((r) => !r.returned));
  const totalOvers = match.totalOvers ?? 0;
  return {
    no,
    ids: [inn.strikerId, inn.nonStrikerId].filter((x) => x != null && x >= 0),
    wickets: inn.wickets ?? 0,
    bw,
    part,
    partBucket: Math.floor(part.runs / 50),
    freeHit: !!inn.freeHit,
    finalOver: totalOvers >= 2 && (inn.overs ?? 0) >= totalOvers - 1,
  };
};

/** Returns { events: [{type, payload, ttl}], next } — events are empty on the first look or an innings change. */
export const detectExtraEvents = (prev, match) => {
  const next = snapshotOf(match);
  if (!next || !prev || prev.no !== next.no) return { events: [], next };
  const no = next.no;
  const inn = no === 1 ? match.innings1 : match.innings2;
  const batP = no === 1 ? match.team1Players : match.team2Players;
  const bolP = no === 1 ? match.team2Players : match.team1Players;
  const events = [];

  // Hat-trick: the last three deliveries are all wickets by the same bowler.
  if (next.wickets > prev.wickets) {
    const last3 = (inn.ballHistory ?? []).filter((b) => b && b.type !== 'NEW_BATSMAN' && typeof b.result === 'string').slice(-3);
    if (last3.length === 3 && last3.every((b) => isWicketResult(b.result) && b.bowlerId != null && b.bowlerId === last3[0].bowlerId)) {
      events.push({ type: 'HAT_TRICK', payload: { name: nameOf(bolP, last3[0].bowlerId) }, ttl: 6000 });
    }
  }

  // A bowler reaching 3, 4, 5... wickets in this innings.
  for (const [k, w] of Object.entries(next.bw)) {
    const before = prev.bw[k] ?? 0;
    if (w > before && w >= 3 && Math.floor(before) < w) {
      const crossed = [3, 4, 5, 6, 7, 8, 9, 10].filter((m) => before < m && w >= m).pop();
      if (crossed) {
        const b = inn.bowlerStats[k];
        events.push({
          type: 'BOWLER_MILESTONE',
          payload: { name: nameOf(bolP, Number(k.slice(1))), wickets: crossed, figures: `${b.wickets}-${b.runs} (${b.overs ?? 0}.${b.balls ?? 0})` },
          ttl: 5000,
        });
      }
    }
  }

  // A new batter walks in (someone at the crease who was not there before).
  const fresh = next.ids.filter((id) => !prev.ids.includes(id));
  if (prev.ids.length > 0 && fresh.length > 0 && next.wickets >= prev.wickets) {
    events.push({
      type: 'NEW_BATTER',
      payload: { name: nameOf(batP, fresh[0]), score: `${inn.runs ?? 0}-${inn.wickets ?? 0}`, wicketNo: next.wickets },
      ttl: 4500,
    });
  }

  // Partnership crossing 50, 100, 150...
  if (next.partBucket > prev.partBucket && next.partBucket > 0) {
    events.push({
      type: 'PARTNERSHIP',
      payload: { runs: next.part.runs, balls: next.part.balls, names: `${nameOf(batP, inn.strikerId)} & ${nameOf(batP, inn.nonStrikerId)}` },
      ttl: 5000,
    });
  }

  // Small tags.
  if (!prev.freeHit && next.freeHit) events.push({ type: 'FREE_HIT', payload: {}, ttl: 3500 });
  if (!prev.finalOver && next.finalOver) {
    const chasing = no === 2 && match.innings1;
    const target = chasing ? (match.innings1.runs ?? 0) + 1 : null;
    events.push({
      type: 'FINAL_OVER',
      payload: chasing ? { need: Math.max(0, target - (inn.runs ?? 0)), balls: ballsRemaining(match.totalOvers, inn.overs, inn.balls) } : {},
      ttl: 4000,
    });
  }
  return { events, next };
};

export { statKey };
