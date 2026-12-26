import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, Switch, Alert, Share, ActivityIndicator, Image } from 'react-native';
import { WebView } from 'react-native-webview';
import { launchImageLibrary } from 'react-native-image-picker';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { STREAM_THEMES } from '../../utils/streamThemes';
import {
  DEFAULT_OVERLAY_CONFIG, OverlayConfig, TEMPLATE_OPTIONS, BAR_STYLE_OPTIONS, FONT_OPTIONS, SIZE_OPTIONS, LANGUAGE_OPTIONS,
  SHOW_OPTIONS, BROADCAST_SOFTWARE, isHexColor, OVERLAY_PRESETS, applyPreset,
  MAX_LOGOS, logoList, putLogo, removeLogoAt, withLogos,
} from '../../utils/overlayConfig';
import {
  getMyHomepageMatches, getCurrentUser, subscribeToMatch, getOverlayForMatch, saveOverlay, setOverlayActive,
  buildOverlayUrl, buildOverlayPreviewUrl, uploadLocalImageToStorage, OverlayRecord, OverlayView,
} from '../../utils/firebase';
import { checkAccess } from '../../utils/broadcast';
import PlanPurchase from '../../components/PlanPurchase';

const DEMO = '__demo__';

// Live Score Broadcast (also the free Graphics Preview when opened with previewOnly)
// Live Score Ticker Studio: pick a match -> pick a template -> customise ->
// preview -> generate ONE permanent link and paste it into OBS / vMix / etc.
// Only the match's scorer can open this (checked here and by database rules).
// The overlay is drawn for a 1920px-wide video frame. Without this the small
// preview box shows only a magnified corner of it.
const FIT_OVERLAY_CANVAS =
  "var m=document.querySelector('meta[name=viewport]');if(m)m.setAttribute('content','width=1920');true;";

