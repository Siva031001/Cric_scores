import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, ActivityIndicator } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../constants/theme';
import { getCurrentUser } from '../utils/firebase';
import { showRewarded, rewardLedger } from '../ads/AdService';
import { RewardAction } from '../ads/guards';

// An OPTIONAL offer: "watch a short ad to unlock <benefit>". It explains the benefit first, the user
// can say no, and the feature is unlocked only after Google confirms the ad was earned. Saying no, or
// an ad that cannot load, never takes away anything the user already had.
type Props = {
  visible: boolean;
  action: RewardAction;
  /** The thing being unlocked (a match id, or a report name), so one unlock never opens another. */
  reference: string;
  /** Screen name, so no full-screen ad appears where it is not allowed. */
  screen: string;
  title: string;
  benefit: string;
  onUnlocked: () => void;
  onClose: () => void;
};

export default function RewardOffer({ visible, action, reference, screen, title, benefit, onUnlocked, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const watch = async () => {
    if (busy) return; // a second tap cannot start a second ad
    setBusy(true); setMessage('');
    try {
      const r = await showRewarded(action, reference, getCurrentUser()?.uid ?? null, screen);
      if (r.status === 'rewarded') {
        const isNew = await rewardLedger.grant(action, reference, r.rewardId, Date.now());
        if (isNew) onUnlocked(); // once per earned reward
        onClose();
      } else if (r.status === 'declined') {
        onClose(); // watched part of it only: nothing is unlocked and nothing is lost
      } else {
        setMessage('No ad is available right now. You can keep using the basic version.');
      }
    } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}><View style={s.sheet}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.body}>{benefit}</Text>
        <Text style={s.small}>This is optional. You can use everything else without it.</Text>
        {message ? <Text style={[s.small, { color: COLORS.yellow }]}>{message}</Text> : null}
        <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} onPress={watch} disabled={busy}>
          {busy ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.btnTxt}>Watch a short ad</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={s.ghost} onPress={onClose} disabled={busy}><Text style={s.ghostTxt}>No thanks</Text></TouchableOpacity>
      </View></View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: COLORS.scrim, justifyContent: 'center', padding: SPACING.lg },
  sheet: { backgroundColor: COLORS.surface3, borderRadius: RADIUS.lg, padding: SPACING.lg, gap: SPACING.sm },
  title: { ...TYPE.h2, color: COLORS.text },
  body: { ...TYPE.body, color: COLORS.text, fontSize: 14 },
  small: { ...TYPE.body, color: COLORS.textSecondary, fontSize: 12 },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm },
  btnTxt: { ...TYPE.button, fontSize: 14, color: COLORS.onPrimary },
  ghost: { paddingVertical: 12, alignItems: 'center' },
  ghostTxt: { ...TYPE.button, fontSize: 14, color: COLORS.textSecondary },
});
