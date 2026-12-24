import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView } from "react-native";
import { COLORS, RADIUS, SPACING, TYPE, SHADOW } from "../../constants/theme";
import Header from "../../components/Header";
import AppIcon from "../../components/AppIcon";
import Badge from "../../components/Badge";

export default function LiveStreamScreen({ navigation }: any) {
  return (
    <View style={s.container}>
      <Header title="Live Stream" onBack={() => navigation.goBack()} />
      <ScrollView style={s.scroll}>
        <View style={s.heroBox}>
          {/* Soft colour blobs behind the hero — plain tinted, absolutely
              positioned Views (no gradient library), clipped to this box so
              they never overlap content below. Purely decorative. */}
          <View pointerEvents="none" style={s.heroBlobWrap}>
            <View style={[s.heroBlob, { backgroundColor: COLORS.live, top: -30, left: -30 }]} />
            <View style={[s.heroBlob, { backgroundColor: COLORS.purple, top: -10, right: -40 }]} />
          </View>
          <Badge label="LIVE" tone="live" style={s.heroBadge} />
          <Text style={s.heroTitle}>Live Stream</Text>
          <Text style={s.heroSub}>Score graphics and overlays for your stream</Text>
        </View>

        <View style={s.optionsBox}>
          <TouchableOpacity style={s.optionCard} onPress={() => navigation.navigate("TickerStudio")}>
            <View style={[s.optIcon, {backgroundColor: COLORS.primary + "33"}, SHADOW.glow(COLORS.primary)]}>
              <AppIcon emoji="📺" size={22} color={COLORS.primary} />
            </View>
            <View style={s.optInfo}>
              <Text style={s.optTitle}>Live Score Broadcast</Text>
              <Text style={s.optSub}>Score overlays for OBS, vMix and other streaming software.</Text>
            </View>
            <AppIcon emoji="›" size={22} color={COLORS.textMuted} style={s.optArrow} />
          </TouchableOpacity>

          <TouchableOpacity style={s.optionCard} onPress={() => navigation.navigate("LiveView")}>
            <View style={[s.optIcon, {backgroundColor: COLORS.blue + "33"}, SHADOW.glow(COLORS.blue)]}>
              <Text style={[s.optIconTxt, {color: COLORS.blue}]}>ID</Text>
            </View>
            <View style={s.optInfo}>
              <Text style={s.optTitle}>Join by Match ID</Text>
              <Text style={s.optSub}>Enter a Match ID shared by scorer to follow live score updates.</Text>
            </View>
            <AppIcon emoji="›" size={22} color={COLORS.textMuted} style={s.optArrow} />
          </TouchableOpacity>

          {/* NEW: My Live Streams — organizer's stream history/status view */}
          <TouchableOpacity style={s.optionCard} onPress={() => navigation.navigate("MyLiveStreams")}>
            <View style={[s.optIcon, {backgroundColor: COLORS.purple + "33"}, SHADOW.glow(COLORS.purple)]}>
              <AppIcon emoji="📊" size={22} color={COLORS.purple} />
            </View>
            <View style={s.optInfo}>
              <Text style={s.optTitle}>My Live Stream</Text>
              <Text style={s.optSub}>View active, scheduled, completed, and draft live streams.</Text>
            </View>
            <AppIcon emoji="›" size={22} color={COLORS.textMuted} style={s.optArrow} />
          </TouchableOpacity>

          {/* NEW: Streaming Plans — pricing page, Coming Soon */}
          <TouchableOpacity style={s.optionCard} onPress={() => navigation.navigate("StreamingPlans")}>
            <View style={[s.optIcon, {backgroundColor: COLORS.teal + "33"}, SHADOW.glow(COLORS.teal)]}>
              <Text style={[s.optIconTxt, {color: COLORS.teal}]}>💎</Text>
            </View>
            <View style={s.optInfo}>
              <Text style={s.optTitle}>Streaming</Text>
              <Text style={s.optSub}>Preview all graphics free, then view plans and unlock.</Text>
            </View>
            <AppIcon emoji="›" size={22} color={COLORS.textMuted} style={s.optArrow} />
          </TouchableOpacity>
          <TouchableOpacity style={s.optionCard} onPress={() => navigation.navigate("MyPurchases")}>
            <View style={[s.optIcon, {backgroundColor: COLORS.teal + "33"}, SHADOW.glow(COLORS.teal)]}>
              <AppIcon emoji="🧾" size={22} color={COLORS.teal} />
            </View>
            <View style={s.optInfo}>
              <Text style={s.optTitle}>My Purchases</Text>
              <Text style={s.optSub}>Active plan, invoices, refunds and payment support.</Text>
            </View>
            <AppIcon emoji="›" size={22} color={COLORS.textMuted} style={s.optArrow} />
          </TouchableOpacity>
        </View>

        <View style={{height: 40}} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  heroBox: { alignItems: "center", paddingVertical: SPACING.xl, paddingHorizontal: SPACING.xl, overflow: "hidden" },
  heroBlobWrap: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  heroBlob: { position: "absolute", width: 160, height: 160, borderRadius: 80, opacity: 0.16 },
  // The pulsing LIVE pill carries the "on air" idea; the old solid red block
  // read as an error banner. COLORS.live is deliberately not COLORS.error.
  heroBadge: { marginBottom: SPACING.md, paddingHorizontal: 14, paddingVertical: 6, ...SHADOW.glow(COLORS.live) },
  heroTitle: { ...TYPE.h1, color: COLORS.text, marginBottom: SPACING.xs + 1, textAlign: "center" },
  heroSub: { ...TYPE.body, color: COLORS.textSecondary, textAlign: "center", lineHeight: 20 },
  optionsBox: { paddingHorizontal: SPACING.lg, gap: SPACING.sm + 2 },
  optionCard: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: SPACING.md, borderWidth: 1, borderColor: COLORS.borderSoft,
    gap: 14, ...SHADOW.sm,
  },
  optIcon: { width: 48, height: 48, borderRadius: RADIUS.md, justifyContent: "center", alignItems: "center", flexShrink: 0 },
  optIconTxt: { ...TYPE.label, fontSize: 14, letterSpacing: 0.5 },
  optInfo: { flex: 1 },
  optTitle: { ...TYPE.title, color: COLORS.text, marginBottom: 3 },
  optSub: { ...TYPE.caption, color: COLORS.textSecondary, lineHeight: 18 },
  optArrow: { flexShrink: 0 },
  howBox: {
    margin: SPACING.lg, backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: SPACING.lg, borderWidth: 1, borderColor: COLORS.borderSoft, ...SHADOW.sm,
  },
  howTitle: { ...TYPE.label, color: COLORS.primary, marginBottom: 14 },
  howRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm + 2, marginBottom: SPACING.sm + 2 },
  // Tinted step marker rather than a solid green dot: five solid green circles
  // down the card pulled attention away from the steps themselves.
  howNum: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1, borderColor: COLORS.primary + '66',
    justifyContent: "center", alignItems: "center", flexShrink: 0,
  },
  howNumTxt: { ...TYPE.numSm, color: COLORS.primaryLight },
  howTxt: { ...TYPE.body, color: COLORS.textSecondary, flex: 1, lineHeight: 19 },
});