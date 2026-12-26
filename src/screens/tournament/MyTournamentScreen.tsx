import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  FlatList, ActivityIndicator,
} from 'react-native';
import { findMyCaptainTeam } from '../../utils/captainSquadApi';
import { getMyTournaments, getParticipatingTournaments, getCurrentUser, getTournamentDisplayStatus } from '../../utils/firebase';
import { Tournament } from '../../types/cricket';
import { COLORS, RADIUS, SPACING, TYPE, SHADOW } from '../../constants/theme';
import Header from '../../components/Header';
import EmptyState from '../../components/EmptyState';
import AppIcon from '../../components/AppIcon';
import Badge from '../../components/Badge';

export default function MyTournamentScreen({ navigation }: any) {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [segment, setSegment] = useState<'created' | 'participating'>('created');

    useEffect(() => {
    const unsub = navigation.addListener('focus', async () => {
      setLoading(true);
      try {
        const [mine, joined] = await Promise.all([getMyTournaments(), getParticipatingTournaments().catch(() => [])]);
        // One entry per tournament id. A tournament I joined as a player keeps my team details.
        const byId = new Map<string, any>();
        [...mine, ...joined].forEach((t: any) => { byId.set(t.id, { ...(byId.get(t.id) ?? {}), ...t }); });
        setTournaments(Array.from(byId.values()));
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    });
    return unsub;
  }, [navigation]);

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const myUid = getCurrentUser()?.uid;
  // A tournament you organise always counts as "Created", even if you also
  // play in it. "Participating" = ones you joined (e.g. as a captain).
  const created = tournaments.filter((t: any) => t.createdBy === myUid);
  const participating = tournaments.filter((t: any) => t.createdBy !== myUid);
  const shown = segment === 'created' ? created : participating;

  return (
    <View style={styles.container}>
      <Header
        title="My Tournaments"
        onBack={() => navigation.goBack()}
        rightText="New"
        onRight={() => navigation.navigate('CreateTournament')}
      />
      {/* Soft colour blobs behind the list — same plain tinted-View technique
          used across the app, non-interactive and purely decorative. Starts
          below the header's own opaque background so it never overlaps the
          title. */}
      <View style={styles.segmentRow}>
        {([['created', 'Created', created.length], ['participating', 'Participating', participating.length]] as const).map(([key, label, n]) => (
          <TouchableOpacity key={key} style={[styles.segment, segment === key && styles.segmentActive]} onPress={() => setSegment(key)}>
            <Text style={[styles.segmentTxt, segment === key && styles.segmentTxtActive]}>{label} ({n})</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.actionRow}>
        <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('CreateTournament')}>
          <Text style={styles.actionTxt}>➕  Create tournament</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('JoinAsCaptain')}>
          <Text style={styles.actionTxt}>✉️  Join with invite code</Text>
        </TouchableOpacity>
      </View>
      {shown.length > 0 && (
        <View pointerEvents="none" style={styles.heroBlobWrap}>
          <View style={[styles.heroBlob, { backgroundColor: COLORS.blue, top: -30, left: -30 }]} />
          <View style={[styles.heroBlob, { backgroundColor: COLORS.teal, top: -10, right: -50 }]} />
        </View>
      )}
      {shown.length === 0 ? (
        segment === 'created' ? (
          <EmptyState
            icon="🏆"
            title="No tournaments created"
            subtitle="Create your first tournament"
            btnText="Create Tournament"
            onBtn={() => navigation.navigate('CreateTournament')}
          />
        ) : (
          <EmptyState
            icon="✉️"
            title="Not participating yet"
            subtitle="You appear here when an organiser or captain adds your registered mobile number to a team, or when you join with a captain invite code"
            btnText="Join with invite code"
            onBtn={() => navigation.navigate('JoinAsCaptain')}
          />
        )
      ) : (
        <FlatList
          data={shown}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const displayStatus = getTournamentDisplayStatus(item);
            return (
            <TouchableOpacity
              style={[styles.card, { borderLeftColor: displayStatus === 'live' ? COLORS.live : displayStatus === 'completed' ? COLORS.success : COLORS.info }]}
              onPress={() => navigation.navigate('TournamentDetail', { tournamentId: item.id })}
              activeOpacity={0.85}>
              <View pointerEvents="none" style={styles.cardEdge} />
              <View style={styles.cardHeader}>
                <Text style={styles.cardName}>{item.name}</Text>
                <Badge
                  label={displayStatus === 'live' ? 'LIVE' : displayStatus === 'completed' ? 'Done' : displayStatus === 'cancelled' ? 'Cancelled' : 'Upcoming'}
                  tone={displayStatus === 'live' ? 'live' : displayStatus === 'completed' ? 'success' : displayStatus === 'cancelled' ? 'error' : 'info'}
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                    <AppIcon emoji="🏢" size={13} color={COLORS.textSecondary} />
                    <Text style={[styles.cardSub, { marginBottom: 0 }]}>Organiser: {item.organisationName}</Text>
              </View>
                    {(item as any).myTeamName ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <AppIcon emoji="👕" size={13} color={COLORS.textSecondary} />
                  <Text style={[styles.cardSub, { marginBottom: 0 }]}>Your team: {(item as any).myTeamName}</Text>
                </View>
              ) : null}
              {(item as any).captainName ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <AppIcon emoji="©️" size={13} color={COLORS.textSecondary} />
                  <Text style={[styles.cardSub, { marginBottom: 0 }]}>Captain: {(item as any).captainName}</Text>
                </View>
              ) : null}
              {item.venue ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                <AppIcon emoji="📍" size={13} color={COLORS.textSecondary} />
                <Text style={[styles.cardSub, { marginBottom: 0 }]}>{item.venue}</Text>
              </View>
              ) : null}
              {findMyCaptainTeam(item) ? (
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => navigation.navigate('CaptainSquad', { tournamentId: item.id, teamId: findMyCaptainTeam(item)!.teamId })}>
                  <Text style={styles.actionTxt}>👥  Manage squad — {findMyCaptainTeam(item)!.teamName}</Text>
                </TouchableOpacity>
              ) : null}
              <View style={styles.cardFooter}>
                <Text style={styles.cardInfo}>
                  {item.teams?.length ?? 0} Teams • {item.matches?.length ?? 0} Matches
                </Text>
                <Text style={styles.cardFormat}>{item.format ?? '20 Overs'}</Text>
              </View>
            </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  // Starts at ~ the header's own height (paddingTop 50 + paddingBottom +
  // title line) so the blobs never draw over the header's title/back button.
  heroBlobWrap: { position: 'absolute', top: 195, left: 0, right: 0, height: 140, overflow: 'hidden' },
  heroBlob: { position: 'absolute', width: 150, height: 150, borderRadius: 75, opacity: 0.12 },
  segmentRow: { flexDirection: 'row', marginHorizontal: SPACING.lg, marginTop: SPACING.md, backgroundColor: COLORS.card2, borderRadius: RADIUS.round, padding: 3, borderWidth: 1, borderColor: COLORS.border },
  segment: { flex: 1, paddingVertical: 9, borderRadius: RADIUS.round, alignItems: 'center' },
  segmentActive: { backgroundColor: COLORS.primary },
  segmentTxt: { ...TYPE.body, fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  segmentTxtActive: { color: COLORS.onPrimary, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: SPACING.sm, marginHorizontal: SPACING.lg, marginTop: SPACING.sm },
  actionBtn: { flex: 1, paddingVertical: 10, paddingHorizontal: 6, borderRadius: RADIUS.md, alignItems: 'center', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  actionTxt: { ...TYPE.body, fontSize: 12, fontWeight: '700', color: COLORS.text },
  list: { padding: SPACING.lg, gap: 12 },
  card: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: SPACING.md, borderWidth: 1, borderColor: COLORS.borderSoft,
    // Status-coloured stripe; the colour itself is set inline from the
    // already-computed displayStatus.
    borderLeftWidth: 3,
    overflow: 'hidden',
    ...SHADOW.md,
  },
  cardEdge: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: COLORS.edgeHighlight },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.sm },
  cardName: { ...TYPE.h2, color: COLORS.text, flex: 1 },
  // Kept because the stylesheet keys are still referenced elsewhere in the
  // file's history; harmless and cheap to retain.
  badge: { backgroundColor: COLORS.card2, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.round },
  liveBadge: { backgroundColor: COLORS.live + '33' },
  doneBadge: { backgroundColor: COLORS.success + '33' },
  badgeText: { ...TYPE.label, fontSize: 10, color: COLORS.text },
  cardSub: { ...TYPE.body, color: COLORS.textSecondary, marginBottom: 4 },
  cardFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: SPACING.sm, paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.borderSoft,
  },
  cardInfo: { ...TYPE.caption, color: COLORS.textSecondary },
  cardFormat: { ...TYPE.label, fontSize: 10, color: COLORS.primary, backgroundColor: COLORS.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.round, overflow: 'hidden' },
});