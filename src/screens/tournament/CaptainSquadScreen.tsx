import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { MAX_SQUAD_SIZE } from '../../utils/captainSquad';
import {
  FoundPlayer, MySquad, lookupRegisteredPlayer, loadMySquad, addPlayerToSquad, removePlayerFromSquad, finalizeSquad,
} from '../../utils/captainSquadApi';

// Captain's squad screen: add registered players one at a time by mobile number,
// save an incomplete squad, come back later, remove before the squad is locked.
export default function CaptainSquadScreen({ route, navigation }: any) {
  const { tournamentId, teamId } = route.params;
  const [squad, setSquad] = useState<MySquad | null>(null);
  const [isCaptain, setIsCaptain] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mobile, setMobile] = useState('');
  const [found, setFound] = useState<FoundPlayer | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<string | undefined>();
  const [activeTeamId, setActiveTeamId] = useState<string>(teamId);

  const reload = useCallback(async () => {
    const r = await loadMySquad(tournamentId, activeTeamId);
    setSquad(r.squad); setIsCaptain(r.isCaptain); setReason(r.reason);
    if (r.squad) setActiveTeamId(r.squad.teamId); // the team found through my invite, if the id passed in was stale
    setLoading(false);
  }, [tournamentId, activeTeamId]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const editable = isCaptain && !!squad && !squad.locked && !squad.finalized;

  const search = async () => {
    setFound(null); setNotFound(false); setBusy(true);
    try {
      const p = await lookupRegisteredPlayer(mobile);
      if (p) setFound(p); else setNotFound(true);
    } catch (e: any) { Alert.alert('Search', e?.message ?? 'Could not search.'); }
    finally { setBusy(false); }
  };

  const confirmAdd = async () => {
    if (!found) return;
    setBusy(true);
    try {
      await addPlayerToSquad(tournamentId, activeTeamId, found);
      setFound(null); setMobile('');
      await reload();
    } catch (e: any) { Alert.alert('Could not add player', e?.message ?? 'Please try again.'); }
    finally { setBusy(false); }
  };

  const remove = (id: number | string, name: string) =>
    Alert.alert('Remove player', `Remove ${name} from the squad?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try { await removePlayerFromSquad(tournamentId, activeTeamId, id); await reload(); }
        catch (e: any) { Alert.alert('Could not remove', e?.message ?? 'Please try again.'); }
      } },
    ]);

  const finalize = () =>
    Alert.alert('Finalize squad', 'After this you cannot add or remove players. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Finalize', onPress: async () => {
        try { await finalizeSquad(tournamentId, activeTeamId); await reload(); }
        catch (e: any) { Alert.alert('Could not finalize', e?.message ?? 'Please try again.'); }
      } },
    ]);

  if (loading) return <View style={s.center}><ActivityIndicator color={COLORS.primary} /></View>;
  if (!squad) {
    const msg = reason === 'no-tournament' ? 'This tournament no longer exists. The organiser may have deleted it.'
      : reason === 'error' ? 'Could not load your team. Check your internet and try again.'
      : 'We could not find your team in this tournament. If the organiser removed it, ask for a new invite.';
    return (
      <View style={s.center}>
        <Text style={[s.note, { textAlign: 'center', paddingHorizontal: 24 }]}>{msg}</Text>
        {reason === 'error' && <TouchableOpacity style={{ marginTop: 16 }} onPress={() => { setLoading(true); reload(); }}><Text style={{ ...TYPE.bodyStrong, color: COLORS.primary }}>Try again</Text></TouchableOpacity>}
      </View>
    );
  }

  return (
    <View style={s.container}>
      <Header title="Manage Squad" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.h}>{squad.teamName}</Text>
        <Text style={s.note}>{squad.tournamentName} • {squad.players.length}/{MAX_SQUAD_SIZE} players</Text>
        {!isCaptain && <Text style={s.warn}>Only the captain of this team can change the squad.</Text>}
        {isCaptain && squad.locked && <Text style={s.warn}>The organizer has locked the squads.</Text>}
        {isCaptain && squad.finalized && <Text style={s.warn}>Squad finalized.</Text>}

        {editable && (
          <View style={s.card}>
            <Text style={s.label}>Add player by mobile number</Text>
            <TextInput style={s.input} placeholder="10-digit mobile number" placeholderTextColor={COLORS.textMuted}
              value={mobile} onChangeText={(v) => { setMobile(v); setFound(null); setNotFound(false); }} keyboardType="phone-pad" maxLength={14} />
            <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} onPress={search} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTxt}>Search</Text>}
            </TouchableOpacity>
            {notFound && <Text style={s.warn}>No registered player has this number. Ask them to register in Cric Scores first.</Text>}
            {found && (
              <View style={s.found}>
                <Text style={s.name}>{found.name}</Text>
                <Text style={s.note}>{found.maskedMobile}</Text>
                <TouchableOpacity style={s.btn} onPress={confirmAdd} disabled={busy}><Text style={s.btnTxt}>Confirm & add to squad</Text></TouchableOpacity>
              </View>
            )}
          </View>
        )}

        <Text style={s.label}>Squad</Text>
        {squad.players.length === 0 ? <Text style={s.note}>No players yet. You can save and come back later.</Text> :
          squad.players.map((p: any) => (
            <View key={String(p.id)} style={s.row}>
              <Text style={s.name}>{p.name}</Text>
              {editable && <TouchableOpacity onPress={() => remove(p.id, p.name)}><Text style={s.remove}>Remove</Text></TouchableOpacity>}
            </View>
          ))}

        {editable && squad.players.length > 0 && (
          <TouchableOpacity style={[s.btn, { backgroundColor: COLORS.card2, marginTop: SPACING.lg }]} onPress={finalize}>
            <Text style={s.btnTxt}>Finalize squad</Text>
          </TouchableOpacity>
        )}
        <Text style={s.note}>Your changes are saved as you go.</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
  content: { padding: SPACING.lg, gap: 10 },
  h: { ...TYPE.h2, color: COLORS.text },
  note: { ...TYPE.caption, color: COLORS.textSecondary },
  warn: { ...TYPE.caption, color: COLORS.warning },
  label: { ...TYPE.label, color: COLORS.textSecondary, marginTop: SPACING.md },
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 10 },
  input: { backgroundColor: COLORS.card2, color: COLORS.text, padding: 12, borderRadius: RADIUS.md, fontSize: 16 },
  btn: { backgroundColor: COLORS.primary, height: 48, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  btnTxt: { ...TYPE.button, color: COLORS.onPrimary },
  found: { backgroundColor: COLORS.card2, borderRadius: RADIUS.md, padding: SPACING.md, gap: 6 },
  name: { ...TYPE.bodyStrong, color: COLORS.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.card, padding: 12, borderRadius: RADIUS.md },
  remove: { ...TYPE.label, color: COLORS.red },
});
