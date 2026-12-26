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
    expect(pdfFileName({ team1: 'A/B', team2: 'C D' }, 'X1')).toBe('cricscores_A_B_vs_C_D_X1');
    expect(pdfFileName({ team1: 'Chennai Kings', team2: 'Madurai XI' }, 'AB12CD')).toBe('cricscores_Chennai_Kings_vs_Madurai_XI_AB12CD');
    expect(pdfFileName({}, 'M1')).toBe('cricscores_Team_vs_Team_M1');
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
  it('centres the teams, puts Match ID then venue in the corner, adds the watermark', () => {
    const html = buildScorecardHtml('M1', match, helpers);
    expect(html).toContain('h1 { font-size: 20px; margin: 0 0 4px; text-align: center; }');
    expect(html).toMatch(/\.corner \{[^}]*text-align: right/);
    expect(html).toContain('<div class="mid">Match ID: M1</div><div class="venue">Ground &lt;1&gt;</div>');
    expect(html).not.toContain('Venue:');
    expect(html).toContain('<div class="wm">CRICSCORES</div>');
    expect(html.indexOf('Match ID: M1')).toBeLessThan(html.indexOf('Chennai Kings vs Madurai XI'));
  });
  it('shows the toss, and the result then Player of the Match at the bottom', () => {
    const full = { ...match, tossWinner: 'Madurai XI', tossChoice: 'Bowl', winner: 'Chennai Kings won by 25 runs', manOfMatch: { name: 'Arun Kumar' } };
    const html = buildScorecardHtml('M1', full, helpers);
    expect(html).toContain('Madurai XI won the toss and chose to bowl');
    expect(html).toContain('Result: Chennai Kings won by 25 runs');
    expect(html).toContain('Player of the Match: Arun Kumar');
    expect(html.indexOf('Result:')).toBeLessThan(html.indexOf('Player of the Match'));
  });
  it('leaves out toss and Player of the Match when not recorded', () => {
    const html = buildScorecardHtml('M1', match, helpers);
    expect(html).not.toContain('won the toss');
    expect(html).not.toContain('Player of the Match');
  });
  it('returns the PDF as base64 (no file path), asking the library for base64', async () => {
    const convert = jest.fn().mockResolvedValue({ base64: 'QUJD', filePath: '/some/path.pdf' });
    jest.doMock('react-native-html-to-pdf', () => ({ __esModule: true, default: { convert } }), { virtual: true });
    const out = await createScorecardPdf('M1', match, helpers);
    expect(out).toEqual({ base64: 'QUJD', fileName: 'cricscores_Chennai_Kings_vs_Madurai_XI_M1' });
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
