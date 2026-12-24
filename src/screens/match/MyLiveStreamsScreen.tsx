import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { getMatchHistory, getOverlayForMatch } from '../../utils/firebase';
import { Bucket, bucketFor } from '../../utils/liveStreamBuckets';
import { COLORS, RADIUS, SPACING, TYPE, SHADOW } from '../../constants/theme';
import Header from '../../components/Header';
import Badge from '../../components/Badge';

export default function MyLiveStreamsScreen({ navigation }: any) {
  const [loading, setLoading] = useState(true);
  const [matches, setMatches] = useState<any[]>([]);
  const [tab, setTab] = useState<Bucket>('active');

  const [overlays, setOverlays] = useState<Record<string, any>>({});

  useEffect(() => {
    getMatchHistory()
      .then(async (d) => {
        const list = d ?? [];
        setMatches(list);
        // Overlay setup of the newest unfinished matches (decides "Draft").
        const open = list.filter((m: any) => m.status !== 'completed').slice(0, 25);
        const found: Record<string, any> = {};
        await Promise.all(open.map(async (m: any) => { try { const o = await getOverlayForMatch(m.id); if (o) found[m.id] = o; } catch { /* ignore */ } }));
        setOverlays(found);
      })
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, []);

  // Same match id and status the scoring engine uses — nothing is copied or duplicated.
  const buckets: Record<Bucket, any[]> = { active: [], scheduled: [], completed: [], draft: [] };
  matches.forEach((m) => { const b = bucketFor(m, overlays[m.id]); if (b) buckets[b].push(m); });

  const TABS: { key: Bucket; label: string }[] = [
    { key: 'active', label: 'Active' },
    { key: 'scheduled', label: 'Scheduled' },
    { key: 'completed', label: 'Completed' },
    { key: 'draft', label: 'Draft' },
  ];

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const list = buckets[tab];

  return (
    <View style={s.container}>
      <Header title="My Live Stream" onBack={() => navigation.goBack()} />
      <View style={s.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} style={[s.tab, tab === t.key && s.tabActive]} onPress={() => setTab(t.key)}>
            <Text style={[s.tabTxt, tab === t.key && s.tabTxtActive]}>{t.label} ({buckets[t.key].length})</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView style={s.scroll}>
        {list.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyTxt}>No {tab} streams</Text>
            <Text style={s.emptySub}>Matches you score will appear here.</Text>
          </View>
        ) : (
          list.map((m: any) => (
            <TouchableOpacity
              key={m.id}
              style={[s.card, tab === 'active' && s.cardLive]}
              activeOpacity={0.85}
              onPress={() => navigation.navigate(m.status === 'completed' ? 'Scorecard' : 'StreamingDashboard', { matchId: m.id })}
            >
              <View pointerEvents="none" style={s.cardEdge} />
              <View style={s.cardTop}>
                <Text style={s.cardTeams}>{m.team1} vs {m.team2}</Text>
                <Badge
                  label={tab === 'active' ? 'LIVE' : tab === 'scheduled' ? 'Scheduled' : tab === 'draft' ? 'Draft' : 'Done'}
                  tone={tab === 'active' ? 'live' : tab === 'completed' ? 'success' : 'info'}
                />
              </View>
              {m.venue ? <Text style={s.cardVenue}>{m.venue}</Text> : null}
              <Text style={s.cardMeta}>Match ID: {m.id}</Text>
            </TouchableOpacity>
          ))
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  // Segmented pill row instead of underlined tabs: four labels each carrying a
  // count need a container to read as one control.
  tabs: {
    flexDirection: 'row', gap: 6,
    marginHorizontal: SPACING.lg, marginTop: SPACING.sm,
    padding: 4, borderRadius: RADIUS.round,
    backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.borderSoft,
  },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: RADIUS.round },
  tabActive: { backgroundColor: COLORS.primary, ...SHADOW.glow(COLORS.primary) },
  // numSm, not label: the trailing "(3)" is a figure and should not jitter as
  // counts change width.
  tabTxt: { ...TYPE.numSm, color: COLORS.textSecondary },
  tabTxtActive: { color: COLORS.onPrimary },
  scroll: { flex: 1, padding: SPACING.lg },
  card: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: SPACING.md, marginBottom: SPACING.sm,
    borderWidth: 1, borderColor: COLORS.borderSoft,
    overflow: 'hidden',
    ...SHADOW.sm,
  },
  cardEdge: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: COLORS.edgeHighlight },
  // On-air stream gets a live-coloured left edge, matching the live card
  // treatment on the home screen. COLORS.live, never COLORS.error.
  cardLive: { borderLeftWidth: 3, borderLeftColor: COLORS.live, borderColor: COLORS.live + '44', ...SHADOW.md },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.xs },
  cardTeams: { ...TYPE.title, color: COLORS.text, flex: 1, marginRight: SPACING.sm },
  cardVenue: { ...TYPE.caption, color: COLORS.textSecondary, marginBottom: 3 },
  cardMeta: { ...TYPE.numSm, fontSize: 11, color: COLORS.textMuted },
  empty: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: SPACING.lg },
  emptyTxt: { ...TYPE.title, color: COLORS.text, marginBottom: SPACING.sm, textAlign: 'center' },
  emptySub: { ...TYPE.body, color: COLORS.textMuted, textAlign: 'center', lineHeight: 20, paddingHorizontal: SPACING.md },
});
