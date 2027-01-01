import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../constants/theme';
import { assignMatchScorer } from '../utils/firebase';
import { scorerPhone } from '../utils/scorerNotice';

interface Props { visible: boolean; matchId: string; match: any; onClose: () => void }

export default function AssignScorerModal({ visible, matchId, match, onClose }: Props) {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) setPhone(match?.assignedScorerPhone ?? ''); }, [visible, match?.assignedScorerPhone]);

  const save = async (value: string | null) => {
    setBusy(true);
    try {
      await assignMatchScorer(matchId, match, value);
      onClose();
      Alert.alert(value ? 'Scorer assigned' : 'Scorer removed', value ? 'They will see it when they open the app.' : 'Only you can score this match now.');
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Please try again.');
    } finally { setBusy(false); }
  };

  const assign = () => {
    const ten = scorerPhone(phone);
    if (!ten) { Alert.alert('Check the number', 'Enter a 10-digit mobile number.'); return; }
    save(ten);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={s.box}>
          <Text style={s.title}>Assign Scorer</Text>
          <Text style={s.note}>Enter the scorer's registered mobile number. Only one person should score at a time.</Text>
          <TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={14} placeholder="Mobile number" placeholderTextColor={COLORS.textMuted} />
          {busy ? <ActivityIndicator color={COLORS.primary} /> : (
            <>
              <TouchableOpacity style={s.primary} onPress={assign}><Text style={s.primaryTxt}>Assign</Text></TouchableOpacity>
              {match?.assignedScorerPhone ? <TouchableOpacity style={s.secondary} onPress={() => save(null)}><Text style={s.secondaryTxt}>Remove scorer</Text></TouchableOpacity> : null}
              <TouchableOpacity style={s.secondary} onPress={onClose}><Text style={s.secondaryTxt}>Cancel</Text></TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: SPACING.lg },
  box: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg, gap: SPACING.sm },
  title: { ...TYPE.h2, color: COLORS.text },
  note: { ...TYPE.caption, color: COLORS.textSecondary },
  input: { backgroundColor: COLORS.background, color: COLORS.text, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: 12 },
  primary: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, paddingVertical: 13, alignItems: 'center' },
  primaryTxt: { ...TYPE.button, color: COLORS.onPrimary },
  secondary: { borderRadius: RADIUS.md, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  secondaryTxt: { ...TYPE.button, color: COLORS.text },
});
