import { OVERLAY_PRESETS, TEMPLATE_OPTIONS, FONT_OPTIONS, DEFAULT_OVERLAY_CONFIG, applyPreset, isHexColor } from '../overlayConfig';
import { STREAM_THEMES } from '../streamThemes';

describe('overlay presets', () => {
  it('every preset points at a real template, theme and font, with valid colours', () => {
    for (const p of OVERLAY_PRESETS) {
      expect(TEMPLATE_OPTIONS.some((t) => t.id === p.template)).toBe(true);
      expect(STREAM_THEMES.some((t) => t.id === p.themeId)).toBe(true);
      expect(FONT_OPTIONS.some((f) => f.id === p.font)).toBe(true);
      Object.values(p.colors ?? {}).forEach((c) => expect(isHexColor(c as string)).toBe(true));
      expect(p.scale === undefined || (p.scale >= 0.7 && p.scale <= 1.6)).toBe(true);
    }
  });
  it('has unique ids and names', () => {
    expect(new Set(OVERLAY_PRESETS.map((p) => p.id)).size).toBe(OVERLAY_PRESETS.length);
    expect(new Set(OVERLAY_PRESETS.map((p) => p.name)).size).toBe(OVERLAY_PRESETS.length);
  });
  it('applying a preset keeps branding, sponsor, language and shown blocks', () => {
    const base = { ...DEFAULT_OVERLAY_CONFIG, lang: 'ta' as const, brand: { tournamentName: 'Cup', tournamentLogo: 'https://x/l.png' }, sponsor: { text: 'Acme', logo: '' }, show: { ...DEFAULT_OVERLAY_CONFIG.show, bowler: false } };
    const out = applyPreset(base, OVERLAY_PRESETS.find((p) => p.id === 'victory')!);
    expect(out.template).toBe('broadcast');
    expect(out.colors?.primary).toBe('#f97316');
    expect(out.lang).toBe('ta');
    expect(out.brand.tournamentName).toBe('Cup');
    expect(out.sponsor.text).toBe('Acme');
    expect(out.show.bowler).toBe(false);
  });
  it('a preset without custom colours clears earlier custom colours', () => {
    const base = { ...DEFAULT_OVERLAY_CONFIG, colors: { primary: '#123456' } };
    expect(applyPreset(base, OVERLAY_PRESETS[0]).colors).toBeNull();
  });
});
