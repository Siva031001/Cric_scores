// Draws EVERY ticker template and card with sample data into gallery.html, so
// the designs can be checked by eye without a live match or streaming program.
// Usage: npm run gallery   then open web/gallery.html in a browser.
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, writeFileSync } from 'node:fs';

const server = await createServer({ server: { middlewareMode: 'ssr', hmr: false }, appType: 'custom' });
const { default: Ticker } = await server.ssrLoadModule('/src/Ticker.jsx');
const { mergeConfig, TEMPLATES } = await server.ssrLoadModule('/src/config.js');

const logo = (bg, txt) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><circle cx="48" cy="48" r="46" fill="${bg}"/><text x="48" y="60" font-size="34" font-weight="700" text-anchor="middle" fill="#fff" font-family="Arial">${txt}</text></svg>`);

const players1 = [{ id: 0, name: 'Kavan S' }, { id: 1, name: 'Abhay O' }, { id: 2, name: 'Vishal N' }, { id: 3, name: 'Harshal' }];
const players2 = [{ id: 10, name: 'Prashant' }, { id: 11, name: 'Kashyap' }];
const hist = [
  { result: '1', over: 15, ball: 0 }, { result: '0', over: 15, ball: 1 }, { result: '4', over: 15, ball: 2 }, { result: 'WD', over: 15, ball: 2 },
  { result: '6', over: 15, ball: 3 }, { result: '1', over: 15, ball: 4 },
];
const inn = (runs, wk) => ({
  runs, wickets: wk, overs: 15, balls: 1, strikerId: 0, nonStrikerId: 1, currentBowlerId: 10, battingOrder: [0, 1, 2, 3],
  batsmanStats: { p0: { runs: 42, balls: 42, fours: 4, sixes: 1, isOut: false }, p1: { runs: 36, balls: 15, fours: 3, sixes: 2, isOut: false }, p2: { runs: 11, balls: 5, isOut: true, dismissalType: 'BOWLED', bowlerId: 10 } },
  bowlerStats: { p10: { overs: 3, balls: 0, maidens: 0, runs: 15, wickets: 1 }, p11: { overs: 2, balls: 1, maidens: 0, runs: 19, wickets: 0 } },
  extras: { wides: 3, noBalls: 1, byes: 0, legByes: 2, penalty: 0 }, ballHistory: hist,
});
const base = {
  team1: 'Ahmedabad Titans', team2: 'Surat Valley CC', team1Logo: logo('#1d4ed8', 'AT'), team2Logo: logo('#b91c1c', 'SV'),
  totalOvers: 20, currentInnings: 1, status: 'live', tossWinner: 'Ahmedabad Titans', tossChoice: 'bat',
  team1Players: players1, team2Players: players2, innings1: inn(78, 0), innings2: null, tournamentId: null,
};
const chase = { ...base, currentInnings: 2, tossChoice: 'field', innings1: inn(150, 6), innings2: { ...inn(78, 2), strikerId: 10, nonStrikerId: 11, currentBowlerId: 0 } };
const chasePlayers = { ...chase, team2Players: [{ id: 10, name: 'Prashant' }, { id: 11, name: 'Kashyap' }], team1Players: players1 };

const css = ['src/Overlay.css', 'src/templates/templates.css', 'src/templates/scorebug.css'].map((f) => readFileSync(f, 'utf8')).join('\n');
const render = (match, cfg, view = 'ticker') => renderToStaticMarkup(React.createElement(Ticker, { match, config: mergeConfig(cfg), tournamentName: 'Premier Cup', connectionLost: false, view }));
const frame = (inner, bg) => `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:1920px;height:1080px;overflow:hidden;background:${bg}}
.ov,.tp,.cd,.sb{animation:none!important}${css}</style></head><body>${inner}</body></html>`;
const BGS = ['linear-gradient(135deg,#2d6a4f,#74c69d 45%,#1b4332)', 'linear-gradient(135deg,#335,#668 50%,#223)'];
let n = 0;
const card = (title, html) => `<div class="c"><div class="t">${title}</div><div class="w"><iframe sandbox="" srcdoc="${frame(html, BGS[n++ % 2]).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" width="1920" height="1080"></iframe></div></div>`;

const sections = [];
sections.push('<h2>Layouts (first innings, then a chase)</h2>');
for (const t of TEMPLATES.filter((x) => x.kind !== 'bar')) {
  sections.push(card(`${t.name} - batting first`, render(base, { template: t.id })), card(`${t.name} - chasing`, render(chasePlayers, { template: t.id })));
}
sections.push('<h2>19 bar designs (batting first; chase is on the next card)</h2>');
for (const t of TEMPLATES.filter((x) => x.kind === 'bar')) {
  sections.push(card(`${t.name} - batting first`, render(base, { template: t.id })), card(`${t.name} - chasing`, render(chasePlayers, { template: t.id })));
}
sections.push('<h2>Size steps (Classic and Amber Wave): Small, Normal, Large, Extra, Huge, Giant</h2>');
for (const [label, sc] of [['Small 0.85', 0.85], ['Normal 1', 1], ['Large 1.25', 1.25], ['Extra 1.5', 1.5], ['Huge 1.8', 1.8], ['Giant 2.1', 2.1]]) {
  sections.push(card(`Classic - ${label}`, render(base, { template: 'classic', scale: sc })), card(`Amber Wave - ${label}`, render(base, { template: 'amber-wave', scale: sc })));
}
sections.push('<h2>Full cards</h2>');
const done = { ...chase, status: 'completed', winner: 'Ahmedabad Titans', result: { text: 'Ahmedabad Titans won by 12 runs' }, manOfMatch: { name: 'Abhay O' } };
sections.push(card('Batsman scorecard', render(base, { template: 'classic' }, 'batting')), card('Bowler scorecard', render(base, { template: 'classic' }, 'bowling')), card('Match summary', render(done, { template: 'classic' }, 'summary')));

writeFileSync('gallery.html', `<!doctype html><html><head><meta charset="utf-8"><title>Ticker gallery</title><style>
body{font-family:system-ui;background:#111;color:#eee;margin:0;padding:20px} h1{margin:0 0 6px} h2{margin:28px 0 8px;border-bottom:1px solid #444;padding-bottom:4px}
.grid{display:flex;flex-wrap:wrap;gap:16px} .c{width:768px} .t{font-size:14px;margin-bottom:4px;color:#9cf}
.w{width:768px;height:432px;overflow:hidden;position:relative;border:1px solid #444} iframe{border:0;transform:scale(.4);transform-origin:0 0;position:absolute;left:0;top:0}
</style></head><body><h1>Ticker gallery</h1><p>Every template drawn on a 1920x1080 frame (shown at 40%). Sample data only.</p><div class="grid">${sections.join('\n').replace(/<h2>/g, '</div><h2>').replace(/<\/h2>/g, '</h2><div class="grid">')}</div></body></html>`);
console.log('wrote gallery.html', sections.length, 'items');
await server.close();
process.exit(0);
