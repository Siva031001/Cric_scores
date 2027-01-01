import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Image, TextInput, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import DateField from '../../components/DateField';
import { showInterstitial } from '../../ads/AdService';
import {
  NewsPost, subscribeToNewsFeed, isCurrentUserAdmin, createNewsPost, updateNewsPost,
  deleteNewsPost, setNewsPostStatus, getCurrentUser, getServerNow, subscribeToHidden, unblockAllUsers, subscribeToPosterReports,
} from '../../utils/firebase';
import { HiddenContent, reportSummary } from '../../utils/posterModeration';
import { parseDateInput, formatDateInput, validateWindow, posterPhase } from '../../utils/newsWindow';

// Add / edit / manage News Feed posters.
//  - Everyone sees and manages their OWN posters.
//  - Posters go live at once. Admins also see everyone's posters and can hide / restore them.
//  - Every poster needs a start date and an end date, picked from a calendar.
//  - After a NEW poster is published, one interstitial ad may show (Remote Config decides).
//    Admins skip it. Editing a poster shows no ad.
export default function NewsFeedManageScreen({ navigation, route }: any) {
  const [posts, setPosts] = useState<NewsPost[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<NewsPost | null>(null);   // null + formOpen = new poster
  const [formOpen, setFormOpen] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [startText, setStartText] = useState('');
  const [endText, setEndText] = useState('');
  const [saving, setSaving] = useState(false);

  const me = getCurrentUser()?.uid;
  const [hidden, setHidden] = useState<HiddenContent>({});
  const [reports, setReports] = useState<Record<string, Record<string, { reason: string }>>>({});
  const blockedCount = Object.keys(hidden.users ?? {}).length;

  useEffect(() => subscribeToHidden(setHidden), []);
  useEffect(() => (isAdmin ? subscribeToPosterReports(setReports) : undefined), [isAdmin]);

  useEffect(() => {
    isCurrentUserAdmin().then(setIsAdmin);
    const unsub = subscribeToNewsFeed((all) => { setPosts(all); setLoading(false); }, 100);
    return unsub;
  }, []);

  // Opened from the home "+ Poster" button.
  useEffect(() => {
    if (route?.params?.startNew) startNew();
  }, [route?.params?.startNew]);

  const visible = isAdmin ? posts : posts.filter((p) => p.createdBy === me);

  const expired = visible.filter((p) => posterPhase(p, getServerNow()) === 'expired');

  const deleteExpired = () =>
    Alert.alert('Delete expired posters', `Delete ${expired.length} expired poster${expired.length > 1 ? 's' : ''}? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => Promise.all(expired.map((p) => deleteNewsPost(p.id))).catch((e) => Alert.alert('Error', e?.message)) },
    ]);

  const startNew = () => {
    setEditing(null); setImageUri(null); setCaption(''); setStartText(''); setEndText(''); 
    setFormOpen(true);
  };
  const startEdit = (p: NewsPost) => {
    setEditing(p); setImageUri(null); setCaption(p.caption ?? ''); setStartText(formatDateInput(p.startAt)); setEndText(formatDateInput(p.endAt)); setFormOpen(true);
  };
  const closeForm = () => { setFormOpen(false); setEditing(null); setImageUri(null); setCaption(''); setStartText(''); setEndText(''); };

  // Admin flag loads asynchronously: if the screen opened straight into "new"
  // before we knew the user is an admin, drop the ad as soon as we find out.
  const pickImage = () => {
    launchImageLibrary({ mediaType: 'photo', quality: 0.8, maxWidth: 1600, maxHeight: 1600 }, (res) => {
      if (res.assets?.[0]?.uri) setImageUri(res.assets[0].uri);
    });
  };

  const submit = async () => {
    if (!editing && !imageUri) { Alert.alert('Add a poster', 'Please choose an image first.'); return; }
    // Both dates are required. A new poster cannot already be over; an old one can still be edited.
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const bad = validateWindow(startText, endText, { required: true, endNotBefore: editing ? undefined : todayStart.getTime() });
    if (bad) { Alert.alert('Check the dates', bad); return; }
    const startAt = parseDateInput(startText) as number;
    const endAt = parseDateInput(endText, true) as number;
    setSaving(true);
    try {
      if (editing) {
        await updateNewsPost(editing, { caption, imageUri: imageUri ?? undefined, startAt, endAt });
      } else {
        await createNewsPost(imageUri as string, caption, { startAt, endAt });
      }
      const wasNew = !editing;
      closeForm();
      const phase = posterPhase({ startAt, endAt }, getServerNow());
      Alert.alert(editing ? 'Updated' : 'Posted', phase === 'live' ? 'Your poster is live on the News Feed.'
        : phase === 'scheduled' ? 'Your poster will show from its start date.' : 'This poster has expired and will not show.');
      if (wasNew && !isAdmin) showInterstitial('news_poster').catch(() => {});
    } catch (e: any) {
      Alert.alert('Could not save poster', e?.message ?? 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (p: NewsPost) =>
    Alert.alert('Delete poster', 'Remove this poster from the News Feed?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteNewsPost(p.id).catch((e) => Alert.alert('Error', e?.message)) },
    ]);

  const statusLabel = (st: string) => (st === 'published' ? 'Live' : st === 'rejected' ? 'Hidden by an admin' : 'Not live');

  return (
    <View style={s.container}>
      <Header title="News Feed Posters" onBack={() => navigation.goBack()} rightText={formOpen ? undefined : 'New'} onRight={formOpen ? undefined : startNew} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          {formOpen && (
            <View style={s.form}>
              <Text style={s.formTitle}>{editing ? 'Update poster' : 'New poster'}</Text>
              {(
                <>
                  <TouchableOpacity style={s.picker} onPress={pickImage} activeOpacity={0.8}>
                    {imageUri || editing ? (
                      <Image source={{ uri: imageUri ?? editing?.imageUrl }} style={s.pickerImg} resizeMode="contain" />
                    ) : (
                      <Text style={s.pickerTxt}>+ Choose poster image</Text>
                    )}
                  </TouchableOpacity>
                  {(imageUri || editing) && <Text style={s.note}>Tap the image to change it. The whole poster is shown, nothing is cropped.</Text>}
                  <TextInput style={s.input} placeholder="Caption (optional)" placeholderTextColor={COLORS.textMuted} value={caption} onChangeText={setCaption} maxLength={140} multiline />
                  <Text style={s.note}>The poster shows on the News Feed from the start date to the end date. Both dates are required.</Text>
                  <Text style={s.note}>Start date</Text>
                  <DateField format="ISO" value={startText} onChange={setStartText} placeholder="Select start date" max={endText || undefined} />
                  <Text style={s.note}>End date</Text>
                  <DateField format="ISO" value={endText} onChange={setEndText} placeholder="Select end date" min={startText || undefined} />
                </>
              )}
              <View style={s.btnRow}>
                <TouchableOpacity style={s.secondary} onPress={closeForm} disabled={saving}><Text style={s.secondaryTxt}>Cancel</Text></TouchableOpacity>
                <TouchableOpacity style={[s.primary, { flex: 1 }, saving && { opacity: 0.6 }]} onPress={submit} disabled={saving}>
                  {saving ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.primaryTxt}>{editing ? 'Save' : 'Publish'}</Text>}
                </TouchableOpacity>
              </View>
            </View>
          )}

          {blockedCount > 0 && !formOpen ? (
            <TouchableOpacity style={s.secondary} onPress={() => unblockAllUsers().catch((e) => Alert.alert('Error', e?.message))}>
              <Text style={s.secondaryTxt}>Unblock all blocked users ({blockedCount})</Text>
            </TouchableOpacity>
          ) : null}

          {expired.length > 0 && !formOpen ? (
            <TouchableOpacity style={s.secondary} onPress={deleteExpired}>
              <Text style={s.secondaryTxt}>Delete expired posters ({expired.length})</Text>
            </TouchableOpacity>
          ) : null}

          {loading ? <ActivityIndicator style={{ marginTop: 30 }} color={COLORS.primary} /> : visible.length === 0 && !formOpen ? (
            <View style={s.empty}><Text style={s.emptyTxt}>No posters yet. Tap New to add one.</Text></View>
          ) : visible.map((p) => {
            const mine = p.createdBy === me;
            const phase = posterPhase(p, getServerNow());
            const over = phase === 'expired';
            const label = over ? 'Expired' : p.status === 'published' && phase === 'scheduled' ? 'Scheduled' : statusLabel(p.status);
            return (
              <View key={p.id} style={s.item}>
                <Image source={{ uri: p.imageUrl }} style={s.thumb} resizeMode="contain" />
                <View style={s.itemBody}>
                  <Text style={s.itemCaption} numberOfLines={2}>{p.caption || 'No caption'}</Text>
                  {(p.startAt || p.endAt) ? <Text style={s.note}>{p.startAt ? `From ${formatDateInput(p.startAt)} ` : ''}{p.endAt ? `Until ${formatDateInput(p.endAt)}` : ''}</Text> : null}
                  <Text style={[s.badge, p.status === 'published' && phase === 'live' && s.badgeOk, (p.status === 'rejected' || over) && s.badgeBad]}>{label}{!mine && isAdmin ? '  •  by another user' : ''}</Text>
                  {isAdmin && reports[p.id] ? <Text style={[s.badge, s.badgeBad]}>{reportSummary(reports[p.id])}</Text> : null}
                  <View style={s.actions}>
                    {!over && isAdmin && p.status === 'rejected' && <TouchableOpacity onPress={() => setNewsPostStatus(p.id, 'published').catch((e) => Alert.alert('Error', e?.message))}><Text style={s.actOk}>Restore</Text></TouchableOpacity>}
                    {!over && isAdmin && p.status !== 'rejected' && <TouchableOpacity onPress={() => setNewsPostStatus(p.id, 'rejected').catch((e) => Alert.alert('Error', e?.message))}><Text style={s.actBad}>Hide</Text></TouchableOpacity>}
                    {!over && mine && p.status !== 'rejected' && <TouchableOpacity onPress={() => startEdit(p)}><Text style={s.act}>Edit</Text></TouchableOpacity>}
                    {(mine || isAdmin) && <TouchableOpacity onPress={() => confirmDelete(p)}><Text style={s.actBad}>Delete</Text></TouchableOpacity>}
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>
      </KeyboardAvoidingView>

    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingBottom: 60, gap: SPACING.md },
  form: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: SPACING.sm },
  formTitle: { ...TYPE.h2, color: COLORS.text },
  note: { ...TYPE.body, fontSize: 12, color: COLORS.textSecondary },
  picker: { height: 260, borderRadius: RADIUS.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.border, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  pickerImg: { width: '100%', height: '100%' },
  pickerTxt: { ...TYPE.body, color: COLORS.textSecondary, fontWeight: '600' },
  input: { backgroundColor: COLORS.background, color: COLORS.text, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, minHeight: 48, ...TYPE.body },
  btnRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xs },
  primary: { backgroundColor: COLORS.primary, paddingVertical: 13, paddingHorizontal: 18, borderRadius: RADIUS.md, alignItems: 'center' },
  primaryTxt: { ...TYPE.button, fontSize: 14, color: COLORS.onPrimary },
  secondary: { paddingVertical: 13, paddingHorizontal: 18, borderRadius: RADIUS.md, alignItems: 'center', backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border },
  secondaryTxt: { ...TYPE.button, fontSize: 14, color: COLORS.text },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyTxt: { ...TYPE.body, color: COLORS.textSecondary },
  item: { flexDirection: 'row', gap: SPACING.md, backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.sm, borderWidth: 1, borderColor: COLORS.borderSoft },
  thumb: { width: 96, height: 120, borderRadius: RADIUS.md, backgroundColor: '#000' },
  itemBody: { flex: 1, justifyContent: 'space-between' },
  itemCaption: { ...TYPE.body, color: COLORS.text, fontSize: 13 },
  badge: { ...TYPE.caption, color: COLORS.yellow, marginTop: 4 },
  badgeOk: { color: COLORS.primary },
  badgeBad: { color: COLORS.red },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md, marginTop: SPACING.sm },
  act: { ...TYPE.body, fontSize: 13, fontWeight: '700', color: COLORS.blue },
  actOk: { ...TYPE.body, fontSize: 13, fontWeight: '700', color: COLORS.primary },
  actBad: { ...TYPE.body, fontSize: 13, fontWeight: '700', color: COLORS.red },
});
