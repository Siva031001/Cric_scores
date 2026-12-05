import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Dimensions, Image } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE, SHADOW } from '../constants/theme';
import { getTournamentDisplayStatus } from '../utils/firebase';
import TournamentBanner from './TournamentBanner';
import Badge from './Badge';

// Poster-style cards, so the banner is the card rather than a strip inside it.
// Taller and wider than before: this is the visual centrepiece of the home
// screen, and a 70px band could not carry an uploaded poster.
const CARD_WIDTH = Dimensions.get('window').width * 0.72;
const CARD_HEIGHT = 210;

// Generates a consistent, distinct gradient-ish two-tone look per tournament
// name, so cards are visually distinguishable from each other without any
// real uploaded image. Same name always produces the same colors.
const BANNER_PALETTES = [
  ['#7C5CFF', '#B14CFF'], // violet → purple (brand)
  ['#3AA0FF', '#00D9B5'], // sky blue → teal
  ['#FFB020', '#FF4D6D'], // amber → coral
  ['#00D9B5', '#2ED66B'], // teal → green
  ['#FF2D6B', '#B14CFF'], // pink → fuchsia
  ['#3AA0FF', '#5B3DF0'], // blue → deep violet
  ['#FF8A3D', '#FFC94A'], // orange → gold
  ['#00D9B5', '#3AA0FF'], // teal → blue
];

const getBannerPalette = (name: string): [string, string] => {
  const str = name || 'Tournament';
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % BANNER_PALETTES.length;
  return BANNER_PALETTES[idx] as [string, string];
};

export default function LiveTournamentCarousel({ tournaments, onPress }: { tournaments: any[]; onPress: (t: any) => void }) {
  if (tournaments.length === 0) {
    return (
      <View style={s.emptyBox}>
        <Text style={s.emptyTxt}>No tournaments to discover yet</Text>
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.scrollContent} snapToInterval={CARD_WIDTH + 12} decelerationRate="fast">
      {tournaments.map((t) => {
        // Computed once per card instead of calling getTournamentDisplayStatus
        // four times in the JSX. Same function, same argument, same result —
        // no change to how status is derived.
        const status = getTournamentDisplayStatus(t);
        const palette = getBannerPalette(t.name);
        return (
          <TouchableOpacity key={t.id} style={[s.card, { width: CARD_WIDTH, height: CARD_HEIGHT }]} onPress={() => onPress(t)} activeOpacity={0.85}>
            {t.bannerUrl ? (
              <TournamentBanner uri={t.bannerUrl} adjust={t.bannerAdjust} style={s.banner} />
            ) : (
              <View style={[s.banner, { backgroundColor: palette[0] }]}>
                <View style={[s.bannerAccent, { backgroundColor: palette[1] }]} />
                <View style={[s.bannerAccent2, { backgroundColor: palette[1] }]} />
                <Text style={s.bannerInitial}>{(t.name ?? '?').charAt(0).toUpperCase()}</Text>
              </View>
            )}

            {/* Scrim so white text stays legible over any uploaded poster,
                however bright it is. */}
            <View pointerEvents="none" style={s.scrim} />

            {/* All three statuses share the same top-right slot now — Live
                used to be the only one placed here (Upcoming/Completed sat
                inline below instead), which looked inconsistent and, on a
                busy poster, made the badge read as overlapping whatever
                artwork was directly behind it. The slot's own backdrop
                keeps it legible regardless of what's in the image there. */}
            <View style={s.badgeSlot}>
              <Badge
                label={status === 'live' ? 'Live' : status === 'completed' ? 'Completed' : 'Upcoming'}
                tone={status === 'live' ? 'live' : status === 'completed' ? 'success' : 'info'}
              />
            </View>

            <View style={s.info}>
              <Text style={s.name} numberOfLines={1}>{t.name}</Text>
              <Text style={s.meta} numberOfLines={1}>{t.venue || 'Venue TBD'}</Text>
              <View style={s.metaRow}>
                <View style={s.tag}><Text style={s.tagTxt}>{t.tournamentFormat || 'League'}</Text></View>
                <View style={s.tag}><Text style={s.tagTxt}>{(t.teams ?? []).length} teams</Text></View>
              </View>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scrollContent: { paddingHorizontal: SPACING.lg, gap: 12, paddingBottom: SPACING.sm },
  emptyBox: { padding: SPACING.lg, alignItems: 'center' },
  emptyTxt: { ...TYPE.body, color: COLORS.textMuted },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    marginRight: 12,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    ...SHADOW.lg,
  },
  // Fills the whole card rather than sitting in a band at the top.
  banner: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  bannerAccent: { position: 'absolute', right: -30, top: -30, width: 140, height: 140, borderRadius: 70, opacity: 0.55 },
  bannerAccent2: { position: 'absolute', left: -40, bottom: -50, width: 160, height: 160, borderRadius: 80, opacity: 0.3 },
  bannerInitial: { fontSize: 64, fontWeight: '800', color: 'rgba(255,255,255,0.28)' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6,6,14,0.45)' },
  badgeSlot: {
    position: 'absolute',
    top: SPACING.sm,
    right: SPACING.sm,
    backgroundColor: 'rgba(6,6,14,0.55)',
    borderRadius: RADIUS.round,
    padding: 2,
  },
  info: { padding: SPACING.md, gap: 3 },
  name: { ...TYPE.h2, color: '#fff' },
  meta: { ...TYPE.caption, color: 'rgba(255,255,255,0.72)', marginBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.round },
  tagTxt: { ...TYPE.label, fontSize: 9, color: '#fff' },
});
