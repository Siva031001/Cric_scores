import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Image, Dimensions, Modal } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE, SHADOW } from '../constants/theme';
import { NewsPost, subscribeToNewsFeed, getServerNow, syncServerClock } from '../utils/firebase';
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

  useEffect(() => { syncServerClock(); return subscribeToNewsFeed(setAll); }, []);
  // Re-check the Start / End dates every minute so posters appear and
  // disappear without the user reopening the app.
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(id); }, []);
  useEffect(() => {
    const now = getServerNow();
    setPosts(all.filter((p) => p.status === 'published' && isInWindow(p, now)));
  }, [all, tick]);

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

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <TouchableOpacity style={s.viewer} activeOpacity={1} onPress={() => setOpen(null)}>
          {open ? <Image source={{ uri: open.imageUrl }} style={s.viewerImg} resizeMode="contain" /> : null}
          {open?.caption ? <Text style={s.viewerCaption}>{open.caption}</Text> : null}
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
  viewerImg: { width: '100%', height: '80%' },
  viewerCaption: { ...TYPE.body, color: '#fff', textAlign: 'center', marginTop: SPACING.sm },
  viewerHint: { ...TYPE.caption, color: COLORS.textMuted, marginTop: SPACING.sm },
});
