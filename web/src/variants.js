// 19 single-bar "scorebug" designs. Every one shows the same information in
// the same order (logos, team codes, score plate, batters, target, bowler and
// this-over balls, plus a small row under the bar); only the colours and the
// SHAPE change. Names are our own. Colours here are the defaults — if the user
// sets their own colours in the app, those replace bg / plate / text / accent.
//
// shape: 'rect' straight bar | 'pill' fully rounded | 'slant' angled ends |
//        'circle' round score plate that overlaps the bar |
//        'split' small match title pill above the bar
// top:   true = a strip with the two team names above the bar
export const BAR_STYLES = [
  { id: 'twin-banner', name: 'Twin Banner', shape: 'circle', top: true, bg: 'linear-gradient(180deg,#2457b8,#173f86)', text: '#ffffff', plate: '#ffffff', plateText: '#10306b', accent: '#ffd23f', tag: '#0e2e6b', tagText: '#ffffff', subBg: '#ffffff', subText: '#10306b', radius: 6, border: '2px solid #f4c430' },
  { id: 'amber-wave', name: 'Amber Wave', shape: 'slant', bg: 'linear-gradient(90deg,#ff9f43,#ff7a1a)', text: '#3a1500', plate: '#ffffff', plateText: '#8a3a00', accent: '#7a1d00', tag: '#ffe0b8', tagText: '#7a2e00', subBg: 'rgba(255,255,255,.4)', subText: '#5a2000', radius: 8 },
  { id: 'slim-white', name: 'Slim White', shape: 'rect', bg: '#f8f8f8', text: '#1a1a1a', plate: '#1fb6a6', plateText: '#ffffff', accent: '#e11d48', tag: '#1fb6a6', tagText: '#ffffff', subBg: '#ececec', subText: '#333333', radius: 3 },
  { id: 'violet-pulse', name: 'Violet Pulse', shape: 'pill', bg: 'linear-gradient(90deg,#7b3fe4,#b35bd6 55%,#f08a7e)', text: '#ffffff', plate: 'rgba(20,0,40,.85)', plateText: '#ffffff', accent: '#ffd166', tag: 'rgba(0,0,0,.28)', tagText: '#ffffff', subBg: 'transparent', subText: '#ffffff', radius: 999 },
  { id: 'ember-strip', name: 'Ember Strip', shape: 'rect', bg: '#14141a', text: '#ffffff', plate: 'linear-gradient(90deg,#ffb347,#ff8a00)', plateText: '#1a0f00', accent: '#ff8a00', tag: '#ff8a00', tagText: '#1a0f00', subBg: '#ff8a00', subText: '#1a0f00', radius: 4 },
  { id: 'indigo-pill', name: 'Indigo Pill', shape: 'pill', bg: 'linear-gradient(90deg,#3b2fd1,#2ba7ff)', text: '#ffffff', plate: '#ffffff', plateText: '#2a2fb8', accent: '#00e0ff', tag: 'rgba(255,255,255,.22)', tagText: '#ffffff', subBg: 'transparent', subText: '#ffffff', radius: 999 },
  { id: 'spark-blue', name: 'Spark Blue', shape: 'rect', bg: '#f4f7fb', text: '#14213d', plate: '#1d5fd1', plateText: '#ffffff', accent: '#f59e0b', tag: '#1d5fd1', tagText: '#ffffff', subBg: '#1d5fd1', subText: '#ffffff', radius: 6 },
  { id: 'gold-rush', name: 'Gold Rush', shape: 'slant', bg: '#0c0c0c', text: '#ffffff', plate: 'linear-gradient(90deg,#ffcf4a,#b8860b)', plateText: '#111111', accent: '#ffcf4a', tag: '#1c1c1c', tagText: '#ffcf4a', subBg: 'linear-gradient(90deg,#b8860b,#ffcf4a)', subText: '#111111', radius: 6, border: '2px solid #d4a017' },
  { id: 'edge-split', name: 'Edge Split', shape: 'split', top: true, bg: '#ffffff', text: '#14213d', plate: 'linear-gradient(90deg,#1e7bd7,#c0278f)', plateText: '#ffffff', accent: '#c0278f', tag: '#1e7bd7', tagText: '#ffffff', subBg: '#f1f5f9', subText: '#475569', radius: 10 },
  { id: 'pearl-blue', name: 'Pearl Blue', shape: 'pill', bg: '#efeadf', text: '#1f2a37', plate: '#4d86a8', plateText: '#ffffff', accent: '#2b6cb0', tag: '#4d86a8', tagText: '#ffffff', subBg: 'rgba(0,0,0,.06)', subText: '#334155', radius: 999 },
  { id: 'crown-circle', name: 'Crown Circle', shape: 'circle', bg: '#16254f', text: '#ffffff', plate: '#e8e1d3', plateText: '#1c2b5a', accent: '#e0b84a', tag: '#8b1e2d', tagText: '#ffffff', subBg: '#0f1b3d', subText: '#dbe4ff', radius: 8, border: '3px solid #0f1b3d' },
  { id: 'teal-line', name: 'Teal Line', shape: 'rect', bg: '#123c46', text: '#ffffff', plate: '#1a8a8a', plateText: '#ffffff', accent: '#7ee0d6', tag: '#0b2a32', tagText: '#ffffff', subBg: '#0b2a32', subText: '#bfeee8', radius: 4 },
  { id: 'aqua-flow', name: 'Aqua Flow', shape: 'slant', bg: 'linear-gradient(90deg,#27d3e6,#a6f0f5)', text: '#06323a', plate: '#0b5d6b', plateText: '#ffffff', accent: '#0b5d6b', tag: '#0b5d6b', tagText: '#ffffff', subBg: 'rgba(255,255,255,.45)', subText: '#06323a', radius: 8 },
  { id: 'lime-glow', name: 'Lime Glow', shape: 'pill', bg: '#1d4d6b', text: '#ffffff', plate: '#ffffff', plateText: '#14344a', accent: '#d9f03a', tag: '#d9f03a', tagText: '#14344a', subBg: 'transparent', subText: '#ffffff', radius: 999, border: '3px solid #d9f03a' },
  { id: 'steel-duo', name: 'Steel Duo', shape: 'rect', bg: 'linear-gradient(#f3f4f6,#c7cbd1)', text: '#111827', plate: 'linear-gradient(#2f6fd4,#1a4ea6)', plateText: '#ffffff', accent: '#1a4ea6', tag: '#1a4ea6', tagText: '#ffffff', subBg: '#e5e7eb', subText: '#374151', radius: 4 },
  { id: 'navy-slate', name: 'Navy Slate', shape: 'rect', bg: 'linear-gradient(90deg,#1f3a8a,#2a4fb5)', text: '#ffffff', plate: '#0f1f55', plateText: '#ffffff', accent: '#93c5fd', tag: 'rgba(255,255,255,.16)', tagText: '#ffffff', subBg: 'transparent', subText: '#dbeafe', radius: 14 },
  { id: 'dusk-gradient', name: 'Dusk Gradient', shape: 'rect', bg: 'linear-gradient(90deg,#0a0a0a 0%,#0a0a0a 16%,#d8b41a 52%,#1346c4 88%)', text: '#ffffff', plate: '#f4d020', plateText: '#111111', accent: '#f4d020', tag: '#0a0a0a', tagText: '#ffffff', subBg: 'transparent', subText: '#ffffff', radius: 3 },
  { id: 'green-field', name: 'Green Field', shape: 'rect', bg: 'linear-gradient(90deg,#0f6b3a,#17a35a)', text: '#ffffff', plate: '#ffffff', plateText: '#0b4a28', accent: '#ffe14d', tag: '#0b4a28', tagText: '#ffffff', subBg: '#0b4a28', subText: '#d8f5e3', radius: 6 },
  { id: 'frosted-glass', name: 'Frosted Glass', shape: 'pill', bg: 'rgba(20,28,45,.58)', text: '#ffffff', plate: 'rgba(255,255,255,.22)', plateText: '#ffffff', accent: '#7dd3fc', tag: 'rgba(255,255,255,.18)', tagText: '#ffffff', subBg: 'transparent', subText: '#ffffff', radius: 999, border: '1px solid rgba(255,255,255,.35)', glass: true },
];

export const barStyleById = (id) => BAR_STYLES.find((s) => s.id === id) ?? null;
