import { getOversString, statKey } from './cricketLogic';
import { buildHighlights, topMoments, runsFromToken, isWicketToken } from './highlights';

// Builds the scorecard as HTML, turns it into a real PDF on the device, and
// returns the file path. Nothing here talks to the network, so it works
// offline. Throws (never falls back to text) when the PDF cannot be made.

const esc = (v: any): string =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

type Helpers = {
  nameFor: (p: any) => string;
  formatDismissal: (bs: any, bowlingPlayers: any[]) => string;
};

/** Fall of wickets from the ball record: "1-23 (Arun, 3.2 ov), 2-40 (Bala, 6.1 ov)". Empty if none. */
export const fallOfWicketsText = (inn: any, players: any[], nameFor: (p: any) => string): string => {
  let score = 0, wk = 0;
  const parts: string[] = [];
  for (const b of inn?.ballHistory ?? []) {
    if (!b || b.type === 'NEW_BATSMAN' || typeof b.result !== 'string') continue;
    score += runsFromToken(b.result);
    if (isWicketToken(b.result)) {
      wk += 1;
      const p = (players ?? []).find((x: any) => x.id === b.batsmanId);
      const ov = b.over != null ? `, ${b.over}.${(b.ball ?? 0) + 1} ov` : '';
      parts.push(`${wk}-${score} (${p ? nameFor(p) : 'Batter'}${ov})`);
    }
  }
  return parts.join(', ');
};

/** Runs scored in each over (index 0 = over 1), counting every extra run in the over it came in. */
export const runsPerOver = (inn: any): number[] => {
  const out: number[] = [];
  for (const b of inn?.ballHistory ?? []) {
    if (!b || b.type === 'NEW_BATSMAN' || typeof b.result !== 'string' || typeof b.over !== 'number') continue;
    out[b.over] = (out[b.over] ?? 0) + runsFromToken(b.result);
  }
  return Array.from(out, (v) => v ?? 0);
};

const inningsHtml = (
  teamName: string,
  battingPlayers: any[],
  bowlingPlayers: any[],
  inn: any,
  { nameFor, formatDismissal }: Helpers,
  enhanced = false
): string => {
  const stats = inn?.batsmanStats ?? {};
  const batted = (battingPlayers ?? []).filter((p: any) => {
    const bs = stats[statKey(p.id)];
    return bs && (bs.balls > 0 || bs.isOut);
  });
  const yetToBat = (battingPlayers ?? []).filter((p: any) => !batted.includes(p));

  const batRows = batted.map((p: any) => {
    const bs = stats[statKey(p.id)];
    const sr = bs.balls > 0 ? ((bs.runs / bs.balls) * 100).toFixed(1) : '0.0';
    return `<tr><td>${esc(nameFor(p))}${p.isCaptain ? ' (C)' : ''}${p.isWicketKeeper ? ' (WK)' : ''}
      <div class="sub">${esc(formatDismissal(bs, bowlingPlayers))}</div></td>
      <td class="n b">${bs.runs}</td><td class="n">${bs.balls}</td><td class="n">${bs.fours ?? 0}</td><td class="n">${bs.sixes ?? 0}</td><td class="n">${sr}</td></tr>`;
  }).join('');

  const ex = inn?.extras ?? {};
  const totalExtras = (ex.wides ?? 0) + (ex.noBalls ?? 0) + (ex.byes ?? 0) + (ex.legByes ?? 0) + (ex.penalty ?? 0);

  const bowlRows = (Object.values(inn?.bowlerStats ?? {}) as any[])
    .filter((bw: any) => bw && ((bw.overs ?? 0) > 0 || (bw.balls ?? 0) > 0 || (bw.wides ?? 0) > 0 || (bw.noBalls ?? 0) > 0))
    .map((bw: any) => {
      const p = (bowlingPlayers ?? []).find((x: any) => x.id === bw.playerId);
      const name = p ? nameFor(p) : 'Player ' + ((bw.playerId ?? 0) + 1);
      const total = (bw.overs ?? 0) + (bw.balls ?? 0) / 6;
      const eco = total > 0 ? (bw.runs / total).toFixed(1) : '0.0';
      return `<tr><td>${esc(name)}</td><td class="n">${bw.overs}.${bw.balls}</td><td class="n">${bw.maidens ?? 0}</td><td class="n">${bw.runs}</td><td class="n b">${bw.wickets ?? 0}</td><td class="n">${eco}</td></tr>`;
    }).join('');

  return `
  <h2>${esc(teamName)} <span class="score">${inn?.runs ?? 0}/${inn?.wickets ?? 0} (${getOversString(inn?.overs ?? 0, inn?.balls ?? 0)} ov)</span></h2>
  <table><tr><th>Batter</th><th class="n">R</th><th class="n">B</th><th class="n">4s</th><th class="n">6s</th><th class="n">SR</th></tr>${batRows}</table>
  <p class="extras">Extras: ${totalExtras} (W ${ex.wides ?? 0}, NB ${ex.noBalls ?? 0}, B ${ex.byes ?? 0}, LB ${ex.legByes ?? 0}, PTY ${ex.penalty ?? 0})</p>
  ${yetToBat.length ? `<p class="extras">Yet to bat: ${esc(yetToBat.map(nameFor).join(', '))}</p>` : ''}
  <table><tr><th>Bowler</th><th class="n">O</th><th class="n">M</th><th class="n">R</th><th class="n">W</th><th class="n">Eco</th></tr>${bowlRows}</table>
  ${enhanced ? enhancedInningsHtml(inn, battingPlayers, nameFor) : ''}`;
};

