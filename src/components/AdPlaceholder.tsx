import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE, SHADOW } from '../constants/theme';
import { bannersEnabled, bannerUnitId, initAds } from '../ads/AdService';

// Banner: shows a real AdMob banner when ads are on (Remote Config) and the
// SDK is available; otherwise the same placeholder box as before, so layouts
// never move. Rewarded ads are switched off in this release: AdRewardedGate
// keeps its old props but never blocks — it simply lets the user through.

export function AdBanner() {
  const [failed, setFailed] = useState(false);
  const [, setReady] = useState(0);
  React.useEffect(() => { initAds().then(() => setReady((n) => n + 1)); }, []);
  let Banner: any = null;
  if (bannersEnabled() && !failed) {
    try { Banner = require('react-native-google-mobile-ads'); } catch { Banner = null; }
  }
  if (!Banner) {
    return (
      <View style={s.banner}>
        <Text style={s.bannerText}>Ad Banner Placeholder</Text>
      </View>
    );
  }
  return (
    <View style={{ alignItems: 'center' }}>
      <Banner.BannerAd
        unitId={bannerUnitId()}
        size={Banner.BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={(e: any) => { if (__DEV__) console.warn('[ads] banner failed to load:', e?.code, e?.message); setFailed(true); }}
      />
    </View>
  );
}

export function AdRewardedGate({ visible, onComplete }: { visible: boolean; onComplete: () => void; onSkip?: () => void }) {
  React.useEffect(() => { if (visible) onComplete(); }, [visible]);
  return null;
}

const s = StyleSheet.create({
  banner: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, borderStyle: 'dashed' },
  bannerText: { ...TYPE.label, fontSize: 9, color: COLORS.textMuted },
  rewardedOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center', zIndex: 999 },
  rewardedBox: { backgroundColor: COLORS.surface3, borderRadius: RADIUS.xl, padding: SPACING.xl, alignItems: 'center', width: '85%', borderWidth: 1, borderColor: COLORS.border, ...SHADOW.lg },
  rewardedTitle: { ...TYPE.h1, color: COLORS.text, marginBottom: 6, textAlign: 'center' },
  rewardedText: { ...TYPE.body, color: COLORS.textSecondary, marginTop: SPACING.sm, marginBottom: SPACING.lg, textAlign: 'center', lineHeight: 20 },
  watchBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 15, borderRadius: RADIUS.md, marginBottom: SPACING.sm, width: '100%', alignItems: 'center', ...SHADOW.glow(COLORS.primary) },
  watchBtnText: { ...TYPE.button, color: COLORS.onPrimary },
  skipBtn: { paddingVertical: 10, paddingHorizontal: 16 },
  skipBtnText: { ...TYPE.caption, color: COLORS.textMuted },
});
