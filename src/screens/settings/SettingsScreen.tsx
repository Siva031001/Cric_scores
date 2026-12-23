import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Linking, Modal, TextInput } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE, SHADOW } from '../../constants/theme';
import Header from '../../components/Header';
import { deleteAccount } from '../../utils/firebase';
import auth from '@react-native-firebase/auth';
import AppIcon from '../../components/AppIcon';
import { isDeleteConfirmed, DELETE_WORD } from '../../utils/accountDeletion';
import { useAdState, openPrivacyOptions } from '../../ads/AdService';

export default function SettingsScreen({ navigation }: any) {
  const { privacyOptionsRequired } = useAdState();
  const [showDelete, setShowDelete] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout', style: 'destructive',
        onPress: async () => {
          try {
            // IMPORTANT: do NOT call auth().signOut() here. This app's Firebase Auth
            // session is anonymous, and signing out would mint a brand-new uid on the
            // next login -- permanently orphaning this device's teams/matches/stats,
            // which live in the database under the OLD uid. Logout should only clear
            // this device's local PIN-session pointer so the person has to re-enter
            // their PIN, while the underlying Firebase session (and its data) stays put.
            const { logoutLocalSession } = require('../../utils/pinAuthService');
            await logoutLocalSession();
            navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
          } catch (e: any) { Alert.alert('Error', e?.message ?? 'Logout failed'); }
        },
      },
    ]);
  };

  // Delete Account has NO advertisement and never waits for one. The user types DELETE to confirm;
  // the existing deletion (deleteAccount) runs unchanged.
  const handleDeleteAccount = () => { setTyped(''); setShowDelete(true); };
  const confirmDelete = async () => {
    if (!isDeleteConfirmed(typed) || deleting) return;
    setDeleting(true);
    try {
      await deleteAccount();
      setShowDelete(false);
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (e: any) { Alert.alert('Error', e?.message); }
    finally { setDeleting(false); }
  };

  const SUPPORT_WHATSAPP = '9087600372';
  const SUPPORT_EMAIL = 'Cric_score@gmail.com';

  const openWhatsApp = () => {
    const digits = SUPPORT_WHATSAPP.replace(/\D/g, '');
    Linking.openURL(`https://wa.me/91${digits}`).catch(() =>
      Alert.alert('Could not open WhatsApp', 'Please try again, or use Email Support.')
    );
  };

  const openEmail = () => {
    Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() =>
      Alert.alert('Could not open Mail', `You can reach us at ${SUPPORT_EMAIL}`)
    );
  };

  const items = [
    { icon: '👤', label: 'Edit Profile', sublabel: 'Name, photo, playing role', onPress: () => navigation.navigate('ProfileEdit') },
    { icon: '👥', label: 'My Teams', sublabel: 'Manage your teams', onPress: () => navigation.navigate('MyTeams') },
    { icon: '📰', label: 'News Feed Posters', sublabel: 'Add, update & manage your posters', onPress: () => navigation.navigate('NewsFeedManage') },
    { icon: '📊', label: 'My Matches', sublabel: 'Match history & stats', onPress: () => navigation.navigate('MyMatches') },
    ...(privacyOptionsRequired ? [{ icon: '🛡️', label: 'Privacy options', sublabel: 'Change your ad choices', onPress: openPrivacyOptions }] : []),
    { icon: '🔔', label: 'Notifications', sublabel: 'Coming soon', onPress: () => Alert.alert('Coming Soon', 'Notifications will be available soon!') },
    { icon: '🚪', label: 'Logout', sublabel: 'Sign out of your account', onPress: handleLogout, warning: true },
    { icon: '🗑️', label: 'Delete Account', sublabel: 'Permanently delete all data', onPress: handleDeleteAccount, danger: true },
  ];

  return (
    <View style={styles.container}>
      <Header title="Settings" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        {items.map((item: any, i) => {
          // Ordinary rows cycle through a small set of vivid tints so the
          // menu reads as colourful rather than a flat list — purely a
          // decorative colour choice, danger/warning rows keep their own
          // semantic colour exactly as before and always take priority.
          const tint = item.danger ? COLORS.error : item.warning ? COLORS.warning : ICON_TINTS[i % ICON_TINTS.length];
          return (
            <TouchableOpacity key={i} style={[styles.item, item.danger && styles.dangerItem, item.warning && styles.warningItem]} onPress={item.onPress}>
            <View pointerEvents="none" style={styles.itemEdge} />
            <View style={[styles.itemIcon, { backgroundColor: tint + '1f' }]}>
            <AppIcon
              emoji={item.icon}
              size={20}
              color={tint}
            />
            </View>
            <View style={styles.itemInfo}>
              <Text style={[styles.itemLabel, item.danger && styles.dangerText, item.warning && styles.warningText]}>{item.label}</Text>
                {item.sublabel && <Text style={styles.itemSub}>{item.sublabel}</Text>}
            </View>
              <AppIcon emoji="›" size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          );
        })}
        <View style={styles.supportCard}>
          <View pointerEvents="none" style={styles.itemEdge} />
          <Text style={styles.supportTitle}>Need Help?</Text>
          <Text style={styles.supportSub}>If you have any queries or face any issues, please contact our support team.</Text>
          <TouchableOpacity style={styles.supportRow} onPress={openWhatsApp}>
            <View style={[styles.itemIcon, { backgroundColor: COLORS.success + '1f' }]}>
              <AppIcon emoji="💬" size={18} color={COLORS.success} />
            </View>
            <View style={styles.itemInfo}>
              <Text style={styles.supportLabel}>WhatsApp Support</Text>
            </View>
            <AppIcon emoji="›" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.supportRow} onPress={openEmail}>
            <View style={[styles.itemIcon, { backgroundColor: COLORS.blue + '1f' }]}>
              <AppIcon emoji="✉️" size={18} color={COLORS.blue} />
            </View>
            <View style={styles.itemInfo}>
              <Text style={styles.supportLabel}>Email</Text>
              <Text style={styles.supportValue}>{SUPPORT_EMAIL}</Text>
            </View>
            <AppIcon emoji="›" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>
        <Text style={styles.version}>Cricket Scorer v1.0.0</Text>
      </ScrollView>

      <Modal visible={showDelete} transparent animationType="fade" onRequestClose={() => setShowDelete(false)}>
        <View style={styles.delOverlay}><View style={styles.delSheet}>
          <Text style={styles.delTitle}>Delete Account</Text>
          <Text style={styles.delText}>This permanently deletes your account and your data. It cannot be undone.</Text>
          <Text style={styles.delText}>Type {DELETE_WORD} to confirm.</Text>
          <TextInput style={styles.delInput} value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} placeholder={DELETE_WORD} placeholderTextColor={COLORS.textMuted} />
          <View style={styles.delRow}>
            <TouchableOpacity style={styles.delCancel} onPress={() => setShowDelete(false)} disabled={deleting}><Text style={styles.delCancelTxt}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.delGo, !isDeleteConfirmed(typed) && { opacity: 0.4 }]} onPress={confirmDelete} disabled={!isDeleteConfirmed(typed) || deleting}>
              <Text style={styles.delGoTxt}>{deleting ? 'Deleting…' : 'Delete'}</Text>
            </TouchableOpacity>
          </View>
        </View></View>
      </Modal>
    </View>
  );
}

