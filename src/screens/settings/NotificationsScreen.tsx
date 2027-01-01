import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import Header from '../../components/Header';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import { getCurrentUser, subscribeToNotices, markNoticeRead } from '../../utils/firebase';
import { ScorerNotice } from '../../utils/scorerNotice';
import { openNotice } from '../../utils/openNotice';

export default function NotificationsScreen({ navigation }: any) {
  const [notices, setNotices] = useState<ScorerNotice[]>([]);
  const uid = getCurrentUser()?.uid;

  useEffect(() => (uid ? subscribeToNotices(uid, setNotices) : undefined), [uid]);

  const open = (n: ScorerNotice) => {
    markNoticeRead(uid!, n.id).catch(() => {});
    openNotice(n, uid!, (screen, params) => navigation.navigate(screen, params));
  };

  return (
    <View style={s.container}>
      <Header title="Notifications" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content}>
        {notices.length === 0 ? <Text style={s.empty}>No notifications yet.</Text> : notices.map((n) => (
          <TouchableOpacity key={n.id} style={[s.item, !n.read && s.unread]} onPress={() => open(n)}>
            <Text style={s.title}>You're the scorer</Text>
            <Text style={s.body}>{n.title}</Text>
            <Text style={s.time}>{new Date(n.createdAt).toLocaleString('en-IN')}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.sm },
  item: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.borderSoft },
  unread: { borderColor: COLORS.primary },
  title: { ...TYPE.bodyStrong, color: COLORS.text },
  body: { ...TYPE.body, color: COLORS.text },
  time: { ...TYPE.caption, color: COLORS.textSecondary },
  empty: { ...TYPE.body, color: COLORS.textSecondary, textAlign: 'center', marginTop: 40 },
});
