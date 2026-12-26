import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const server = await createServer({ server: { middlewareMode: 'ssr', hmr: false }, appType: 'custom' });
const { default: Overlay } = await server.ssrLoadModule('/src/Overlay.jsx');

const baseMatch = {
  team1: 'Chennai Kings', team2: 'Madurai XI',
  team1Logo: null, team2Logo: null,
  totalOvers: 20,
  currentInnings: 1,
  team1Players: [{ id: 0, name: 'Raja' }, { id: 1, name: 'Kumar' }, { id: 2, name: 'Vijay' }],
  team2Players: [{ id: 10, name: 'Arun' }, { id: 11, name: 'Suresh' }],
  status: 'live',
  innings1: {
    runs: 145, wickets: 4, overs: 17, balls: 2,
    strikerId: 0, nonStrikerId: 1, currentBowlerId: 10,
    batsmanStats: {
      p0: { runs: 62, balls: 43, fours: 5, sixes: 2, isOut: false },
      p1: { runs: 21, balls: 17, fours: 1, sixes: 0, isOut: false },
    },
    bowlerStats: { p10: { overs: 3, balls: 2, maidens: 0, runs: 24, wickets: 2 } },
    ballHistory: [
      { result: '1' }, { result: '4' }, { result: 'W', over: 10, ball: 3, batsmanId: 2, fielderName: 'Arun' },
      { result: '6' }, { result: '1' },
    ],
  },
  innings2: null,
};

const chasingMatch = {
  ...baseMatch,
  currentInnings: 2,
  innings2: {
    ...baseMatch.innings1,
    runs: 100, wickets: 2, overs: 15, balls: 0,
    batsmanStats: { p0: { runs: 40, balls: 30, fours: 3, sixes: 1, isOut: false }, p1: { runs: 20, balls: 15, fours: 2, sixes: 0, isOut: false } },
  },
};

let failures = 0;
const check = (label, ok, extra = '') => {
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + label + (extra ? ' ' + extra : ''));
  if (!ok) failures++;
};

const render = (match, opts = {}) =>
  renderToStaticMarkup(
    React.createElement(Overlay, { match, themeId: 'classic', layout: 'full', hidden: [], sponsorText: '', sponsorLogo: '', tournamentName: 'Summer Cup', connectionLost: false, ...opts })
  );

const h1 = render(baseMatch);
['145/4', '17.2', 'Raja', '62', '43', 'Kumar', '21', 'Arun', '3.2-0-24-2', 'Chennai Kings', 'Summer Cup'].forEach((s) =>
  check('1st innings contains "' + s + '"', h1.includes(s))
);
check('1st innings hides target/RRR', !h1.includes('TGT'));
// Structural, not just substring — catches a striker/non-striker (or
// batter/bowler) figures mixup that plain .includes() checks would miss,
// since every individual number would still be present SOMEWHERE in the
// document even if attached to the wrong name.
check('striker Raja is paired with HIS OWN figures, not swapped with Kumar', /Raja<\/span><span class="ov__batterFigs">62 \(43\)/.test(h1));
check('non-striker Kumar is paired with HIS OWN figures, not swapped with Raja', /Kumar<\/span><span class="ov__batterFigs">21 \(17\)/.test(h1));
check('bowler Arun is paired with his own figures', /Arun<\/span><span class="ov__bowlerFigs">3\.2-0-24-2/.test(h1));

const h2 = render(chasingMatch);
['100/2', '15.0', 'TGT 146', 'NEED 46', 'RRR'].forEach((s) => check('chase contains "' + s + '"', h2.includes(s)));

const h3 = render(baseMatch, { layout: 'bar' });
check('bar layout omits bowler block', !h3.includes('ov__bowler'));
check('bar layout omits branding block', !h3.includes('ov__brand'));

const h4 = render(baseMatch, { hidden: ['partnership', 'fow'] });
check('hide= suppresses partnership', !h4.includes('ov__partnership'));
check('hide= suppresses fow', !h4.includes('ov__fow'));

