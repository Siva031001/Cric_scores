import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Share, ActivityIndicator, Alert } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { subscribeToMatch, generateMatchSummary } from '../../utils/firebase';
import { buildHighlights, topMoments, highlightsToText, Highlight } from '../../utils/highlights';

// Read-only: shows the key moments of a match and lets you share them.
// Never writes to the match, so it cannot affect scoring.
export default function MatchHighlightsScreen({ navigation, route }: any) {
  const { matchId } = route.params ?? {};
  const [match, setMatch] = useState<any>(null);
  const [topOnly, setTopOnly] = useState(true);
  const [story, setStory] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);

  useEffect(() => (matchId ? subscribeToMatch(matchId, setMatch) : undefined), [matchId]);

  const all = useMemo(() => buildHighlights(match), [match]);
  const shown: Highlight[] = topOnly ? topMoments(all, 8) : all;

  const share = () => Share.share({ message: highlightsToText(match, shown) + (story ? `\n\n${story}` : '') }).catch(() => {});

  const writeStory = async () => {
    setWriting(true);
    try {
      const text = await generateMatchSummary(matchId, match);
      if (text) setStory(text); else Alert.alert('Could not write the story', 'The AI summary is not available right now. The highlights list still works.');
    } finally { setWriting(false); }
  };

  const icon = (k: string) => (k === 'SIX' ? '6️⃣' : k === 'FOUR' ? '4️⃣' : k === 'WICKET' ? '❌' : k === 'RESULT' ? '🏆' : '⭐');

  return (
    <View style={s.container}>
      <Header title="Match Highlights" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content}>
        {!match ? <ActivityIndicator color={COLORS.primary} /> : (
          <>
            <Text style={s.title}>{match.team1} vs {match.team2}</Text>
            <View style={s.row}>
              <TouchableOpacity style={[s.chip, topOnly && s.chipOn]} onPress={() => setTopOnly(true)}><Text style={[s.chipTxt, topOnly && s.chipTxtOn]}>Top moments</Text></TouchableOpacity>
              <TouchableOpacity style={[s.chip, !topOnly && s.chipOn]} onPress={() => setTopOnly(false)}><Text style={[s.chipTxt, !topOnly && s.chipTxtOn]}>Everything ({all.length})</Text></TouchableOpacity>
            </View>
            {shown.length === 0 ? <Text style={s.note}>No highlights yet. They appear as boundaries, wickets and milestones happen.</Text> : shown.map((h, i) => (
              <View key={i} style={s.item}>
                <Text style={s.icon}>{icon(h.kind)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.text}>{h.text}</Text>
                  <Text style={s.note}>{h.innings ? `${h.innings === 1 ? '1st' : '2nd'} innings` : 'Result'}{h.over ? ` · over ${h.over}` : ''}{h.score ? ` · ${h.score}` : ''}</Text>
                </View>
              </View>
            ))}
            {story ? <View style={s.story}><Text style={s.text}>{story}</Text></View> : null}
            <TouchableOpacity style={[s.btn, writing && { opacity: 0.6 }]} disabled={writing} onPress={writeStory}>
              {writing ? <ActivityIndicator /> : <Text style={s.btnTxt}>Write a short story with AI</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={[s.btn, s.btnPrimary]} onPress={share} disabled={shown.length === 0}>
              <Text style={[s.btnTxt, { color: COLORS.onPrimary }]}>Share highlights</Text>
            </TouchableOpacity>
            <Text style={s.note}>Highlights are found automatically from the ball-by-ball record. This screen only reads the match.</Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingBottom: 60, gap: SPACING.sm },
  title: { ...TYPE.h2, color: COLORS.text },
  row: { flexDirection: 'row', gap: SPACING.sm },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: RADIUS.round, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border },
  chipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipTxt: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  chipTxtOn: { color: COLORS.onPrimary, fontWeight: '700' },
  item: { flexDirection: 'row', gap: SPACING.md, alignItems: 'center', backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.borderSoft },
  icon: { fontSize: 22 },
  text: { ...TYPE.body, color: COLORS.text, fontSize: 14 },
  note: { ...TYPE.body, fontSize: 12, color: COLORS.textSecondary },
  story: { backgroundColor: COLORS.card2, borderRadius: RADIUS.md, padding: SPACING.md, borderLeftWidth: 3, borderLeftColor: COLORS.primary },
  btn: { paddingVertical: 13, borderRadius: RADIUS.md, alignItems: 'center', backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border, marginTop: SPACING.sm },
  btnPrimary: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  btnTxt: { ...TYPE.button, fontSize: 14, color: COLORS.text },
});
