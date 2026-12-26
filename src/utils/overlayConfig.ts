// The look of a stream overlay. This is the app-side copy of web/src/config.js —
// same field names — saved to overlays/{token}/config and read live by the
// overlay page. Only appearance lives here; match data is never copied or changed.

export type LayoutId = 'classic' | 'bar' | 'broadcast' | 'minimal' | 'sidebar';
export type BarStyleId = 'twin-banner' | 'amber-wave' | 'slim-white' | 'violet-pulse' | 'ember-strip' | 'indigo-pill' | 'spark-blue' | 'gold-rush' | 'edge-split' | 'pearl-blue' | 'crown-circle' | 'teal-line' | 'aqua-flow' | 'lime-glow' | 'steel-duo' | 'navy-slate' | 'dusk-gradient' | 'green-field' | 'frosted-glass';
export type TemplateId = LayoutId | BarStyleId;
export type FontId = 'sans' | 'serif' | 'condensed' | 'mono';
export type LangId = 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml';
export type ShowKey = 'batsmen' | 'bowler' | 'partnership' | 'fow' | 'recent' | 'logo' | 'sponsor' | 'tournament';

export interface OverlayConfig {
  template: TemplateId;
  themeId: string;
  colors: { primary?: string; secondary?: string; text?: string; accent?: string } | null;
  font: FontId;
  scale: number;
  position: 'bottom' | 'top';
  show: Record<ShowKey, boolean>;
  // tournamentLogo / logo are the older single-logo fields. They are still written (they hold the
  // first logo) so older overlay pages keep working. tournamentLogos / logos hold up to 5 each.
  brand: { tournamentName: string; tournamentLogo: string; tournamentLogos?: string[] };
  sponsor: { text: string; logo: string; logos?: string[] };
  lang: LangId;
}

export const DEFAULT_OVERLAY_CONFIG: OverlayConfig = {
  template: 'classic',
  themeId: 'classic',
  colors: null,
  font: 'sans',
  scale: 1,
  position: 'bottom',
  show: { batsmen: true, bowler: true, partnership: true, fow: true, recent: true, logo: true, sponsor: true, tournament: true },
  brand: { tournamentName: '', tournamentLogo: '', tournamentLogos: [] },
  sponsor: { text: '', logo: '', logos: [] },
  lang: 'en',
};

export const MAX_LOGOS = 5;

/** The logos to draw: the new list if there is one, otherwise the single older logo. At most 5, no blanks, no repeats. */
export const logoList = (list: string[] | undefined, single?: string): string[] => {
  const src = Array.isArray(list) && list.length > 0 ? list : single ? [single] : [];
  return Array.from(new Set(src.filter((u) => typeof u === 'string' && u.trim() !== ''))).slice(0, MAX_LOGOS);
};

/** Adds a logo, or replaces the one at `index`. Returns the same list when it is already full. */
export const putLogo = (current: string[], url: string, index?: number): string[] => {
  if (typeof index === 'number' && index >= 0 && index < current.length) return current.map((u, i) => (i === index ? url : u));
  return current.length >= MAX_LOGOS ? current : [...current, url];
};

export const removeLogoAt = (current: string[], index: number): string[] => current.filter((_, i) => i !== index);

type LogoKind = 'tournament' | 'sponsor';

/** Saves a new list and keeps the older single field equal to the first logo. */
export const withLogos = (cfg: OverlayConfig, kind: LogoKind, list: string[]): OverlayConfig =>
  kind === 'tournament'
    ? { ...cfg, brand: { ...cfg.brand, tournamentLogos: list, tournamentLogo: list[0] ?? '' } }
    : { ...cfg, sponsor: { ...cfg.sponsor, logos: list, logo: list[0] ?? '' } };

export const TEMPLATE_OPTIONS: Array<{ id: TemplateId; name: string; kind: 'compact' | 'detailed'; desc: string }> = [
  { id: 'classic', name: 'Classic', kind: 'detailed', desc: 'Score box with batters, bowler, partnership and wickets' },
  { id: 'bar', name: 'Bar', kind: 'compact', desc: 'One slim bar across the screen' },
  { id: 'broadcast', name: 'Broadcast', kind: 'detailed', desc: 'TV-style lower third with this-over balls' },
  { id: 'minimal', name: 'Minimal', kind: 'compact', desc: 'Small score pill in the corner' },
  { id: 'sidebar', name: 'Sidebar', kind: 'detailed', desc: 'Tall panel on the left with full match info' },
];