const notOpen = { ...baseMatch, currentInnings: 2, innings2: { ...baseMatch.innings1, strikerId: -1, nonStrikerId: -2 } };
const h5 = render(notOpen, { tournamentName: '' });
check('2nd innings not yet open renders nothing', h5 === '', 'got: ' + JSON.stringify(h5));

// A retirement never appears in ballHistory (src/engine/reduce.ts only
// pushes a BALL kind there) — the innings' real `wickets` count is the only
// place it shows up. FOW must still list it (as "ret", not silently
// dropped), and partnership must flag itself approximate.
const withRetirement = {
  ...baseMatch,
  innings1: {
    ...baseMatch.innings1,
    wickets: 5, // one more than ballHistory's single "W" token accounts for
    retired: [{ playerId: 2, type: 'RETIRED_HURT', returned: false }],
  },
};
const h6 = render(withRetirement);
check('FOW lists a retirement it cannot see in ballHistory, instead of dropping it', /4-ret/.test(h6));
check('partnership is marked approximate while a retirement is unresolved', h6.includes('~Raja'));

// ── Templates, language and saved-look handling (Ticker) ──────────────
const { default: Ticker } = await server.ssrLoadModule('/src/Ticker.jsx');
const { mergeConfig, TEMPLATES, DEFAULT_CONFIG } = await server.ssrLoadModule('/src/config.js');
const { LANGUAGES, makeT } = await server.ssrLoadModule('/src/i18n.js');

const renderTicker = (match, cfg) =>
  renderToStaticMarkup(React.createElement(Ticker, { match, config: mergeConfig(cfg), tournamentName: 'Summer Cup', connectionLost: false }));

for (const tpl of TEMPLATES) {
  const bar = tpl.kind === 'bar';
  const live = renderTicker(baseMatch, { template: tpl.id });
  check(`template ${tpl.id}: shows the score and overs`, bar ? live.includes('145-4') && live.includes('17.2 (20)') : live.includes('145/4') && live.includes('17.2'));
  check(`template ${tpl.id}: identifies the batting team`, bar ? live.includes('>CK<') : live.includes('Chennai Kings'));
  const chase = renderTicker(chasingMatch, { template: tpl.id });
  check(`template ${tpl.id}: chase shows runs needed (46)`, chase.includes('46'));
  check(`template ${tpl.id}: renders nothing before innings opens`, renderTicker(notOpen, { template: tpl.id }) === '');
  check(`template ${tpl.id}: has the CRICSCORES watermark`, live.includes('>CRICSCORES<') && live.includes('position:fixed'));
}
// Detailed templates show the batters and the bowler; compact ones are shorter.
['classic', 'broadcast', 'sidebar'].forEach((id) => {
  const h = renderTicker(baseMatch, { template: id });
  check(`detailed template ${id}: striker Raja with 62`, /Raja/.test(h) && h.includes('62'));
  check(`detailed template ${id}: bowler Arun`, h.includes('Arun'));
});
check('minimal template omits batter names', !renderTicker(baseMatch, { template: 'minimal' }).includes('Kumar'));

// Customisation: colours, font, size, hidden blocks, safe images.
const custom = renderTicker(baseMatch, { template: 'broadcast', colors: { primary: '#ff0000' }, font: 'serif', scale: 1.4 });
check('custom colour is applied', custom.includes('#ff0000'));
check('custom font is applied', custom.includes('Georgia'));
check('custom size is applied', custom.includes('--ov-scale:1.4'));
check('size is clamped to a safe range', mergeConfig({ scale: 99 }).scale === 3 && mergeConfig({ scale: 0.01 }).scale === 0.7 && mergeConfig({ scale: 2.4 }).scale === 2.4);
check('unknown template falls back to classic', mergeConfig({ template: 'nope' }).template === 'classic');
check('empty/garbage config gives the defaults', JSON.stringify(mergeConfig(null)) === JSON.stringify(DEFAULT_CONFIG) && mergeConfig('x').template === 'classic');
const hiddenBowler = renderTicker(baseMatch, { template: 'sidebar', show: { bowler: false } });
check('show.bowler=false hides the bowler block', !hiddenBowler.includes('Arun'));
const evil = renderTicker({ ...baseMatch, team1Logo: 'javascript:alert(1)' }, { template: 'broadcast' });
check('non-http logo links are never drawn', !evil.includes('javascript:'));
check('tournament name from settings overrides the match one', renderTicker(baseMatch, { template: 'sidebar', brand: { tournamentName: 'Premier Cup' } }).includes('Premier Cup'));

