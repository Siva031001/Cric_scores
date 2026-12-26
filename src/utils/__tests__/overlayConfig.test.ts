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

describe('multiple logos (up to 5 each)', () => {
  const { logoList, putLogo, removeLogoAt, withLogos, MAX_LOGOS, DEFAULT_OVERLAY_CONFIG: base } = require('../overlayConfig');
  it('reads an older single logo as the first entry, so existing uploads are kept', () => {
    expect(logoList(undefined, 'https://x/a.png')).toEqual(['https://x/a.png']);
    expect(logoList([], '')).toEqual([]);
  });
  it('prefers the new list, drops blanks and repeats, and stops at 5', () => {
    expect(logoList(['a', '', 'a', 'b'], 'old')).toEqual(['a', 'b']);
    expect(logoList(['1', '2', '3', '4', '5', '6', '7'])).toHaveLength(MAX_LOGOS);
  });
  it('adds, replaces and removes one logo at a time', () => {
    expect(putLogo(['a'], 'b')).toEqual(['a', 'b']);
    expect(putLogo(['a', 'b'], 'c', 0)).toEqual(['c', 'b']);
    expect(putLogo(['1', '2', '3', '4', '5'], '6')).toEqual(['1', '2', '3', '4', '5']);
    expect(removeLogoAt(['a', 'b', 'c'], 1)).toEqual(['a', 'c']);
  });
  it('keeps the older single field equal to the first logo', () => {
    const t = withLogos(base, 'tournament', ['u1', 'u2']);
    expect(t.brand.tournamentLogos).toEqual(['u1', 'u2']);
    expect(t.brand.tournamentLogo).toBe('u1');
    const e = withLogos(t, 'tournament', []);
    expect(e.brand.tournamentLogo).toBe('');
    const sp = withLogos(base, 'sponsor', ['s1']);
    expect(sp.sponsor.logo).toBe('s1');
    expect(sp.brand).toEqual(base.brand);
  });
});