export default function TickerStudioScreen({ navigation, route }: any) {
  // Preview = sample data, no real match, no production link. Free for everyone.
  const [matchId, setMatchId] = useState<string | null>(route?.params?.previewOnly ? DEMO : (route?.params?.matchId ?? null));
  const previewOnly = matchId === DEMO;
  const [access, setAccess] = useState<'checking' | 'yes' | 'no'>('checking');
  const [match, setMatch] = useState<any>(null);
  const [myMatches, setMyMatches] = useState<any[] | null>(null);
  const [config, setConfig] = useState<OverlayConfig>(DEFAULT_OVERLAY_CONFIG);
  const configRef = useRef(config); // latest settings, for upload callbacks that finish later
  configRef.current = config;
  const [record, setRecord] = useState<OverlayRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [openSw, setOpenSw] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [previewView, setPreviewView] = useState<OverlayView>('ticker');
  const uid = getCurrentUser()?.uid;

  // Step 1 — which match? (only matches this user scores)
  useEffect(() => {
    if (matchId) return;
    getMyHomepageMatches().then((all: any[]) => {
      const mine = (all ?? []).filter((m) => m.scorerId === uid && m.status !== 'completed');
      setMyMatches(mine);
    }).catch(() => setMyMatches([]));
  }, [matchId, uid]);

  // Does this user have a verified, unexpired plan for this match? (the backend decides)
  useEffect(() => {
    if (!matchId || previewOnly) return;
    setAccess('checking');
    checkAccess(matchId).then((ok) => setAccess(ok ? 'yes' : 'no'));
  }, [matchId, previewOnly]);

  useEffect(() => {
    if (!matchId || previewOnly) return;
    const unsub = subscribeToMatch(matchId, setMatch);
    getOverlayForMatch(matchId).then((rec) => {
      if (rec) { setRecord(rec); setConfig({ ...DEFAULT_OVERLAY_CONFIG, ...rec.config, show: { ...DEFAULT_OVERLAY_CONFIG.show, ...(rec.config?.show ?? {}) }, brand: { ...DEFAULT_OVERLAY_CONFIG.brand, ...(rec.config?.brand ?? {}) }, sponsor: { ...DEFAULT_OVERLAY_CONFIG.sponsor, ...(rec.config?.sponsor ?? {}) } }); }
    }).catch(() => {});
    return unsub;
  }, [matchId]);

  const isScorer = previewOnly || (!!match && match.scorerId === uid);
  const unlocked = !previewOnly && access === 'yes';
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
    if (!matchId) return;
    const h = setTimeout(() => setPreviewUrl(buildOverlayPreviewUrl(matchId, previewConfig, previewView)), 450);
    return () => clearTimeout(h);
  }, [matchId, previewConfig, previewView]);

  // Add a logo (index undefined) or replace the one at `index`. Up to 5 tournament and 5 sponsor logos.
  // Uploads are never deleted here, so earlier logos stay safe in storage.
  const pickImage = (kind: 'tournament' | 'sponsor', index?: number) => {
    const current = kind === 'tournament'
      ? logoList(config.brand.tournamentLogos, config.brand.tournamentLogo)
      : logoList(config.sponsor.logos, config.sponsor.logo);
    if (index === undefined && current.length >= MAX_LOGOS) { Alert.alert('Limit reached', `You can add up to ${MAX_LOGOS} logos. Remove one to add another.`); return; }
    launchImageLibrary({ mediaType: 'photo', quality: 0.8, maxWidth: 600, maxHeight: 600 }, async (res) => {
      const uri = res.assets?.[0]?.uri;
      if (!uri) return;
      const busy = `${kind}-${index ?? 'new'}`;
      setUploading(busy);
      try {
        const url = await uploadLocalImageToStorage(uri, `overlay_assets/${uid}-${Date.now()}.jpg`);
        update(withLogos(configRef.current, kind, putLogo(kind === 'tournament'
          ? logoList(configRef.current.brand.tournamentLogos, configRef.current.brand.tournamentLogo)
          : logoList(configRef.current.sponsor.logos, configRef.current.sponsor.logo), url, index)));
      } catch (e: any) { Alert.alert('Upload failed', e?.message ?? 'Please try again.'); }
      finally { setUploading(null); }
    });
  };

  const logoEditor = (kind: 'tournament' | 'sponsor') => {
    const list = kind === 'tournament'
      ? logoList(config.brand.tournamentLogos, config.brand.tournamentLogo)
      : logoList(config.sponsor.logos, config.sponsor.logo);
    const label = kind === 'tournament' ? 'tournament' : 'sponsor';
    return (
      <View style={{ gap: SPACING.sm }}>
        <Text style={s.note}>{list.length}/{MAX_LOGOS} {label} logos</Text>
        <View style={s.wrapRow}>
          {list.map((url, i) => (
            <View key={url + i} style={s.logoCell}>
              <Image source={{ uri: url }} style={s.logo} resizeMode="contain" />
              <View style={s.logoActions}>
                <TouchableOpacity disabled={!!uploading} onPress={() => pickImage(kind, i)}>
                  {uploading === `${kind}-${i}` ? <ActivityIndicator size="small" /> : <Text style={s.link}>Replace</Text>}
                </TouchableOpacity>
                <TouchableOpacity disabled={!!uploading} onPress={() => update(withLogos(configRef.current, kind, removeLogoAt(list, i)))}>
                  <Text style={[s.link, { color: COLORS.red }]}>Remove</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
        {list.length < MAX_LOGOS && (
          <TouchableOpacity style={s.smallBtn} disabled={!!uploading} onPress={() => pickImage(kind)}>
            {uploading === `${kind}-new` ? <ActivityIndicator /> : <Text style={s.smallBtnTxt}>Add {label} logo</Text>}
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const generate = async () => {
    if (!matchId || !isScorer || !unlocked) return;
    for (const k of ['primary', 'secondary', 'text', 'accent'] as const) {
      const v = config.colors?.[k];
      if (v && !isHexColor(v)) { Alert.alert('Colour needs fixing', `Use a colour like #1a6fa8 for "${k}", or clear the box.`); return; }
    }
    setSaving(true);
    try {
      const rec = await saveOverlay(matchId, previewConfig, record);
      setRecord(rec); setDirty(false);
      Alert.alert(record ? 'Saved' : 'Link ready', record ? 'Your stream updates by itself. The link is the same.' : 'Copy the link and add it to your streaming software.');
    } catch (e: any) { Alert.alert('Could not save', e?.message ?? 'Please try again.'); }
    finally { setSaving(false); }
  };

  const url = record ? buildOverlayUrl(record.token) : '';
  const VIEWS: Array<{ id: OverlayView; label: string; hint: string }> = [
    { id: 'ticker', label: 'Score ticker', hint: 'Live score, batters, bowler. Keep it on all the time.' },
    { id: 'batting', label: 'Batsman scorecard', hint: 'Full batting card with how each batter got out. Show it between overs or at a break.' },
    { id: 'bowling', label: 'Bowler scorecard', hint: 'Full bowling figures (overs, maidens, runs, wickets, economy).' },
    { id: 'summary', label: 'Match summary', hint: 'Both scores, top performers, result and player of the match.' },
  ];

  // ── Step 1 screen: choose a match ──
  if (!matchId) {
    return (
      <View style={s.container}>
        <Header title="Live Score Broadcast" onBack={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={s.content}>
          <TouchableOpacity style={s.previewCard} onPress={() => setMatchId(DEMO)}>
            <Text style={s.tplName}>Preview all graphics (free)</Text>
            <Text style={s.note}>Try every template, bar design, font and colour with sample match data. No payment needed.</Text>
          </TouchableOpacity>
          <Text style={s.lead}>Or choose a match you score</Text>
          <Text style={s.note}>You get a production link for each match you broadcast, once you have a plan.</Text>
          {myMatches === null ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 30 }} /> : myMatches.length === 0 ? (
            <Text style={s.note}>No live or upcoming matches that you score. Start a match first, then come back.</Text>
          ) : myMatches.map((m) => (
            <TouchableOpacity key={m.id} style={s.matchRow} onPress={() => setMatchId(m.id)}>
              <Text style={s.matchTitle}>{m.team1} vs {m.team2}</Text>
              <Text style={s.note}>{m.status === 'live' ? 'LIVE' : 'Upcoming'} · ID {m.id}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  }

  if (match && !isScorer) {
    return (
      <View style={s.container}>
        <Header title={previewOnly ? "Free Graphics Preview" : "Live Score Broadcast"} onBack={() => navigation.goBack()} />
        <View style={s.content}><Text style={s.note}>Only the scorer of this match can create or change its overlay link.</Text></View>
      </View>
    );
  }

  const chip = (label: string, on: boolean, onPress: () => void, key?: string) => (
    <TouchableOpacity key={key ?? label} style={[s.chip, on && s.chipOn]} onPress={onPress}><Text style={[s.chipTxt, on && s.chipTxtOn]}>{label}</Text></TouchableOpacity>
  );

  return (
    <View style={s.container}>
      <Header title={previewOnly ? "Free Graphics Preview" : "Live Score Broadcast"} onBack={() => (previewOnly && !route?.params?.previewOnly ? setMatchId(null) : navigation.goBack())} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.lead}>{previewOnly ? 'Sample match — try every graphic, font and colour for free.' : match ? `${match.team1} vs ${match.team2}` : 'Loading…'}</Text>

        {/* 4. Preview */}
        <Text style={s.h}>Preview</Text>
        <View style={s.previewBox}>
          <View style={s.checker} />
          {previewUrl ? (
            <WebView key={previewKey} source={{ uri: previewUrl }} style={s.web} backgroundColor="transparent" originWhitelist={['https://*']} javaScriptEnabled
              onError={() => {}} scrollEnabled={false} injectedJavaScript={FIT_OVERLAY_CANVAS} />
          ) : null}
        </View>
        <View style={s.wrapRow}>{VIEWS.map((v) => chip(v.label, previewView === v.id, () => setPreviewView(v.id), v.id))}</View>
        <Text style={s.note}>This is how it looks on top of your video. It shows once the match has its first two batters and a bowler. Needs the overlay site to be online.</Text>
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
        {logoEditor('tournament')}
        <TextInput style={s.input} placeholder="Sponsor text (optional)" placeholderTextColor={COLORS.textMuted} value={config.sponsor.text} onChangeText={(v) => update({ sponsor: { ...config.sponsor, text: v } })} />
        {logoEditor('sponsor')}
        <Text style={s.note}>Team logos come from the match. Sponsor shows in Classic and Sidebar.</Text>

        <Text style={s.h}>6. Language</Text>
        <View style={s.wrapRow}>{LANGUAGE_OPTIONS.map((l) => chip(l.name, config.lang === l.id, () => update({ lang: l.id }), l.id))}</View>
        <Text style={s.note}>Only labels change (like Target, Need, Wicket). Team and player names stay exactly as you typed them. The match data is not changed.</Text>

        {/* 5-6. Generate + use */}
        <Text style={s.h}>7. Your link</Text>
        {!unlocked ? (
          <View style={s.linkBox}>
            <Text style={s.tplName}>{access === 'checking' && !previewOnly ? 'Checking your plan…' : 'Unlock to get your overlay link'}</Text>
            <Text style={s.note}>Previewing is always free. A link for OBS, vMix and other software needs a broadcast plan.</Text>
            {(previewOnly || access === 'no') && (
              <PlanPurchase
                matchId={previewOnly ? null : matchId}
                onPaid={({ matchId: paidFor }) => {
                  // The backend has verified the payment. Leave the preview and open the real match.
                  if (previewOnly) { setAccess('checking'); setMatchId(paidFor); return; }
                  setAccess('checking');
                  checkAccess(matchId).then((ok) => setAccess(ok ? 'yes' : 'no'));
                }}
              />
            )}
          </View>
        ) : (
          <>
        <TouchableOpacity style={[s.primary, saving && { opacity: 0.6 }]} disabled={saving || !isScorer} onPress={generate}>
          {saving ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.primaryTxt}>{record ? (dirty ? 'Save changes' : 'Saved') : 'Generate link'}</Text>}
        </TouchableOpacity>
        {record ? (
          <View style={s.linkBox}>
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
            </View>
            <Text style={s.note}>In OBS, add each link as its own Browser source (1920 x 1080). Use the eye icon in OBS to show or hide a card when you want it on screen. Batsman and bowler cards follow the current innings.</Text>
            <Text style={s.note}>This link stays the same for the whole match. Saved changes appear on your stream by themselves — no refresh, no new link. The overlay only shows scores; it cannot change them. Anyone with the link can see it, so share it only with your streaming setup.</Text>
          </View>
        ) : null}

          </>
        )}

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
  previewCard: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.primary + '66', gap: 4 },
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
  logoCell: { alignItems: 'center', gap: 4, width: 74 },
  logoActions: { alignItems: 'center', gap: 2 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  logo: { width: 44, height: 44, borderRadius: 6, backgroundColor: '#000' },
  smallBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border },
  smallBtnTxt: { ...TYPE.body, fontSize: 13, fontWeight: '700', color: COLORS.text },
  primary: { backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: RADIUS.md, alignItems: 'center' },
  primaryTxt: { ...TYPE.button, fontSize: 15, color: COLORS.onPrimary },
  linkBox: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border },
  url: { ...TYPE.body, fontSize: 12, color: COLORS.primaryLight },
  viewBlock: { gap: 4, paddingBottom: SPACING.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  swHead: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  step: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary, paddingVertical: 3, paddingLeft: SPACING.sm },
});