// Up to 5 tournament and 5 sponsor logos; an older single logo still shows.
const imgs = (h, cls) => (h.match(new RegExp('<div class="' + cls + '"[^>]*>.*?</div>'))?.[0].match(/<img /g) ?? []).length;
const L = (n) => Array.from({ length: n }, (_, i) => `https://x.test/l${i}.png`);
const multi = renderTicker(baseMatch, { template: 'sidebar', brand: { tournamentName: 'Cup', tournamentLogos: L(7) }, sponsor: { text: 'Acme', logos: L(3) } });
check('sidebar draws at most 5 tournament logos', imgs(multi, 'tp__tag') === 5);
check('sidebar draws all 3 sponsor logos', imgs(multi, 'tp__sponsor') === 3);
const single = renderTicker(baseMatch, { template: 'sidebar', brand: { tournamentName: 'Cup', tournamentLogo: 'https://x.test/old.png' } });
check('an older single tournament logo is still drawn', single.includes('https://x.test/old.png'));
const bcLogos = renderTicker(baseMatch, { template: 'broadcast', brand: { tournamentName: 'Cup', tournamentLogos: L(2) } });
check('broadcast draws both tournament logos', imgs(bcLogos, 'tp__tag') === 2);
check('classic layout draws sponsor logos', (renderTicker(baseMatch, { template: 'classic', sponsor: { text: 'Acme', logos: L(2) } }).match(/ov__sponsorLogo/g) ?? []).length === 2);

// Language: labels change, names and numbers never do.
for (const lang of LANGUAGES.map((l) => l.id)) {
  const h = renderTicker(chasingMatch, { template: 'sidebar', lang });
  check(`language ${lang}: names and numbers unchanged`, h.includes('Chennai Kings') && h.includes('Madurai XI') && h.includes('100/2') && h.includes('146'));
  if (lang !== 'en') check(`language ${lang}: labels are translated`, !h.includes('NEED') && !h.includes('Batting') && h.includes(makeT(lang)('need')));
}
check('missing translation falls back to English', makeT('ta')('nonexistent_key') === 'nonexistent_key' && makeT('xx')('crr') === 'CRR');
check('language does not change classic overlay numbers', renderTicker(chasingMatch, { template: 'classic', lang: 'hi' }).includes('100/2'));

// ── Full cards: batting scorecard, bowling scorecard, match summary ──
const cardMatch = {
  ...baseMatch,
  innings1: {
    ...baseMatch.innings1,
    battingOrder: [0, 1, 2],
    batsmanStats: {
      p0: { runs: 62, balls: 43, fours: 5, sixes: 2, isOut: false },
      p1: { runs: 21, balls: 17, fours: 1, sixes: 0, isOut: false },
      p2: { runs: 9, balls: 8, fours: 1, sixes: 0, isOut: true, dismissalType: 'CAUGHT', fielderName: 'Suresh', bowlerId: 10 },
    },
    extras: { wides: 3, noBalls: 1, byes: 2, legByes: 0, penalty: 0 },
    bowlerStats: { p10: { overs: 3, balls: 2, maidens: 1, runs: 24, wickets: 2 }, p11: { overs: 2, balls: 0, maidens: 0, runs: 30, wickets: 0 } },
  },
};
const renderCard = (match, view, cfg = {}, inn = null) =>
  renderToStaticMarkup(React.createElement(Ticker, { match, config: mergeConfig(cfg), tournamentName: '', connectionLost: false, view, inn }));

