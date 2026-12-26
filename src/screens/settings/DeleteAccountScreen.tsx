import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { getCurrentUser, deleteAccount } from '../../utils/firebase';
import { verifyAccountPin } from '../../utils/pinAuthService';
import { canConfirmDelete, DELETE_WORD } from '../../utils/deleteConfirm';

// Delete Account: the user proves who they are (PIN) and types DELETE. Only then does the
// server remove the account. There is no ad on this screen.
export default function DeleteAccountScreen({ navigation }: any) {
  const [typed, setTyped] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = canConfirmDelete(typed, pin, busy);

  const confirm = async () => {
    if (!ok) return;
    const user = getCurrentUser();
    if (!user) { Alert.alert('Sign in again', 'Please sign in again to delete your account.'); return; }
    setBusy(true);
    try {
      if (user.uid.startsWith('phone_')) {
        const right = await verifyAccountPin(user.uid.slice('phone_'.length), pin);
        if (!right) { Alert.alert('Wrong PIN', 'The PIN is not correct. Your account was not deleted.'); setPin(''); return; }
      }
      await deleteAccount();
      // Logged out by deleteAccount. Back to the first screen; nothing of the old account is kept.
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (e: any) {
      Alert.alert('Could not delete the account', (e?.message ?? 'Please try again.') + '\n\nYour account was not changed.');
    } finally { setBusy(false); }
  };

  return (
    <View style={s.container}>
      <Header title="Delete Account" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.warn}>
          <Text style={s.warnTitle}>This cannot be undone</Text>
          <Text style={s.body}>Your profile, photo, PIN, plans and live-stream links will be removed.</Text>
          <Text style={s.body}>Matches you scored stay in the records of other players. Payment records are kept because the law requires it, but they are no longer linked to you.</Text>
          <Text style={s.body}>If you register again with the same mobile number, you start with a new, empty account.</Text>
        </View>

        <Text style={s.label}>1. Enter your account PIN</Text>
        <TextInput style={s.input} value={pin} onChangeText={setPin} placeholder="PIN" placeholderTextColor={COLORS.textMuted}
          keyboardType="number-pad" secureTextEntry maxLength={6} editable={!busy} />

        <Text style={s.label}>2. Type {DELETE_WORD} to confirm</Text>
        <TextInput style={s.input} value={typed} onChangeText={setTyped} placeholder={DELETE_WORD} placeholderTextColor={COLORS.textMuted}
          autoCapitalize="characters" autoCorrect={false} editable={!busy} />

        <TouchableOpacity style={[s.btn, !ok && { opacity: 0.4 }]} disabled={!ok} onPress={confirm}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTxt}>Delete my account</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={s.cancel} disabled={busy} onPress={() => navigation.goBack()}>
          <Text style={s.cancelTxt}>Cancel</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: 10 },
  warn: { backgroundColor: COLORS.error + '1f', borderColor: COLORS.error, borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 6 },
  warnTitle: { ...TYPE.title, color: COLORS.error },
  body: { ...TYPE.body, color: COLORS.text },
  label: { ...TYPE.bodyStrong, color: COLORS.text, marginTop: SPACING.md },
  input: { backgroundColor: COLORS.card, color: COLORS.text, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, ...TYPE.body },
  btn: { backgroundColor: COLORS.error, height: 50, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', marginTop: SPACING.lg },
  btnTxt: { ...TYPE.button, color: '#fff' },
  cancel: { alignItems: 'center', padding: 14 },
  cancelTxt: { ...TYPE.bodyStrong, color: COLORS.textSecondary },
});
