// The look of a stream overlay. This is the app-side copy of web/src/config.js —
// same field names — saved to overlays/{token}/config and read live by the
// overlay page. Only appearance lives here; match data is never copied or changed.

export type TemplateId = 'classic' | 'bar' | 'broadcast' | 'minimal' | 'sidebar';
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
  brand: { tournamentName: string; tournamentLogo: string };
  sponsor: { text: string; logo: string };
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
  brand: { tournamentName: '', tournamentLogo: '' },
  sponsor: { text: '', logo: '' },
  lang: 'en',
};

export const TEMPLATE_OPTIONS: Array<{ id: TemplateId; name: string; kind: 'compact' | 'detailed'; desc: string }> = [
  { id: 'classic', name: 'Classic', kind: 'detailed', desc: 'Score box with batters, bowler, partnership and wickets' },
  { id: 'bar', name: 'Bar', kind: 'compact', desc: 'One slim bar across the screen' },
  { id: 'broadcast', name: 'Broadcast', kind: 'detailed', desc: 'TV-style lower third with this-over balls' },
  { id: 'minimal', name: 'Minimal', kind: 'compact', desc: 'Small score pill in the corner' },
  { id: 'sidebar', name: 'Sidebar', kind: 'detailed', desc: 'Tall panel on the left with full match info' },
];

export const FONT_OPTIONS: Array<{ id: FontId; name: string }> = [
  { id: 'sans', name: 'Clean' }, { id: 'serif', name: 'Classic' }, { id: 'condensed', name: 'Narrow' }, { id: 'mono', name: 'Digital' },
];

export const SIZE_OPTIONS = [
  { label: 'Small', value: 0.85 }, { label: 'Normal', value: 1 }, { label: 'Large', value: 1.25 }, { label: 'Extra', value: 1.5 },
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