// Vivid, non-semantic accents for ordinary (non-danger/warning) row icons —
// cycled by row index. Kept clear of red/orange since those already carry
// the danger/warning meaning for the two rows below.
const ICON_TINTS = [COLORS.blue, COLORS.purple, COLORS.teal, COLORS.yellow];

const styles = StyleSheet.create({
  delOverlay: { flex: 1, backgroundColor: COLORS.scrim, justifyContent: 'center', padding: SPACING.lg },
  delSheet: { backgroundColor: COLORS.surface3, borderRadius: RADIUS.lg, padding: SPACING.lg, gap: SPACING.sm },
  delTitle: { ...TYPE.h2, color: COLORS.red },
  delText: { ...TYPE.body, color: COLORS.textSecondary, fontSize: 13 },
  delInput: { backgroundColor: COLORS.card, color: COLORS.text, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, ...TYPE.body, letterSpacing: 2 },
  delRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm },
  delCancel: { flex: 1, backgroundColor: COLORS.card2, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  delCancelTxt: { ...TYPE.button, fontSize: 14, color: COLORS.text },
  delGo: { flex: 1, backgroundColor: COLORS.red, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: 'center' },
  delGoTxt: { ...TYPE.button, fontSize: 14, color: '#fff' },
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.sm + 2 },
  // Rows are now proper elevated cards with a hairline top highlight, matching
  // the menu grid on the home screen — they used to be flat outlined boxes.
  item: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.card, borderRadius: RADIUS.xl,
    paddingVertical: SPACING.md, paddingHorizontal: SPACING.md,
    borderWidth: 1, borderColor: COLORS.borderSoft,
    gap: 14, overflow: 'hidden', ...SHADOW.sm,
  },
  itemEdge: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: COLORS.edgeHighlight },
  // Destructive rows get a tinted border AND a tinted icon tile, so the two
  // dangerous actions are readable at a glance without shouting.
  dangerItem: { borderColor: COLORS.error + '55' },
  warningItem: { borderColor: COLORS.warning + '55' },
  itemIcon: {
    width: 44, height: 44, borderRadius: RADIUS.lg,
    justifyContent: 'center', alignItems: 'center',
  },
  itemInfo: { flex: 1 },
  itemLabel: { ...TYPE.title, fontSize: 15, color: COLORS.text },
  dangerText: { color: COLORS.error },
  warningText: { color: COLORS.warning },
  itemSub: { ...TYPE.caption, color: COLORS.textSecondary, marginTop: 2 },
  arrow: { color: COLORS.textSecondary, fontSize: 20 },
  version: { ...TYPE.label, fontSize: 10, color: COLORS.textMuted, textAlign: 'center', marginTop: SPACING.lg },
  supportCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.xl,
    padding: SPACING.md, borderWidth: 1, borderColor: COLORS.borderSoft,
    overflow: 'hidden', ...SHADOW.sm, marginTop: SPACING.sm,
  },
  supportTitle: { ...TYPE.title, fontSize: 15, color: COLORS.text },
  supportSub: { ...TYPE.caption, color: COLORS.textSecondary, marginTop: 4, marginBottom: 10, lineHeight: 17 },
  supportRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  supportLabel: { ...TYPE.title, fontSize: 14, color: COLORS.text },
  supportValue: { ...TYPE.caption, color: COLORS.textSecondary, marginTop: 2 },
});