// 19 single-bar designs (same information, different colours and shapes).
// Generated from web/src/variants.js — keep the two in step (a web test checks it).
export const BAR_STYLE_OPTIONS: Array<{ id: BarStyleId; name: string; swatch: [string, string] }> = [
  { id: 'twin-banner', name: 'Twin Banner', swatch: ['#2457b8', '#ffffff'] },
  { id: 'amber-wave', name: 'Amber Wave', swatch: ['#ff9f43', '#ffffff'] },
  { id: 'slim-white', name: 'Slim White', swatch: ['#f8f8f8', '#1fb6a6'] },
  { id: 'violet-pulse', name: 'Violet Pulse', swatch: ['#7b3fe4', '#94a3b8'] },
  { id: 'ember-strip', name: 'Ember Strip', swatch: ['#14141a', '#ffb347'] },
  { id: 'indigo-pill', name: 'Indigo Pill', swatch: ['#3b2fd1', '#ffffff'] },
  { id: 'spark-blue', name: 'Spark Blue', swatch: ['#f4f7fb', '#1d5fd1'] },
  { id: 'gold-rush', name: 'Gold Rush', swatch: ['#0c0c0c', '#ffcf4a'] },
  { id: 'edge-split', name: 'Edge Split', swatch: ['#ffffff', '#1e7bd7'] },
  { id: 'pearl-blue', name: 'Pearl Blue', swatch: ['#efeadf', '#4d86a8'] },
  { id: 'crown-circle', name: 'Crown Circle', swatch: ['#16254f', '#e8e1d3'] },
  { id: 'teal-line', name: 'Teal Line', swatch: ['#123c46', '#1a8a8a'] },
  { id: 'aqua-flow', name: 'Aqua Flow', swatch: ['#27d3e6', '#0b5d6b'] },
  { id: 'lime-glow', name: 'Lime Glow', swatch: ['#1d4d6b', '#ffffff'] },
  { id: 'steel-duo', name: 'Steel Duo', swatch: ['#f3f4f6', '#2f6fd4'] },
  { id: 'navy-slate', name: 'Navy Slate', swatch: ['#1f3a8a', '#0f1f55'] },
  { id: 'dusk-gradient', name: 'Dusk Gradient', swatch: ['#0a0a0a', '#f4d020'] },
  { id: 'green-field', name: 'Green Field', swatch: ['#0f6b3a', '#ffffff'] },
  { id: 'frosted-glass', name: 'Frosted Glass', swatch: ['#334155', '#94a3b8'] },
];

export const FONT_OPTIONS: Array<{ id: FontId; name: string }> = [
  { id: 'sans', name: 'Clean' }, { id: 'serif', name: 'Classic' }, { id: 'condensed', name: 'Narrow' }, { id: 'mono', name: 'Digital' },
];

export const SIZE_OPTIONS = [
  { label: 'Small', value: 0.85 }, { label: 'Normal', value: 1 }, { label: 'Large', value: 1.25 }, { label: 'Extra', value: 1.5 },
  { label: 'Huge', value: 1.8 }, { label: 'Giant', value: 2.1 }, { label: 'Max', value: 2.5 },
];

export const LANGUAGE_OPTIONS: Array<{ id: LangId; name: string }> = [
  { id: 'en', name: 'English' }, { id: 'hi', name: 'हिन्दी' }, { id: 'ta', name: 'தமிழ்' },
  { id: 'te', name: 'తెలుగు' }, { id: 'kn', name: 'ಕನ್ನಡ' }, { id: 'ml', name: 'മലയാളം' },
];

export const SHOW_OPTIONS: Array<{ key: ShowKey; label: string }> = [
  { key: 'batsmen', label: 'Batters' }, { key: 'bowler', label: 'Bowler' }, { key: 'recent', label: 'This-over balls' },
  { key: 'partnership', label: 'Partnership' }, { key: 'fow', label: 'Fall of wickets' }, { key: 'tournament', label: 'Tournament name' },
  { key: 'logo', label: 'Team logo' }, { key: 'sponsor', label: 'Sponsor' },
];

