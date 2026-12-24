import React from 'react';

// Legacy component kept so old imports still compile. It no longer draws a
// fake ad: real interstitials go through showInterstitial() in src/ads/AdService.
export default function AdInterstitial({ visible, onDismiss }: { visible: boolean; onDismiss: () => void }) {
  React.useEffect(() => { if (visible) onDismiss(); }, [visible]);
  return null;
}