const bat = renderCard(cardMatch, 'batting');
check('batting card: lists all three batters', ['Raja', 'Kumar', 'Vijay'].every((n) => bat.includes(n)));
check('batting card: Raja paired with his own 62 and 43', /Raja<\/b>[\s\S]*?<b>62<\/b><\/td><td>43</.test(bat));
check('batting card: dismissal line "c Suresh b Arun"', bat.includes('c Suresh b Arun'));
check('batting card: not out for batters at the crease', (bat.match(/not out/g) ?? []).length === 2);
check('batting card: extras total 6 with detail', bat.includes('Extras: 6') && bat.includes('3w 1nb 2b 0lb'));
check('batting card: total and fall of wickets', bat.includes('145/4') && bat.includes('FOW'));
check('batting card: striker marked', bat.includes('▶'));
const bowl = renderCard(cardMatch, 'bowling');
check('bowling card: both bowlers with figures', bowl.includes('Arun') && bowl.includes('Suresh') && bowl.includes('3.2') && bowl.includes('>24<') && bowl.includes('>30<'));
check('bowling card: economy computed (24 off 3.2 = 7.2)', bowl.includes('7.2'));
check('bowling card: current bowler marked', bowl.includes('▶'));
const sum = renderCard({ ...cardMatch, status: 'completed', winner: 'Chennai Kings', result: { text: 'Chennai Kings won by 12 runs' }, manOfMatch: { name: 'Raja' }, currentInnings: 2, innings2: { ...cardMatch.innings1, runs: 133, wickets: 8 } }, 'summary');
check('summary: both team scores', sum.includes('145/4') && sum.includes('133/8'));
check('summary: result text and player of the match', sum.includes('won by 12 runs') && sum.includes('Player of the Match'));
check('summary: top scorer shown', sum.includes('Top scorer') && sum.includes('62 (43)'));
check('batting / summary cards carry the CRICSCORES watermark', renderCard(cardMatch, 'batting').includes('>CRICSCORES<') && sum.includes('>CRICSCORES<'));
const liveSum = renderCard({ ...cardMatch, currentInnings: 2, innings2: { ...cardMatch.innings1, runs: 100, wickets: 2, overs: 15, balls: 0 } }, 'summary');
check('summary (live chase): shows what is needed', liveSum.includes('need 46') && liveSum.includes('from 30 balls'));
check('cards render nothing when the innings does not exist', renderCard({ ...baseMatch, innings1: null }, 'batting') === '');
check('?inn=2 pins the second innings', renderCard({ ...cardMatch, currentInnings: 1, innings2: { ...cardMatch.innings1, runs: 77, wickets: 1 } }, 'batting', {}, 2).includes('77/1'));
check('card honours language but not names', renderCard(cardMatch, 'batting', { lang: 'hi' }).includes('Raja') && renderCard(cardMatch, 'batting', { lang: 'hi' }).includes('नाबाद'));
check('card uses custom colour', renderCard(cardMatch, 'bowling', { colors: { primary: '#ff0000' } }).includes('#ff0000'));

// ── Details seen in other broadcast tickers: projected score, this-over balls, codes, toss ──
const { buildView, teamCode } = await server.ssrLoadModule('/src/view.js');
check('team code: two words -> initials', teamCode('Chennai Kings') === 'CK');
check('team code: one word -> first 3 letters', teamCode('Ahmedabad') === 'AHM');
check('team code: empty is safe', teamCode('') === '' && teamCode(null) === '');
const ov = buildView({ ...baseMatch, tossWinner: 'Chennai Kings', tossChoice: 'bat' });
check('projected: 145/4 after 17.2 of 20 overs = 168', ov.projected === Math.round(145 + (145 / (17 + 2 / 6)) * (20 - 17 - 2 / 6)));
check('projected: not shown in a chase', buildView(chasingMatch).projected === null);
check('projected: not shown before a ball is bowled', buildView({ ...baseMatch, innings1: { ...baseMatch.innings1, overs: 0, balls: 0 } }).projected === null);
check('toss line data', ov.toss.team === 'Chennai Kings' && ov.toss.bat === true && buildView({ ...baseMatch, tossWinner: 'A', tossChoice: 'Field' }).toss.bat === false);
check('no toss when not recorded', buildView(baseMatch).toss === null);
const overMatch = { ...baseMatch, innings1: { ...baseMatch.innings1, overs: 3, balls: 2, ballHistory: [
  { result: '1', over: 2, ball: 5 }, { result: '4', over: 3, ball: 0 }, { result: 'WD', over: 3, ball: 0 }, { result: 'W', over: 3, ball: 1, batsmanId: 0 } ] } };
