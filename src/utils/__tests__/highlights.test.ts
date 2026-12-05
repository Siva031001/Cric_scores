import { buildHighlights, topMoments, runsFromToken, highlightsToText } from '../highlights';

const players = [{ id: 0, name: 'Raja' }, { id: 1, name: 'Kumar' }, { id: 2, name: 'Vijay' }];
const bowlers = [{ id: 10, name: 'Arun' }];
const ball = (result: string, over: number, b: number, batsmanId = 0, extra: any = {}) => ({ result, over, ball: b, batsmanId, bowlerId: 10, ...extra });

const match = (history: any[], extra: any = {}) => ({
  team1: 'A', team2: 'B', team1Players: players, team2Players: bowlers, status: 'live',
  innings1: { batsmanStats: { p2: { dismissalType: 'BOWLED' } }, ballHistory: history }, ...extra,
});

describe('runsFromToken', () => {
  it.each([['4', 4], ['W', 0], ['2W(RO)', 2], ['WD', 1], ['WD2', 3], ['NB', 1], ['NB4', 5], ['LB1', 1], ['B2', 2], ['PEN5', 5]])('%s -> %i', (t, n) => expect(runsFromToken(t as string)).toBe(n));
});

describe('buildHighlights', () => {
  it('finds fours, sixes and wickets with the running score', () => {
    const h = buildHighlights(match([ball('1', 0, 0), ball('4', 0, 1), ball('6', 0, 2), ball('W', 0, 3, 2)]));
    expect(h.map((x) => x.kind)).toEqual(['FOUR', 'SIX', 'WICKET']);
    expect(h[2].score).toBe('11/1');
    expect(h[2].text).toContain('Vijay');
    expect(h[2].text).toContain('bowled');
  });

  it('flags a half-century and a century once each', () => {
    const hist = [...Array(8).fill(0).map((_, i) => ball('6', Math.floor(i / 6), i % 6)), ball('2', 1, 2)]; // 48 + 2 = 50
    const kinds = buildHighlights(match(hist)).map((x) => x.kind);
    expect(kinds.filter((k) => k === 'FIFTY')).toHaveLength(1);
    expect(kinds).not.toContain('HUNDRED');
  });

  it('does not count wides / byes as runs off the bat for milestones', () => {
    const hist = [ball('WD4', 0, 0), ball('B4', 0, 1), ball('LB4', 0, 2)];
    expect(buildHighlights(match(hist)).filter((x) => x.kind === 'FOUR')).toHaveLength(0);
  });

  it('detects a hat-trick by one bowler and not a broken run', () => {
    const hat = buildHighlights(match([ball('W', 0, 0, 0), ball('W', 0, 1, 1), ball('W', 0, 2, 2)]));
    expect(hat.some((x) => x.kind === 'HAT_TRICK')).toBe(true);
    const broken = buildHighlights(match([ball('W', 0, 0, 0), ball('1', 0, 1, 1), ball('W', 0, 2, 1), ball('W', 0, 3, 2)]));
    expect(broken.some((x) => x.kind === 'HAT_TRICK')).toBe(false);
  });

  it('flags an over worth 15+ runs', () => {
    const hist = [ball('6', 3, 0), ball('6', 3, 1), ball('4', 3, 2)];
    expect(buildHighlights(match(hist)).some((x) => x.kind === 'BIG_OVER')).toBe(true);
  });

  it('adds the result for a completed match and handles empty / missing data', () => {
    expect(buildHighlights(match([], { status: 'completed', winner: 'A' })).map((x) => x.kind)).toEqual(['RESULT']);
    expect(buildHighlights(null)).toEqual([]);
    expect(buildHighlights({ team1: 'A' })).toEqual([]);
  });

  it('works for the second innings too, tagged as innings 2', () => {
    const m = match([], { innings2: { ballHistory: [ball('6', 0, 0)] }, team2Players: [{ id: 0, name: 'Chaser' }] });
    const h = buildHighlights(m);
    expect(h[0].innings).toBe(2);
  });
});

describe('topMoments / text', () => {
  it('keeps the most important moments in match order', () => {
    const all = buildHighlights(match([ball('4', 0, 0), ball('W', 0, 1, 2), ball('4', 0, 2), ball('6', 0, 3)]));
    const top = topMoments(all, 2);
    expect(top.map((x) => x.kind)).toEqual(['WICKET', 'SIX']);
  });
  it('writes shareable text', () => {
    const m = match([ball('6', 0, 0)]);
    expect(highlightsToText(m, buildHighlights(m))).toContain('SIX!');
  });
});