// Extra pages for the optional Enhanced PDF: fall of wickets and runs in each over.
const enhancedInningsHtml = (inn: any, battingPlayers: any[], nameFor: (p: any) => string): string => {
  const fow = fallOfWicketsText(inn, battingPlayers, nameFor);
  const overs = runsPerOver(inn);
  return `${fow ? `<p class="extras"><b>Fall of wickets:</b> ${esc(fow)}</p>` : ''}
  ${overs.length ? `<p class="extras"><b>Runs per over:</b> ${overs.map((r, i) => `${i + 1}: ${r}`).join(' &nbsp; ')}</p>` : ''}`;
};

export const buildScorecardHtml = (matchId: string, match: any, helpers: Helpers, enhanced = false): string => `
<html><head><meta charset="utf-8"><style>
  body { font-family: Helvetica, Arial, sans-serif; color: #111; padding: 8px; }
  h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 16px; margin: 18px 0 6px; border-bottom: 2px solid #1a6fa8; padding-bottom: 4px; }
  .score { float: right; } .meta { color: #555; font-size: 12px; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 6px; }
  th { text-align: left; background: #eef3f8; padding: 5px; } td { padding: 5px; border-bottom: 1px solid #e3e3e3; vertical-align: top; }
  .n { text-align: right; width: 38px; } .b { font-weight: bold; } .sub { color: #666; font-size: 10px; }
  .extras { font-size: 11px; color: #333; margin: 2px 0 8px; } .result { font-size: 14px; font-weight: bold; margin-top: 16px; }
</style></head><body>
  <h1>${esc(match.team1)} vs ${esc(match.team2)}</h1>
  <div class="meta">${esc(match.venue ?? '')}${match.venue ? ' • ' : ''}Match ID: ${esc(matchId)}</div>
  ${inningsHtml(match.team1, match.team1Players, match.team2Players, match.innings1, helpers, enhanced)}
  ${match.innings2 ? inningsHtml(match.team2, match.team2Players, match.team1Players, match.innings2, helpers, enhanced) : ''}
  ${enhanced ? highlightsHtml(match) : ''}
  ${match.winner ? `<div class="result">Result: ${esc(match.winner)}</div>` : ''}
  ${match.summaryText ? `<p class="extras">${esc(match.summaryText).replace(/\n/g, '<br/>')}</p>` : ''}
</body></html>`;

// The top moments of the match (boundaries, wickets, milestones, result), for the Enhanced PDF.
const highlightsHtml = (match: any): string => {
  const list = topMoments(buildHighlights(match), 10);
  if (!list.length) return '';
  return `<h2>Match highlights</h2><table>${list.map((h) => `<tr><td>${esc(h.text)}${h.score ? ` — ${esc(h.score)}` : ''}</td></tr>`).join('')}</table>`;
};

/** Builds a safe file name (letters, digits, dash, underscore). */
export const pdfFileName = (match: any, matchId: string) =>
  `Scorecard_${`${match?.team1}-vs-${match?.team2}-${matchId}`.replace(/[^a-z0-9-]+/gi, '_')}`;

/** The base64 PDF as a data link the share sheet accepts (no file path involved). */
export const pdfDataUrl = (base64: string) => `data:application/pdf;base64,${base64}`;

// Returns the PDF as base64 text. It deliberately does NOT hand back a file
// path: the share library can only open files from its own cache / Downloads
// folders, and a path from the PDF library's folder made it crash on Android
// ("Uri.getScheme() on a null object reference"). Sharing the contents avoids that.
export const createScorecardPdf = async (matchId: string, match: any, helpers: Helpers, enhanced = false): Promise<{ base64: string; fileName: string }> => {
  // Loaded lazily so a missing native module surfaces as a clear error here
  // rather than crashing the whole screen at import time.
  let RNHTMLtoPDF: any;
  try {
    RNHTMLtoPDF = require('react-native-html-to-pdf').default ?? require('react-native-html-to-pdf');
  } catch {
    throw new Error('PDF support is not installed in this build. Please update the app.');
  }
  const fileName = pdfFileName(match, matchId) + (enhanced ? '_enhanced' : '');
  const res = await RNHTMLtoPDF.convert({
    html: buildScorecardHtml(matchId, match, helpers, enhanced),
    fileName,
    base64: true,
  });
  if (!res?.base64) throw new Error('The PDF file could not be created.');
  return { base64: res.base64, fileName };
};