check('this-over balls include extras and wickets, not the earlier over', JSON.stringify(buildView(overMatch).recent) === JSON.stringify(['4', 'WD', 'W']));
const justEnded = { ...baseMatch, innings1: { ...baseMatch.innings1, overs: 4, balls: 0, ballHistory: [{ result: '1', over: 3, ball: 4 }, { result: '2', over: 3, ball: 5 }] } };
check('right after an over ends, the finished over stays visible', JSON.stringify(buildView(justEnded).recent) === JSON.stringify(['1', '2']));
const bc = renderTicker({ ...baseMatch, tossWinner: 'Chennai Kings', tossChoice: 'bat' }, { template: 'broadcast' });
check('broadcast shows projected score and toss', bc.includes('PROJECTED') && bc.includes('opt to bat'));
check('broadcast hides the toss line during a chase', !renderTicker({ ...chasingMatch, tossWinner: 'A', tossChoice: 'bat' }, { template: 'broadcast' }).includes('opt to'));
check('classic shows projected in the first innings', renderTicker(baseMatch, { template: 'classic' }).includes('PROJECTED'));
check('projected label is translated', renderTicker(baseMatch, { template: 'sidebar', lang: 'hi' }).includes('अनुमानित'));

// ── The 19 bar designs: all show the same information, in their own style ──
const { BAR_STYLES } = await server.ssrLoadModule('/src/variants.js');
check('there are 19 bar designs with unique ids and names', BAR_STYLES.length === 19 && new Set(BAR_STYLES.map((b) => b.id)).size === 19 && new Set(BAR_STYLES.map((b) => b.name)).size === 19);
check('bar designs are listed as templates', BAR_STYLES.every((b) => TEMPLATES.some((t) => t.id === b.id && t.kind === 'bar')));
const barMatch = { ...baseMatch, tossWinner: 'Chennai Kings', tossChoice: 'bat', team1Logo: 'https://x/a.png', team2Logo: 'https://x/b.png' };
const chaseBar = { ...chasingMatch, team1Logo: 'https://x/a.png', team2Logo: 'https://x/b.png' };
for (const b of BAR_STYLES) {
  const h = renderTicker(barMatch, { template: b.id });
  check(`bar ${b.id}: batters, bowler, this-over, projected, toss`, ['Raja', 'Kumar', 'Arun', 'PROJECTED', 'opt to bat'].every((x) => h.includes(x)) && h.includes('sb__ball'));
  check(`bar ${b.id}: bowler figures runs-wickets (overs)`, h.includes('<b>24-2</b><span>(3.2)</span>'));
  check(`bar ${b.id}: both team logos`, (h.match(/class="sb__logo"/g) ?? []).length === 2);
  const c = renderTicker(chaseBar, { template: b.id });
  check(`bar ${b.id}: chase shows target 146, need and balls, RRR`, c.includes('146') && c.includes('sb__target') && c.includes('NEED') && c.includes('RRR') && !c.includes('opt to'));
  check(`bar ${b.id}: shape class`, h.includes(`sb--${b.shape}`));
  check(`bar ${b.id}: top strip only when the design has one`, h.includes('sb__top') === !!b.top);
}
const custom2 = renderTicker(baseMatch, { template: 'green-field', colors: { primary: '#123456', secondary: '#654321', text: '#abcdef', accent: '#fedcba' } });
check('bar: custom colours replace the design colours', ['#123456', '#654321', '#abcdef', '#fedcba'].every((x) => custom2.includes(x)));
check('bar: position top flips the bar', renderTicker(baseMatch, { template: 'amber-wave', position: 'top' }).includes('sb--top'));
check('bar: logos can be hidden', !renderTicker({ ...barMatch }, { template: 'slim-white', show: { logo: false } }).includes('sb__logo'));
check('bar: batters and bowler can be hidden', !renderTicker(baseMatch, { template: 'slim-white', show: { batsmen: false, bowler: false } }).includes('Kumar'));
check('bar: language changes labels, not names', renderTicker(chasingMatch, { template: 'navy-slate', lang: 'ta' }).includes('தேவை') && renderTicker(chasingMatch, { template: 'navy-slate', lang: 'ta' }).includes('Madurai XI') === false);
check('bar: unsafe logo links are not drawn', !renderTicker({ ...baseMatch, team1Logo: 'javascript:1' }, { template: 'gold-rush' }).includes('javascript:'));

