import { pdfDataUrl, pdfFileName, buildScorecardHtml, createScorecardPdf } from '../scorecardPdf';

const match = {
  team1: 'Chennai Kings', team2: 'Madurai XI', venue: 'Ground <1>', winner: 'Chennai Kings',
  team1Players: [{ id: 0, name: 'Raja' }, { id: 1, name: 'Kumar' }], team2Players: [{ id: 10, name: 'Arun' }],
  innings1: {
    runs: 145, wickets: 4, overs: 20, balls: 0, extras: { wides: 3, noBalls: 1, byes: 2, legByes: 0, penalty: 0 },
    batsmanStats: { p0: { runs: 62, balls: 43, fours: 5, sixes: 2, isOut: false }, p1: { runs: 9, balls: 8, fours: 1, sixes: 0, isOut: true, dismissalType: 'BOWLED', bowlerId: 10 } },
    bowlerStats: { p10: { overs: 4, balls: 0, maidens: 1, runs: 24, wickets: 2, wides: 0, noBalls: 0 } },
  },
};
const helpers = { nameFor: (p: any) => p?.name ?? '', formatDismissal: (bs: any) => (bs.isOut ? 'b Arun' : 'not out') };

describe('scorecard PDF helpers', () => {
  it('turns base64 into a data link the share sheet accepts', () => {
    expect(pdfDataUrl('QUJD')).toBe('data:application/pdf;base64,QUJD');
  });
  it('makes a safe file name', () => {
    expect(pdfFileName({ team1: 'A/B', team2: 'C D' }, 'X1')).toBe('Scorecard_A_B-vs-C_D-X1');
  });
  it('builds the scorecard HTML with scores, names and figures, and escapes text', () => {
    const html = buildScorecardHtml('M1', match, helpers);
    expect(html).toContain('145/4');
    expect(html).toContain('Raja');
    expect(html).toContain('>62<');
    expect(html).toContain('Extras: 6');
    expect(html).toContain('Result: Chennai Kings');
    expect(html).toContain('Ground &lt;1&gt;');
    expect(html).not.toContain('Ground <1>');
  });
  it('returns the PDF as base64 (no file path), asking the library for base64', async () => {
    const convert = jest.fn().mockResolvedValue({ base64: 'QUJD', filePath: '/some/path.pdf' });
    jest.doMock('react-native-html-to-pdf', () => ({ __esModule: true, default: { convert } }), { virtual: true });
    const out = await createScorecardPdf('M1', match, helpers);
    expect(out).toEqual({ base64: 'QUJD', fileName: 'Scorecard_Chennai_Kings-vs-Madurai_XI-M1' });
    expect(convert.mock.calls[0][0]).toMatchObject({ base64: true });
    expect(convert.mock.calls[0][0].directory).toBeUndefined();
  });
  it('throws a clear error when the library gives no PDF (so the screen shows it, not text)', async () => {
    jest.resetModules();
    jest.doMock('react-native-html-to-pdf', () => ({ __esModule: true, default: { convert: jest.fn().mockResolvedValue({}) } }), { virtual: true });
    const { createScorecardPdf: fresh } = require('../scorecardPdf');
    await expect(fresh('M1', match, helpers)).rejects.toThrow('could not be created');
  });
});

// ── Enhanced PDF (optional, unlocked by a rewarded ad) ──
import { fallOfWicketsText, runsPerOver } from '../scorecardPdf';

const withBalls = {
  ...match,
  status: 'completed',
  team1Players: [{ id: 0, name: 'Raja' }, { id: 1, name: 'Kumar' }, { id: 2, name: 'Vijay' }],
  innings1: {
    ...match.innings1,
    ballHistory: [
      { result: '1', over: 0, ball: 0, batsmanId: 0, bowlerId: 10 }, { result: '4', over: 0, ball: 1, batsmanId: 0, bowlerId: 10 },
      { result: 'W', over: 0, ball: 2, batsmanId: 1, bowlerId: 10 }, { result: 'WD', over: 0, ball: 2, batsmanId: 0, bowlerId: 10 },
      { result: '6', over: 1, ball: 0, batsmanId: 0, bowlerId: 10 }, { result: '2W(RO)', over: 1, ball: 1, batsmanId: 2, bowlerId: 10 },
    ],
  },
};

describe('enhanced PDF', () => {
  it('fall of wickets uses the running score at each wicket, including a run-out with runs', () => {
    expect(fallOfWicketsText(withBalls.innings1, withBalls.team1Players, helpers.nameFor)).toBe('1-5 (Kumar, 0.3 ov), 2-14 (Vijay, 1.2 ov)');
  });
  it('fall of wickets is empty when nobody was out', () => {
    expect(fallOfWicketsText({ ballHistory: [{ result: '4', over: 0, ball: 0 }] }, [], helpers.nameFor)).toBe('');
    expect(fallOfWicketsText(undefined, [], helpers.nameFor)).toBe('');
  });
  it('runs per over counts wides and run-out runs in the over they came', () => {
    expect(runsPerOver(withBalls.innings1)).toEqual([6, 8]);
    expect(runsPerOver(undefined)).toEqual([]);
  });
  it('the standard PDF is unchanged: no enhanced content', () => {
    const html = buildScorecardHtml('M1', withBalls, helpers);
    expect(html).not.toContain('Fall of wickets');
    expect(html).not.toContain('Runs per over');
    expect(html).not.toContain('Match highlights');
  });
  it('the enhanced PDF keeps everything in the standard one and adds the extras', () => {
    const std = buildScorecardHtml('M1', withBalls, helpers);
    const enh = buildScorecardHtml('M1', withBalls, helpers, true);
    for (const must of ['145/4', 'Raja', '>62<', 'Extras: 6', 'Result: Chennai Kings']) expect(enh).toContain(must);
    expect(enh).toContain('Fall of wickets');
    expect(enh).toContain('1-5 (Kumar, 0.3 ov)');
    expect(enh).toContain('Runs per over');
    expect(enh).toContain('Match highlights');
    expect(enh.length).toBeGreaterThan(std.length);
  });
  it('highlight text is escaped, so a player name cannot break the page', () => {
    const evil = { ...withBalls, team1Players: [{ id: 0, name: '<img src=x>' }, { id: 1, name: 'K' }, { id: 2, name: 'V' }] };
    const enh = buildScorecardHtml('M1', evil, helpers, true);
    expect(enh).not.toContain('<img src=x>');
  });
  it('the enhanced file has its own name, so it never overwrites the standard one', async () => {
    jest.resetModules();
    const convert = jest.fn().mockResolvedValue({ base64: 'QUJD' });
    jest.doMock('react-native-html-to-pdf', () => ({ __esModule: true, default: { convert } }), { virtual: true });
    const { createScorecardPdf: fresh } = require('../scorecardPdf');
    const out = await fresh('M1', withBalls, helpers, true);
    expect(out.fileName).toBe('Scorecard_Chennai_Kings-vs-Madurai_XI-M1_enhanced');
    expect((await fresh('M1', withBalls, helpers)).fileName).toBe('Scorecard_Chennai_Kings-vs-Madurai_XI-M1');
  });
});
