import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Image, Dimensions, Modal, Alert } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE, SHADOW } from '../constants/theme';
import { NewsPost, subscribeToNewsFeed, getServerNow, syncServerClock, getCurrentUser, subscribeToHidden, reportNewsPost, blockUser } from '../utils/firebase';
import { HiddenContent, REPORT_REASONS, withoutHidden } from '../utils/posterModeration';
import { isInWindow } from '../utils/newsWindow';

const CARD_WIDTH = Math.round(Dimensions.get('window').width * 0.8);
const CARD_HEIGHT = Math.round(CARD_WIDTH * 1.1);

// Home-screen News Feed. Posters are drawn with resizeMode "contain" inside a
// dark card, so a poster of ANY shape is shown whole — never stretched and
// never cropped. Tapping a poster opens it full screen. Adding and managing
// posters is done from Settings → News Feed Posters, not from the dashboard.
export default function NewsFeedCarousel() {
  const [posts, setPosts] = useState<NewsPost[]>([]);
  const [open, setOpen] = useState<NewsPost | null>(null);

  const [all, setAll] = useState<NewsPost[]>([]);
  const [tick, setTick] = useState(0);
  const [hidden, setHidden] = useState<HiddenContent>({});
  const [choosingReason, setChoosingReason] = useState(false);
  const me = getCurrentUser()?.uid;

  useEffect(() => subscribeToHidden(setHidden), []);

  useEffect(() => { syncServerClock(); return subscribeToNewsFeed(setAll); }, []);
  // Re-check the Start / End dates every minute so posters appear and
  // disappear without the user reopening the app.
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(id); }, []);
  useEffect(() => {
    const now = getServerNow();
    setPosts(withoutHidden(all, hidden).filter((p) => p.status === 'published' && isInWindow(p, now)));
  }, [all, tick, hidden]);

  const close = () => { setOpen(null); setChoosingReason(false); };

  const report = async (reason: string) => {
    const post = open;
    close();
    if (!post) return;
    try {
      await reportNewsPost(post.id, reason);
      Alert.alert('Reported', 'Thank you. You will not see this poster again, and an admin will review it.');
    } catch (e: any) {
      Alert.alert('Could not report', e?.message ?? 'Please try again.');
    }
  };

  const block = () => {
    const post = open;
    if (!post) return;
    Alert.alert('Block this user', 'You will not see any posters from this user. You can undo this in Settings > News Feed Posters.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => { close(); blockUser(post.createdBy).catch((e) => Alert.alert('Could not block', e?.message ?? 'Please try again.')); } },
    ]);
  };

  return (
    <View style={s.wrap}>
      <View style={s.headRow}>
        <Text style={s.title}>News Feed</Text>
      </View>

      {posts.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyTitle}>No news yet</Text>
          <Text style={s.emptySub}>Posters and announcements will appear here</Text>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.scroll} snapToInterval={CARD_WIDTH + SPACING.md} decelerationRate="fast">
          {posts.map((p) => (
            <TouchableOpacity key={p.id} style={s.card} activeOpacity={0.9} onPress={() => setOpen(p)}>
              <Image source={{ uri: p.imageUrl }} style={s.img} resizeMode="contain" />
              {p.caption ? <Text style={s.caption} numberOfLines={2}>{p.caption}</Text> : null}
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={close}>
        <TouchableOpacity style={s.viewer} activeOpacity={1} onPress={close}>
          {open ? <Image source={{ uri: open.imageUrl }} style={s.viewerImg} resizeMode="contain" /> : null}
          {open?.caption ? <Text style={s.viewerCaption}>{open.caption}</Text> : null}
          {open && open.createdBy !== me ? (
            <View style={s.modRow}>
              {choosingReason ? REPORT_REASONS.map(([key, label]) => (
                <TouchableOpacity key={key} style={s.modBtn} onPress={() => report(key)}><Text style={s.modTxt}>{label}</Text></TouchableOpacity>
              )) : (
                <>
                  <TouchableOpacity style={s.modBtn} onPress={() => setChoosingReason(true)}><Text style={s.modTxt}>Report</Text></TouchableOpacity>
                  <TouchableOpacity style={s.modBtn} onPress={block}><Text style={s.modTxt}>Block this user</Text></TouchableOpacity>
                </>
              )}
            </View>
          ) : null}
          <Text style={s.viewerHint}>Tap anywhere to close</Text>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  // Same side margin (SPACING.lg) as the search box and the sections below, so everything lines up.
  wrap: { marginTop: SPACING.sm, marginBottom: SPACING.lg },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: SPACING.lg, marginBottom: SPACING.md },
  title: { ...TYPE.h2, color: COLORS.text },
  scroll: { gap: SPACING.md, paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xs },
  card: { width: CARD_WIDTH, backgroundColor: COLORS.card, borderRadius: RADIUS.lg, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.borderSoft, ...SHADOW.md },
  img: { width: '100%', height: CARD_HEIGHT, backgroundColor: '#000' },
  caption: { ...TYPE.body, fontSize: 13, color: COLORS.text, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  empty: { marginHorizontal: SPACING.lg, backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.xl, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, borderStyle: 'dashed' },
  emptyTitle: { ...TYPE.title, color: COLORS.text },
  emptySub: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary, marginTop: 4, textAlign: 'center' },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center', padding: SPACING.md },
  viewerImg: { width: '100%', height: '70%' },
  modRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACING.sm, marginTop: SPACING.md },
  modBtn: { borderWidth: 1, borderColor: '#ffffff55', borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, paddingVertical: 10 },
  modTxt: { ...TYPE.body, fontSize: 13, color: '#fff' },
  viewerCaption: { ...TYPE.body, color: '#fff', textAlign: 'center', marginTop: SPACING.sm },
  viewerHint: { ...TYPE.caption, color: COLORS.textMuted, marginTop: SPACING.sm },
});