// The app's bar list (src/utils/overlayConfig.ts) must match the web designs exactly.
import { readFileSync } from 'node:fs';
const appTs = readFileSync('../src/utils/overlayConfig.ts', 'utf8');
for (const b of BAR_STYLES) check(`app lists bar design ${b.id} (${b.name})`, appTs.includes(`id: '${b.id}', name: '${b.name}'`) && /type BarStyleId = [^;]*/.exec(appTs)[0].includes(`'${b.id}'`));
check('app size choices reach Max (2.5)', appTs.includes("label: 'Max', value: 2.5"));

// ── Wicket pop-up shows how much the batter scored ──
const { default: EventGraphic } = await server.ssrLoadModule('/src/EventGraphic.jsx');
const { dismissalText } = await server.ssrLoadModule('/src/view.js');
const ev = (payload, lang = 'en') => renderToStaticMarkup(React.createElement(EventGraphic, { event: { type: 'WICKET', key: 'k', payload }, t: makeT(lang) }));
const wk = ev({ name: 'Vijay', runs: 62, balls: 43, fours: 5, sixes: 2, sr: '144.2', how: 'c Suresh b Arun', fow: '145-4', dismissalType: 'CAUGHT' });
check('wicket pop-up: name and OUT', wk.includes('Vijay') && wk.includes('OUT'));
check('wicket pop-up: runs and balls 62 (43)', /<b>62<\/b> \(43\)/.test(wk));
check('wicket pop-up: fours, sixes, strike rate', wk.includes('4s 5') && wk.includes('6s 2') && wk.includes('SR 144.2'));
check('wicket pop-up: how out and score when it fell', wk.includes('c Suresh b Arun') && wk.includes('FOW 145-4'));
check('wicket pop-up: a duck is shown as 0 (2)', /<b>0<\/b> \(2\)/.test(ev({ name: 'A', runs: 0, balls: 2, fours: 0, sixes: 0, sr: '0.0', how: 'b X' })));
check('wicket pop-up: old events without figures still render', ev({ name: 'A', dismissalType: 'BOWLED' }).includes('Bowled') && !ev({ name: 'A', dismissalType: 'BOWLED' }).includes('ov__eventStat'));
check('wicket pop-up: labels translate, names and numbers do not', ev({ name: 'Vijay', runs: 62, balls: 43, fours: 5, sixes: 2, sr: '144.2', how: 'b Arun', fow: '145-4' }, 'hi').includes('आउट') && ev({ name: 'Vijay', runs: 62, balls: 43, fours: 5, sixes: 2, sr: '144.2', how: 'b Arun' }, 'hi').includes('Vijay'));
const bo = [{ id: 10, name: 'Arun' }];
const id = (k) => k;
check('how out: caught', dismissalText({ isOut: true, dismissalType: 'CAUGHT', fielderName: 'Suresh', bowlerId: 10 }, bo, id) === 'c Suresh b Arun');
check('how out: bowled / lbw / stumped / run out', dismissalText({ isOut: true, dismissalType: 'BOWLED', bowlerId: 10 }, bo, id) === 'b Arun' && dismissalText({ isOut: true, dismissalType: 'LBW', bowlerId: 10 }, bo, id) === 'lbw b Arun' && dismissalText({ isOut: true, dismissalType: 'STUMPED', fielderName: 'Keeper', bowlerId: 10 }, bo, id) === 'st Keeper b Arun' && dismissalText({ isOut: true, dismissalType: 'RUN_OUT', fielderName: 'Raja' }, bo, id) === 'run out (Raja)');

