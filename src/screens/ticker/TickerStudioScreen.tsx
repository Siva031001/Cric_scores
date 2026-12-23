import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, Switch, Alert, Share, ActivityIndicator, Image } from 'react-native';
import { WebView } from 'react-native-webview';
import { launchImageLibrary } from 'react-native-image-picker';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { STREAM_THEMES } from '../../utils/streamThemes';
import {
  DEFAULT_OVERLAY_CONFIG, OverlayConfig, TEMPLATE_OPTIONS, BAR_STYLE_OPTIONS, FONT_OPTIONS, SIZE_OPTIONS, LANGUAGE_OPTIONS,
  SHOW_OPTIONS, BROADCAST_SOFTWARE, isHexColor, OVERLAY_PRESETS, applyPreset,
} from '../../utils/overlayConfig';
import {
  getMyHomepageMatches, getCurrentUser, subscribeToMatch, getOverlayForMatch, saveOverlayConfig, setOverlayActive,
  buildOverlayUrl, buildOverlayPreviewUrl, uploadLocalImageToStorage, OverlayRecord, OverlayView,
} from '../../utils/firebase';
import { createBroadcastLink } from '../../utils/broadcast';

// Live Score Broadcast. Everything here is FREE: all templates, designs, fonts, colours,
// customisation and the preview (which uses SAMPLE data). Only the production overlay link
// (and live data delivery) needs a paid plan, and the server checks that, not this screen.
export default function TickerStudioScreen({ navigation, route }: any) {
  const [matchId, setMatchId] = useState<string | null>(route?.params?.matchId ?? null);
  const [match, setMatch] = useState<any>(null);
  const [myMatches, setMyMatches] = useState<any[] | null>(null);
  const [config, setConfig] = useState<OverlayConfig>(DEFAULT_OVERLAY_CONFIG);
  const [record, setRecord] = useState<OverlayRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [openSw, setOpenSw] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [previewView, setPreviewView] = useState<OverlayView>('ticker');
  const [sampleKind, setSampleKind] = useState<'' | 'chase'>('');
  const [locked, setLocked] = useState(false);
  const uid = getCurrentUser()?.uid;

  // Step 1 — which match? (only matches this user scores)
  useEffect(() => {
    getMyHomepageMatches().then((all: any[]) => {
      const mine = (all ?? []).filter((m) => m.scorerId === uid && m.status !== 'completed');
      setMyMatches(mine);
    }).catch(() => setMyMatches([]));
  }, [uid]);

  useEffect(() => {
    setRecord(null); setLocked(false);
    if (!matchId) return;
    const unsub = subscribeToMatch(matchId, setMatch);
    getOverlayForMatch(matchId).then((rec) => {
      if (rec) { setRecord(rec); setConfig({ ...DEFAULT_OVERLAY_CONFIG, ...rec.config, show: { ...DEFAULT_OVERLAY_CONFIG.show, ...(rec.config?.show ?? {}) }, brand: { ...DEFAULT_OVERLAY_CONFIG.brand, ...(rec.config?.brand ?? {}) }, sponsor: { ...DEFAULT_OVERLAY_CONFIG.sponsor, ...(rec.config?.sponsor ?? {}) } }); }
    }).catch(() => {});
    return unsub;
  }, [matchId]);

  const isScorer = !!match && match.scorerId === uid;
  const update = (patch: Partial<OverlayConfig>) => { setConfig((c) => ({ ...c, ...patch })); setDirty(true); };
  const setColor = (k: 'primary' | 'secondary' | 'text' | 'accent', v: string) => update({ colors: { ...(config.colors ?? {}), [k]: v } });

  // Debounced so typing a colour doesn't reload the preview on every key.
  const previewConfig = useMemo(() => {
    const c: any = { ...config };
    if (c.colors) {
      const ok: any = {};
      (['primary', 'secondary', 'text', 'accent'] as const).forEach((k) => { if (c.colors[k] && isHexColor(c.colors[k])) ok[k] = c.colors[k].trim(); });
      c.colors = Object.keys(ok).length ? ok : null;
    }
    return c;
  }, [config]);
  useEffect(() => {
    const h = setTimeout(() => setPreviewUrl(buildOverlayPreviewUrl(previewConfig, previewView, sampleKind)), 450);
    return () => clearTimeout(h);
  }, [previewConfig, previewView, sampleKind]);

  const pickImage = (field: 'tournamentLogo' | 'sponsorLogo') => {
    launchImageLibrary({ mediaType: 'photo', quality: 0.8, maxWidth: 600, maxHeight: 600 }, async (res) => {
      const uri = res.assets?.[0]?.uri;
      if (!uri) return;
      setUploading(field);
      try {
        const url = await uploadLocalImageToStorage(uri, `overlay_assets/${uid}-${Date.now()}.jpg`);
        if (field === 'tournamentLogo') update({ brand: { ...config.brand, tournamentLogo: url } });
        else update({ sponsor: { ...config.sponsor, logo: url } });
      } catch (e: any) { Alert.alert('Upload failed', e?.message ?? 'Please try again.'); }
      finally { setUploading(null); }
    });
  };

  // Production link. The server decides: it must be YOUR match and you must hold a plan for it.
  const generate = async () => {
    if (!matchId || !isScorer) return;
    for (const k of ['primary', 'secondary', 'text', 'accent'] as const) {
      const v = config.colors?.[k];
      if (v && !isHexColor(v)) { Alert.alert('Colour needs fixing', `Use a colour like #1a6fa8 for "${k}", or clear the box.`); return; }
    }
    setSaving(true);
    try {
      let rec = record;
      if (!rec) {
        await createBroadcastLink(matchId);          // server checks plan + scorer, makes the link
        rec = await getOverlayForMatch(matchId);
        if (!rec) throw new Error('Could not make the link. Please try again.');
      }
      await saveOverlayConfig(rec.token, previewConfig);
      setRecord(rec); setDirty(false); setLocked(false);
      Alert.alert(record ? 'Saved' : 'Link ready', record ? 'Your stream updates by itself. The link is the same.' : 'Copy the link and add it to your streaming software.');
    } catch (e: any) {
      const msg = String(e?.message ?? '');
      if (/plan/i.test(msg)) setLocked(true); // the server said no plan covers this match
      else Alert.alert('Could not save', msg || 'Please try again.');
    } finally { setSaving(false); }
  };

  const url = record ? buildOverlayUrl(record.token) : '';
  const VIEWS: Array<{ id: OverlayView; label: string; hint: string }> = [
    { id: 'ticker', label: 'Score ticker', hint: 'Live score, batters, bowler. Keep it on all the time.' },
    { id: 'batting', label: 'Batsman scorecard', hint: 'Full batting card with how each batter got out. Show it between overs or at a break.' },
    { id: 'bowling', label: 'Bowler scorecard', hint: 'Full bowling figures (overs, maidens, runs, wickets, economy).' },
    { id: 'summary', label: 'Match summary', hint: 'Both scores, top performers, result and player of the match.' },
  ];

  const chip = (label: string, on: boolean, onPress: () => void, key?: string) => (
    <TouchableOpacity key={key ?? label} style={[s.chip, on && s.chipOn]} onPress={onPress}><Text style={[s.chipTxt, on && s.chipTxtOn]}>{label}</Text></TouchableOpacity>
  );

  return (
    <View style={s.container}>
      <Header title="Live Score Broadcast" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.lead}>{match ? `${match.team1} vs ${match.team2}` : 'Loading…'}</Text>

        {/* 4. Preview */}
        <Text style={s.h}>Preview</Text>
        <View style={s.previewBox}>
          <View style={s.checker} />
          {previewUrl ? (
            <WebView key={previewKey} source={{ uri: previewUrl }} style={s.web} backgroundColor="transparent" originWhitelist={['https://*']} javaScriptEnabled
              onError={() => {}} scrollEnabled={false} />
          ) : null}
        </View>
        <View style={s.wrapRow}>{VIEWS.map((v) => chip(v.label, previewView === v.id, () => setPreviewView(v.id), v.id))}</View>
        <View style={s.wrapRow}>{chip('First innings', sampleKind === '', () => setSampleKind(''))}{chip('Chase', sampleKind === 'chase', () => setSampleKind('chase'))}</View>
        <Text style={s.note}>FREE PREVIEW. This uses sample match data, so it is free and works before you buy a plan. Every template, design, font, colour and option here is included in every plan. It needs the overlay site to be online.</Text>
        <TouchableOpacity onPress={() => setPreviewKey((k) => k + 1)}><Text style={s.link}>Reload preview</Text></TouchableOpacity>

        <Text style={s.h}>Quick styles</Text>
        <Text style={s.note}>Tap one to set the template, colours and font in one go. You can still change anything below.</Text>
        <View style={s.wrapRow}>{OVERLAY_PRESETS.map((p) => chip(p.name, false, () => { setConfig((c) => applyPreset(c, p)); setDirty(true); }, p.id))}</View>

        {/* 2. Templates */}
        <Text style={s.h}>1. Template</Text>
        <Text style={s.note}>Changing template never changes the match.</Text>
        {TEMPLATE_OPTIONS.map((t) => (
          <TouchableOpacity key={t.id} style={[s.tplRow, config.template === t.id && s.tplOn]} onPress={() => update({ template: t.id })}>
            <View style={{ flex: 1 }}><Text style={s.tplName}>{t.name}</Text><Text style={s.note}>{t.desc}</Text></View>
            <Text style={s.kind}>{t.kind === 'compact' ? 'COMPACT' : 'DETAILED'}</Text>
          </TouchableOpacity>
        ))}

        <Text style={s.h}>Bar designs ({BAR_STYLE_OPTIONS.length})</Text>
        <Text style={s.note}>One wide bar with the score, batters, target, bowler and this-over balls. Each design has its own colours and shape. Set your own colours below to change them.</Text>
        <View style={s.wrapRow}>
          {BAR_STYLE_OPTIONS.map((b) => (
            <TouchableOpacity key={b.id} style={[s.barChip, config.template === b.id && s.barChipOn]} onPress={() => update({ template: b.id, colors: null })}>
              <View style={s.swatchRow}><View style={[s.swatchDot, { backgroundColor: b.swatch[0] }]} /><View style={[s.swatchDot, { backgroundColor: b.swatch[1] }]} /></View>
              <Text style={[s.chipTxt, config.template === b.id && s.chipTxtOn]}>{b.name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* 3. Customise */}
        <Text style={s.h}>2. Colours</Text>
        <View style={s.wrapRow}>
          {STREAM_THEMES.map((th) => chip(th.name, config.themeId === th.id && !config.colors, () => update({ themeId: th.id, colors: null }), th.id))}
        </View>
        <Text style={s.note}>Or set your own (like #1a6fa8):</Text>
        {(['primary', 'secondary', 'text', 'accent'] as const).map((k) => (
          <View key={k} style={s.colorRow}>
            <Text style={s.colorLbl}>{k === 'primary' ? 'Highlight' : k === 'secondary' ? 'Background' : k === 'text' ? 'Text' : 'Accent'}</Text>
            <TextInput style={[s.input, { flex: 1 }, !!config.colors?.[k] && !isHexColor(config.colors?.[k] as string) && { borderColor: COLORS.red }]}
              placeholder="#rrggbb" placeholderTextColor={COLORS.textMuted} autoCapitalize="none" autoCorrect={false}
              value={config.colors?.[k] ?? ''} onChangeText={(v) => setColor(k, v)} maxLength={7} />
            <View style={[s.swatch, { backgroundColor: config.colors?.[k] && isHexColor(config.colors[k] as string) ? (config.colors[k] as string) : 'transparent' }]} />
          </View>
        ))}

        <Text style={s.h}>3. Font and size</Text>
        <View style={s.wrapRow}>{FONT_OPTIONS.map((f) => chip(f.name, config.font === f.id, () => update({ font: f.id }), f.id))}</View>
        <View style={s.wrapRow}>{SIZE_OPTIONS.map((z) => chip(z.label, config.scale === z.value, () => update({ scale: z.value }), z.label))}</View>
        <View style={s.wrapRow}>{chip('Bottom of screen', config.position === 'bottom', () => update({ position: 'bottom' }))}{chip('Top of screen', config.position === 'top', () => update({ position: 'top' }))}</View>
        <Text style={s.note}>Bottom / top applies to Bar, Broadcast, Minimal and all bar designs. Size: pick Huge, Giant or Max for small screens or to fill more of the picture.</Text>

        <Text style={s.h}>4. What to show</Text>
        {SHOW_OPTIONS.map((o) => (
          <View key={o.key} style={s.switchRow}><Text style={s.colorLbl}>{o.label}</Text>
            <Switch value={config.show[o.key]} onValueChange={(v) => update({ show: { ...config.show, [o.key]: v } })} /></View>
        ))}

        <Text style={s.h}>5. Branding</Text>
        <TextInput style={s.input} placeholder="Tournament name (optional)" placeholderTextColor={COLORS.textMuted} value={config.brand.tournamentName} onChangeText={(v) => update({ brand: { ...config.brand, tournamentName: v } })} />
        <View style={s.logoRow}>
          {config.brand.tournamentLogo ? <Image source={{ uri: config.brand.tournamentLogo }} style={s.logo} resizeMode="contain" /> : null}
          <TouchableOpacity style={s.smallBtn} onPress={() => pickImage('tournamentLogo')}>{uploading === 'tournamentLogo' ? <ActivityIndicator /> : <Text style={s.smallBtnTxt}>{config.brand.tournamentLogo ? 'Change' : 'Add'} tournament logo</Text>}</TouchableOpacity>
          {config.brand.tournamentLogo ? <TouchableOpacity onPress={() => update({ brand: { ...config.brand, tournamentLogo: '' } })}><Text style={s.link}>Remove</Text></TouchableOpacity> : null}
        </View>
        <TextInput style={s.input} placeholder="Sponsor text (optional)" placeholderTextColor={COLORS.textMuted} value={config.sponsor.text} onChangeText={(v) => update({ sponsor: { ...config.sponsor, text: v } })} />
        <View style={s.logoRow}>
          {config.sponsor.logo ? <Image source={{ uri: config.sponsor.logo }} style={s.logo} resizeMode="contain" /> : null}
          <TouchableOpacity style={s.smallBtn} onPress={() => pickImage('sponsorLogo')}>{uploading === 'sponsorLogo' ? <ActivityIndicator /> : <Text style={s.smallBtnTxt}>{config.sponsor.logo ? 'Change' : 'Add'} sponsor logo</Text>}</TouchableOpacity>
          {config.sponsor.logo ? <TouchableOpacity onPress={() => update({ sponsor: { ...config.sponsor, logo: '' } })}><Text style={s.link}>Remove</Text></TouchableOpacity> : null}
        </View>
        <Text style={s.note}>Team logos come from the match. Sponsor shows in Classic and Sidebar.</Text>

        <Text style={s.h}>6. Language</Text>
        <View style={s.wrapRow}>{LANGUAGE_OPTIONS.map((l) => chip(l.name, config.lang === l.id, () => update({ lang: l.id }), l.id))}</View>
        <Text style={s.note}>Only labels change (like Target, Need, Wicket). Team and player names stay exactly as you typed them. The match data is not changed.</Text>

        {/* Production link: needs a match you score and a plan. Checked on the server. */}
        <Text style={s.h}>7. Production overlay link</Text>
        <Text style={s.note}>Choose the match you score. The link carries live data, so it needs a plan. You can try everything above for free.</Text>
        {myMatches === null ? <ActivityIndicator color={COLORS.primary} /> : myMatches.length === 0 ? (
          <Text style={s.note}>No live or upcoming matches that you score yet. Start a match first.</Text>
        ) : (
          <View style={s.wrapRow}>
            {myMatches.map((m) => chip(`${m.team1} vs ${m.team2}`, matchId === m.id, () => setMatchId(m.id), m.id))}
          </View>
        )}

        {matchId && !isScorer && match ? <Text style={[s.note, { color: COLORS.red }]}>Only the scorer of this match can make its link.</Text> : null}

        {matchId && isScorer ? (
          <>
            <TouchableOpacity style={[s.primary, saving && { opacity: 0.6 }]} disabled={saving} onPress={generate}>
              {saving ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.primaryTxt}>{record ? (dirty ? 'Save changes' : 'Saved') : 'Get production link'}</Text>}
            </TouchableOpacity>
            {!record && !locked ? (
              <View style={s.lockedBox}>
                <Text style={s.tplName}>Copy Overlay URL — locked</Text>
                <Text style={s.note}>The link and live data for your stream are unlocked after a plan is bought and verified.</Text>
              </View>
            ) : null}
            {locked ? (
              <View style={s.lockedBox}>
                <Text style={s.tplName}>A plan is needed for this match</Text>
                <Text style={s.note}>All graphics, fonts, styles and overlays are included in every plan.</Text>
                <TouchableOpacity style={s.primary} onPress={() => navigation.navigate('BroadcastPlans', { matchId })}>
                  <Text style={s.primaryTxt}>View Plans & Unlock</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        ) : null}
        {record ? (
          <View style={s.linkBox}>
            <Text style={[s.note, { color: COLORS.primary }]}>Access active for this match</Text>
            {VIEWS.map((v) => {
              const u = buildOverlayUrl(record.token, v.id);
              return (
                <View key={v.id} style={s.viewBlock}>
                  <Text style={s.tplName}>{v.label}</Text>
                  <Text style={s.note}>{v.hint}</Text>
                  <Text selectable style={s.url}>{u}</Text>
                  <TouchableOpacity style={s.smallBtn} onPress={() => Share.share({ message: u }).catch(() => {})}><Text style={s.smallBtnTxt}>Copy / Share this link</Text></TouchableOpacity>
                </View>
              );
            })}
            <View style={s.wrapRow}>
              <TouchableOpacity style={s.smallBtn} onPress={async () => { try { await setOverlayActive(record.token, !record.active); setRecord({ ...record, active: !record.active }); } catch (e: any) { Alert.alert('Error', e?.message); } }}>
                <Text style={s.smallBtnTxt}>{record.active ? 'Switch all overlays off' : 'Switch all overlays on'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.smallBtn} onPress={() => navigation.navigate('MyPurchases')}><Text style={s.smallBtnTxt}>My Purchases</Text></TouchableOpacity>
            </View>
            <Text style={s.note}>In OBS, add each link as its own Browser source (1920 x 1080). Use the eye icon in OBS to show or hide a card. Batsman and bowler cards follow the current innings. This link stays the same for the whole match, and your saved look changes appear on the stream by themselves. Treat the link like a password: anyone who has it can show your score while your plan is active.</Text>
          </View>
        ) : null}

        <Text style={s.h}>Add it to your streaming software</Text>
        {BROADCAST_SOFTWARE.map((sw) => (
          <View key={sw.name}>
            <TouchableOpacity style={s.swHead} onPress={() => setOpenSw(openSw === sw.name ? null : sw.name)}><Text style={s.tplName}>{sw.name}</Text><Text style={s.note}>{openSw === sw.name ? '−' : '+'}</Text></TouchableOpacity>
            {openSw === sw.name && sw.steps.map((st, i) => <Text key={i} style={s.step}>{i + 1}. {st}</Text>)}
          </View>
        ))}

        <TouchableOpacity style={[s.smallBtn, { alignSelf: 'flex-start', marginTop: SPACING.lg }]} onPress={() => navigation.navigate('MatchHighlights', { matchId })}>
          <Text style={s.smallBtnTxt}>View match highlights</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingBottom: 80, gap: SPACING.sm },
  lead: { ...TYPE.title, color: COLORS.text, marginBottom: SPACING.xs },
  h: { ...TYPE.h2, color: COLORS.text, marginTop: SPACING.lg },
  note: { ...TYPE.body, fontSize: 12, color: COLORS.textSecondary },
  link: { ...TYPE.body, fontSize: 13, fontWeight: '700', color: COLORS.blue },
  matchRow: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  matchTitle: { ...TYPE.title, color: COLORS.text },
  previewBox: { width: '100%', aspectRatio: 16 / 9, borderRadius: RADIUS.md, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#1f2937' },
  checker: { ...StyleSheet.absoluteFillObject, backgroundColor: '#374151', opacity: 0.6 },
  web: { flex: 1, backgroundColor: 'transparent' },
  tplRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  tplOn: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  tplName: { ...TYPE.title, fontSize: 15, color: COLORS.text },
  kind: { ...TYPE.label, fontSize: 9, color: COLORS.primary },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, alignItems: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: RADIUS.round, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border },
  chipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  barChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: RADIUS.round, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border },
  barChipOn: { borderColor: COLORS.primary, borderWidth: 2 },
  swatchRow: { flexDirection: 'row' },
  swatchDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,.4)', marginRight: -4 },
  chipTxt: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  chipTxtOn: { color: COLORS.onPrimary, fontWeight: '700' },
  colorRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  colorLbl: { ...TYPE.body, color: COLORS.text, width: 100 },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border },
  input: { backgroundColor: COLORS.card, color: COLORS.text, padding: 11, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, ...TYPE.body },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  logo: { width: 44, height: 44, borderRadius: 6, backgroundColor: '#000' },
  smallBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border },
  smallBtnTxt: { ...TYPE.body, fontSize: 13, fontWeight: '700', color: COLORS.text },
  primary: { backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: RADIUS.md, alignItems: 'center' },
  primaryTxt: { ...TYPE.button, fontSize: 15, color: COLORS.onPrimary },
  lockedBox: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border, borderStyle: 'dashed' },
  linkBox: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border },
  url: { ...TYPE.body, fontSize: 12, color: COLORS.primaryLight },
  viewBlock: { gap: 4, paddingBottom: SPACING.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  swHead: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  step: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary, paddingVertical: 3, paddingLeft: SPACING.sm },
});