export const isHexColor = (v: string) => /^#[0-9a-f]{6}$/i.test(v.trim());

export const BROADCAST_SOFTWARE: Array<{ name: string; steps: string[] }> = [
  { name: 'OBS Studio', steps: ['Sources → + → Browser.', 'Paste the link in URL. Width 1920, Height 1080.', 'Leave "Custom CSS" as it is. Tick "Shutdown source when not visible" off.', 'The background is already see-through.'] },
  { name: 'vMix', steps: ['Add Input → Web Browser.', 'Paste the link. Set 1920 x 1080.', 'Put the input on an overlay channel (1–4) to show it over the video.'] },
  { name: 'PRISM Live Studio', steps: ['Add Source → Web.', 'Paste the link. Set the size to 1920 x 1080.', 'Place it over your camera source.'] },
  { name: 'Wirecast', steps: ['Add Shot → Web Display.', 'Paste the link. Turn on transparent background if asked.', 'Layer the shot on top of your camera shot.'] },
  { name: 'CameraFi', steps: ['Open Settings → Overlay / Web widget (the name differs by version).', 'Paste the link.', 'If your version has no web overlay, run OBS or PRISM on a PC and use CameraFi only for the camera.'] },
];

// One-tap looks. Each only fills in appearance fields (template, colours, font,
// size, position) — never match data — and can be tweaked afterwards.
export interface OverlayPreset {
  id: string;
  name: string;
  template: TemplateId;
  themeId: string;
  colors?: NonNullable<OverlayConfig['colors']>;
  font: FontId;
  scale?: number;
  position?: 'bottom' | 'top';
}

export const OVERLAY_PRESETS: OverlayPreset[] = [
  { id: 'fresh-field', name: 'Fresh Field', template: 'classic', themeId: 'modern', font: 'sans' },
  { id: 'crystal', name: 'Crystal Glass', template: 'broadcast', themeId: 'glass', font: 'sans' },
  { id: 'clean', name: 'Clean Minimal', template: 'minimal', themeId: 'minimal', font: 'sans' },
  { id: 'retro-neon', name: 'Retro Neon', template: 'bar', themeId: 'neon', font: 'mono' },
  { id: 'heritage', name: 'Heritage', template: 'sidebar', themeId: 'international', font: 'serif' },
  { id: 'victory', name: 'Victory Orange', template: 'broadcast', themeId: 'classic', font: 'condensed', colors: { primary: '#f97316', secondary: '#1f1300', text: '#ffffff', accent: '#fde047' } },
  { id: 'purple-night', name: 'Purple Night', template: 'classic', themeId: 'gradient', font: 'sans' },
  { id: 'blue-edge', name: 'Blue Edge', template: 'bar', themeId: 'classic', font: 'sans', position: 'top' },
  { id: 'ocean', name: 'Ocean Breeze', template: 'broadcast', themeId: 'classic', font: 'sans', colors: { primary: '#06b6d4', secondary: '#082f49', text: '#ffffff', accent: '#a5f3fc' } },
  { id: 'midnight-fire', name: 'Midnight Fire', template: 'sidebar', themeId: 'dark', font: 'condensed', colors: { primary: '#ef4444', secondary: '#0b0b0f', text: '#ffffff', accent: '#fb923c' } },
  { id: 'royal-gold', name: 'Royal Gold', template: 'classic', themeId: 'ipl', font: 'serif' },
  { id: 'bold-play', name: 'Bold Play', template: 'bar', themeId: 'dark', font: 'condensed', scale: 1.25 },
];

/** Applies a preset on top of the current settings; branding, sponsor, language and shown blocks are kept. */
export const applyPreset = (cfg: OverlayConfig, p: OverlayPreset): OverlayConfig => ({
  ...cfg,
  template: p.template,
  themeId: p.themeId,
  colors: p.colors ?? null,
  font: p.font,
  scale: p.scale ?? 1,
  position: p.position ?? 'bottom',
});