// ── Live moments: new batter, bowler milestones, hat-trick, partnership, free hit, final over ──
const { detectExtraEvents, snapshotOf } = await server.ssrLoadModule('/src/eventDetect.js');
const mk = (patch = {}, innPatch = {}) => ({
  ...baseMatch, totalOvers: 20, ...patch,
  innings1: { ...baseMatch.innings1, runs: 60, wickets: 1, overs: 8, balls: 0, strikerId: 0, nonStrikerId: 1, currentBowlerId: 10,
    bowlerStats: { p10: { overs: 2, balls: 0, maidens: 0, runs: 12, wickets: 1 } }, ballHistory: [{ result: '1', over: 7, ball: 5, bowlerId: 10 }], ...innPatch },
});
const types = (prev, now) => detectExtraEvents(snapshotOf(prev), now).events.map((e) => e.type);
check('moments: nothing on the very first look', detectExtraEvents(null, mk()).events.length === 0);
check('moments: nothing when nothing changed', types(mk(), mk()).length === 0);
// New batter
const afterWicket = mk({}, { strikerId: 2, wickets: 2 });
check('moments: new batter walks in after a wicket', types(mk(), afterWicket).includes('NEW_BATTER'));
check('moments: new batter payload has the name and score', detectExtraEvents(snapshotOf(mk()), afterWicket).events.find((e) => e.type === 'NEW_BATTER').payload.name === 'Vijay');
check('moments: strike rotation is NOT a new batter', !types(mk(), mk({}, { strikerId: 1, nonStrikerId: 0 })).includes('NEW_BATTER'));
check('moments: opening batters are NOT announced as new', types(mk({}, { strikerId: -1, nonStrikerId: -1 }), mk()).length === 0);
check('moments: innings change announces nothing', types(mk(), { ...mk(), currentInnings: 2, innings2: mk().innings1 }).length === 0);
// Bowler milestones
const bw = (w, extra = {}) => mk({}, { wickets: 1 + w, bowlerStats: { p10: { overs: 3, balls: 2, maidens: 0, runs: 24, wickets: w } }, ...extra });
check('moments: bowler 3rd wicket', detectExtraEvents(snapshotOf(bw(2)), bw(3)).events.some((e) => e.type === 'BOWLER_MILESTONE' && e.payload.wickets === 3 && e.payload.name === 'Arun' && e.payload.figures === '3-24 (3.2)'));
check('moments: bowler 5th wicket', detectExtraEvents(snapshotOf(bw(4)), bw(5)).events.some((e) => e.type === 'BOWLER_MILESTONE' && e.payload.wickets === 5));
check('moments: bowler 2nd wicket is not a milestone', !types(bw(1), bw(2)).includes('BOWLER_MILESTONE'));
check('moments: no repeat once already past 3', !types(bw(3), bw(3, { runs: 61 })).includes('BOWLER_MILESTONE'));
// Hat-trick
const wkB = (id, over, ball) => ({ result: 'W', over, ball, bowlerId: id, batsmanId: 0 });
const hat = mk({}, { wickets: 4, ballHistory: [wkB(10, 8, 0), wkB(10, 8, 1), wkB(10, 8, 2)] });
check('moments: hat-trick by one bowler', detectExtraEvents(snapshotOf(mk({}, { wickets: 3, ballHistory: [wkB(10, 8, 0), wkB(10, 8, 1)] })), hat).events.some((e) => e.type === 'HAT_TRICK' && e.payload.name === 'Arun'));
const notHat = mk({}, { wickets: 4, ballHistory: [wkB(10, 8, 0), { result: '1', over: 8, ball: 1, bowlerId: 10 }, wkB(10, 8, 2)] });
check('moments: wickets with a run between are NOT a hat-trick', !types(mk({}, { wickets: 3 }), notHat).includes('HAT_TRICK'));
const diff = mk({}, { wickets: 4, ballHistory: [wkB(10, 8, 0), wkB(11, 8, 1), wkB(10, 8, 2)] });
check('moments: three wickets by different bowlers are NOT a hat-trick', !types(mk({}, { wickets: 3 }), diff).includes('HAT_TRICK'));
// Partnership
const pb = (runs) => mk({}, { ballHistory: [{ result: 'W', over: 1, ball: 0, bowlerId: 10, batsmanId: 5 }, ...Array(Math.ceil(runs / 4)).fill({ result: '4', over: 2, ball: 0, bowlerId: 10 })] });
check('moments: partnership passes 50', detectExtraEvents(snapshotOf(pb(48)), pb(52)).events.some((e) => e.type === 'PARTNERSHIP' && e.payload.runs === 52));
check('moments: partnership passes 100 (not just 50)', types(pb(96), pb(100)).includes('PARTNERSHIP'));
check('moments: no partnership event below 50 or inside the same band', !types(pb(20), pb(24)).includes('PARTNERSHIP') && !types(pb(52), pb(56)).includes('PARTNERSHIP'));
// Free hit and final over
check('moments: free hit starts', types(mk(), mk({}, { freeHit: true })).includes('FREE_HIT'));
check('moments: free hit is not repeated while it continues', !types(mk({}, { freeHit: true }), mk({}, { freeHit: true, runs: 61 })).includes('FREE_HIT'));
check('moments: final over starts at over 19 of 20', types(mk({}, { overs: 18, balls: 5 }), mk({}, { overs: 19, balls: 0 })).includes('FINAL_OVER'));
check('moments: final over only once', !types(mk({}, { overs: 19, balls: 0 }), mk({}, { overs: 19, balls: 3 })).includes('FINAL_OVER'));
const fin = { ...mk({}, { overs: 19, balls: 0, runs: 145 }), currentInnings: 2, innings2: { ...mk().innings1, runs: 120, wickets: 4, overs: 19, balls: 0 } };
const finPrev = { ...fin, innings2: { ...fin.innings2, overs: 18, balls: 5 } };
const fe = detectExtraEvents(snapshotOf(finPrev), fin).events.find((e) => e.type === 'FINAL_OVER');
check('moments: final over in a chase says what is needed (need 26, 6 balls)', fe && fe.payload.need === 26 && fe.payload.balls === 6);
check('moments: no final-over tag in a 1-over match', !types(mk({ totalOvers: 1 }, { overs: 0 }), mk({ totalOvers: 1 }, { overs: 0, balls: 3 })).includes('FINAL_OVER'));
// Pop-up rendering
const evR = (type, payload, lang = 'en') => renderToStaticMarkup(React.createElement(EventGraphic, { event: { type, key: 'k', payload }, t: makeT(lang) }));
check('pop-up: new batter', evR('NEW_BATTER', { name: 'Vijay', score: '60-2' }).includes('NEW BATTER') && evR('NEW_BATTER', { name: 'Vijay', score: '60-2' }).includes('Vijay'));
check('pop-up: bowler 3 wickets and 5-wicket haul', evR('BOWLER_MILESTONE', { name: 'Arun', wickets: 3, figures: '3-24 (3.2)' }).includes('3 WICKETS') && evR('BOWLER_MILESTONE', { name: 'Arun', wickets: 5, figures: '5-20 (4.0)' }).includes('FIVE-WICKET HAUL'));
check('pop-up: hat-trick, partnership, free hit, final over', evR('HAT_TRICK', { name: 'Arun' }).includes('HAT-TRICK') && evR('PARTNERSHIP', { runs: 50, balls: 30, names: 'A & B' }).includes('50 · Partnership') && evR('FREE_HIT', {}).includes('FREE HIT') && evR('FINAL_OVER', { need: 26, balls: 6 }).includes('NEED 26'));
check('pop-up: translated in all languages', LANGUAGES.every((l) => l.id === 'en' || (evR('HAT_TRICK', { name: 'X' }, l.id) !== evR('HAT_TRICK', { name: 'X' }, 'en') && evR('FREE_HIT', {}, l.id) !== evR('FREE_HIT', {}, 'en'))));

console.log();
console.log(failures === 0 ? 'ALL RENDER TESTS PASSED' : failures + ' RENDER TEST(S) FAILED');
await server.close();
process.exit(failures === 0 ? 0 : 1);
