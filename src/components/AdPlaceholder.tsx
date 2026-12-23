import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { SPACING } from '../constants/theme';
import { useAdState, trackBanner } from '../ads/AdService';
import { adBlockedReason, resolveUnitId } from '../ads/adConfig';

// The existing bottom advertisement slot. Same name and same place on every screen: it now
// shows a real adaptive banner, but only when the master and banner flags are on and consent
// allows. Otherwise it takes up NO space, and the screen works normally. A failed or empty
// ad (no fill, offline) also collapses the slot instead of leaving a gap or an error.
export function AdBanner() {
  const { config, consentAllowsAds } = useAdState();
  const [failed, setFailed] = useState(false);
  const allowed = adBlockedReason('banner', config, consentAllowsAds) === null;
  const unitId = resolveUnitId('banner', config);

  // A new ad unit or a re-enabled flag deserves a fresh try.
  useEffect(() => { setFailed(false); }, [unitId, allowed]);

  if (!allowed || failed) return null;
  const { BannerAd, BannerAdSize } = require('react-native-google-mobile-ads');
  return (
    <View style={s.slot} pointerEvents="box-none">
      <BannerAd
        unitId={unitId}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{ requestNonPersonalizedAdsOnly: false }}
        onAdLoaded={() => trackBanner('ad_loaded')}
        onAdFailedToLoad={(e: any) => { trackBanner('ad_load_failed', e?.code); setFailed(true); }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  // Sits at the bottom where the old placeholder was; nothing is placed over or under it.
  slot: { alignItems: 'center', justifyContent: 'center', marginVertical: SPACING.xs },
});
