// Overlay look-and-feel settings. The SAME shape is saved by the app in
// overlays/{token}/config and read here, so a template / colour / language
// change on the phone updates a running stream without a new link.
// None of this touches match data — it only decides how it is drawn.

import { BAR_STYLES } from './variants';

export const TEMPLATES = [
  { id: 'classic', name: 'Classic', kind: 'detailed', desc: 'Score box with batters, bowler, partnership and wickets' },
  { id: 'bar', name: 'Bar', kind: 'compact', desc: 'One slim bar across the screen' },
  { id: 'broadcast', name: 'Broadcast', kind: 'detailed', desc: 'TV-style lower third with this-over balls' },
  { id: 'minimal', name: 'Minimal', kind: 'compact', desc: 'Small score pill in the corner' },
  { id: 'sidebar', name: 'Sidebar', kind: 'detailed', desc: 'Tall panel on the left with full match info' },
  // 19 single-bar designs (see variants.js)
  ...BAR_STYLES.map((b) => ({ id: b.id, name: b.name, kind: 'bar', desc: 'Single wide bar' })),
];

export const FONTS = {
  sans: '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  condensed: '"Roboto Condensed", "Arial Narrow", "Helvetica Neue Condensed", sans-serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
};

export const DEFAULT_CONFIG = {
  template: 'classic',
  themeId: 'classic',
  colors: null, // optional { primary, secondary, text, accent } overriding the theme
  font: 'sans',
  scale: 1, // 0.7 - 3 (Normal = 1)
  position: 'bottom', // 'bottom' | 'top' (bar, broadcast, minimal)
  show: { batsmen: true, bowler: true, partnership: true, fow: true, recent: true, logo: true, sponsor: true, tournament: true },
  brand: { tournamentName: '', tournamentLogo: '', tournamentLogos: [] },
  sponsor: { text: '', logo: '', logos: [] },
  lang: 'en',
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Fills in anything missing so an old / partial saved config never breaks drawing. */
export const mergeConfig = (saved) => {
  const out = { ...DEFAULT_CONFIG, show: { ...DEFAULT_CONFIG.show }, brand: { ...DEFAULT_CONFIG.brand }, sponsor: { ...DEFAULT_CONFIG.sponsor } };
  if (!isObj(saved)) return out;
  for (const k of ['template', 'themeId', 'font', 'position', 'lang']) if (typeof saved[k] === 'string') out[k] = saved[k];
  if (!TEMPLATES.some((t) => t.id === out.template)) out.template = 'classic';
  if (!FONTS[out.font]) out.font = 'sans';
  if (typeof saved.scale === 'number' && saved.scale > 0) out.scale = Math.min(3, Math.max(0.7, saved.scale));
  if (isObj(saved.colors)) out.colors = saved.colors;
  if (isObj(saved.show)) for (const k of Object.keys(out.show)) if (typeof saved.show[k] === 'boolean') out.show[k] = saved.show[k];
  if (isObj(saved.brand)) out.brand = { ...out.brand, ...saved.brand };
  if (isObj(saved.sponsor)) out.sponsor = { ...out.sponsor, ...saved.sponsor };
  return out;
};

/** Only http(s) image links are drawn — never javascript: or data: from a config. */
export const safeImageUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : '');

/** Logos to draw: the new list if present, else the single older logo. Safe links only, at most 5, no repeats. */
export const logoList = (list, single) => {
  const src = Array.isArray(list) && list.length > 0 ? list : single ? [single] : [];
  return Array.from(new Set(src.map(safeImageUrl).filter(Boolean))).slice(0, 5);
};

export const hiddenList = (config) => Object.entries(config.show).filter(([, v]) => !v).map(([k]) => k);
