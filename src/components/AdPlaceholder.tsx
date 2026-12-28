import React, { useState } from 'react';
import { View } from 'react-native';
import { bannersEnabled, bannerUnitId, initAds } from '../ads/AdService';

// Banner: shows a real AdMob banner when ads are on (Remote Config) and the
// SDK is available; otherwise nothing. Rewarded ads are switched off in this
// release: AdRewardedGate keeps its old props but never blocks — it simply lets
// the user through.

export function AdBanner() {
  const [failed, setFailed] = useState(false);
  const [, setReady] = useState(0);
  React.useEffect(() => { initAds().then(() => setReady((n) => n + 1)); }, []);
  let Banner: any = null;
  if (bannersEnabled() && !failed) {
    try { Banner = require('react-native-google-mobile-ads'); } catch { Banner = null; }
  }
  if (!Banner) return null;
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
