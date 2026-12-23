import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { subscribeToTournament, getCurrentUser } from '../../utils/firebase';
import { lookupSquadPlayers, saveCaptainSquad } from '../../utils/captainSquadApi';
import { MAX_SQUAD, Lookup, SquadEntry, AddResult, addMany, canEditSquad, maskPhone, normalisePhone, parsePhoneList } from '../../utils/captainSquad';

const REASON: Record<AddResult, string> = {
  ADDED: 'Added', ALREADY_ADDED: 'Already in the squad', DUPLICATE_IN_LIST: 'Listed twice, added once',
  NOT_REGISTERED: 'Not registered. Ask the player to sign up with this number', INVALID: 'Not a valid mobile number',
  FULL: `Squad is full (${MAX_SQUAD} players)`,
};

// My Tournaments -> Tournament -> Assigned Team -> Manage Squad. The registered mobile number
// is the player ID. Only registered players can be added; no account is created for an unknown number.
export default function CaptainSquadScreen({ route, navigation }: any) {
  const { tournamentId, teamId } = route.params ?? {};
  const [tournament, setTournament] = useState<any>(null);
  const [squad, setSquad] = useState<SquadEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [phone, setPhone] = useState('');
  const [bulk, setBulk] = useState('');
  const [report, setReport] = useState<Array<{ phone: string; result: AddResult }>>([]);
  const [single, setSingle] = useState<Lookup | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!tournamentId) return;
    return subscribeToTournament(tournamentId, (t: any) => {
      setTournament(t);
      if (!loaded) {
        const team = (t?.teams ?? []).find((x: any) => x.teamId === teamId);
        setSquad((team?.players ?? []) as SquadEntry[]);
        setLoaded(true);
      }
    });
  }, [tournamentId, teamId]);

  const gate = tournament ? canEditSquad(tournament, getCurrentUser()?.uid, teamId) : { allowed: false, reason: '' };
  const team = (tournament?.teams ?? []).find((x: any) => x.teamId === teamId);

  const searchOne = async () => {
    setBusy(true);
    try { setSingle((await lookupSquadPlayers(tournamentId, teamId, [phone]))[0] ?? null); }
    catch (e: any) { Alert.alert('Search', e?.message ?? 'Could not search'); }
    finally { setBusy(false); }
  };

  const addOne = () => {
    if (!single || single.status !== 'FOUND') return;
    const { squad: next, report: r } = addMany(squad, [single]);
    setSquad(next);
    if (r[0]?.result !== 'ADDED') Alert.alert('Not added', REASON[r[0]?.result] ?? 'Could not add');
    setSingle(null); setPhone('');
  };

  const searchMany = async () => {
    const phones = parsePhoneList(bulk);
    if (phones.length === 0) { Alert.alert('Add Multiple', 'Enter one phone number per line.'); return; }
    if (phones.length > 30) { Alert.alert('Add Multiple', 'Add up to 30 numbers at a time.'); return; }
    setBusy(true);
    try {
      const valid = phones.filter((p) => normalisePhone(p));
      const found = valid.length ? await lookupSquadPlayers(tournamentId, teamId, valid) : [];
      const invalid: Lookup[] = phones.filter((p) => !normalisePhone(p)).map((raw) => ({ status: 'INVALID' as const, raw }));
      const { squad: next, report: r } = addMany(squad, [...found, ...invalid]);
      setSquad(next); setReport(r); setBulk('');
    } catch (e: any) { Alert.alert('Add Multiple', e?.message ?? 'Could not search'); }
    finally { setBusy(false); }
  };

  const save = async (final: boolean) => {
    if (!gate.allowed) { Alert.alert('Not allowed', gate.reason); return; }
    if (final && squad.length < 1) { Alert.alert('Squad', 'Add at least one player before you submit.'); return; }
    setBusy(true);
    try {
      await saveCaptainSquad(tournamentId, teamId, squad.map((p) => p.globalPlayerId), final);
      Alert.alert(final ? 'Squad submitted' : 'Saved as draft', final ? 'Your squad is with the organiser.' : 'You can come back and finish the squad later.');
      if (final) navigation.goBack();
    } catch (e: any) { Alert.alert('Could not save', e?.message ?? 'Please try again.'); }
    finally { setBusy(false); }
  };

  if (!tournament || !team) {
    return (
      <View style={s.container}>
        <Header title="Manage Squad" onBack={() => navigation.goBack()} />
        {!tournament ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} /> : <Text style={s.note}>This team was not found in the tournament.</Text>}
      </View>
    );
  }

  return (
    <View style={s.container}>
      <Header title="Manage Squad" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>{team.teamName}</Text>
        <Text style={s.note}>{squad.length} of {MAX_SQUAD} players</Text>
        {!gate.allowed && <Text style={[s.note, { color: COLORS.red }]}>{gate.reason}. You can view the squad.</Text>}

        <Text style={s.h}>Squad</Text>
        {squad.length === 0 ? <Text style={s.note}>No players yet.</Text> : squad.map((p) => (
          <View key={p.id} style={s.row}>
            <View style={{ flex: 1 }}><Text style={s.name}>{p.name}</Text><Text style={s.note}>{p.phoneNumber ? maskPhone(p.phoneNumber) : 'Registered player'}</Text></View>
            {gate.allowed && <TouchableOpacity onPress={() => setSquad((x) => x.filter((q) => q.id !== p.id))}><Text style={s.remove}>Remove</Text></TouchableOpacity>}
          </View>
        ))}

        {gate.allowed && (
          <>
            <Text style={s.h}>Add Individual</Text>
            <View style={s.inline}>
              <TextInput style={[s.input, { flex: 1 }]} placeholder="Registered mobile number" placeholderTextColor={COLORS.textMuted}
                keyboardType="phone-pad" value={phone} onChangeText={(v) => { setPhone(v); setSingle(null); }} maxLength={18} />
              <TouchableOpacity style={[s.btn, (busy || !normalisePhone(phone)) && { opacity: 0.5 }]} onPress={searchOne} disabled={busy || !normalisePhone(phone)}><Text style={s.btnTxt}>Search</Text></TouchableOpacity>
            </View>
            {single?.status === 'FOUND' && (
              <View style={s.row}>
                <View style={{ flex: 1 }}><Text style={s.name}>{single.name}</Text><Text style={s.note}>{maskPhone(single.phone)}</Text></View>
                <TouchableOpacity style={s.btn} onPress={addOne}><Text style={s.btnTxt}>Add</Text></TouchableOpacity>
              </View>
            )}
            {single && single.status !== 'FOUND' && <Text style={[s.note, { color: COLORS.red }]}>{REASON[single.status as AddResult]}</Text>}

            <Text style={s.h}>Add Multiple</Text>
            <Text style={s.note}>One number per line, or separate with commas.</Text>
            <TextInput style={[s.input, { minHeight: 90, textAlignVertical: 'top' }]} multiline placeholder={'9876543210\n9123456789'} placeholderTextColor={COLORS.textMuted} value={bulk} onChangeText={setBulk} />
            <TouchableOpacity style={[s.btn, { alignSelf: 'flex-start' }, (busy || !bulk.trim()) && { opacity: 0.5 }]} onPress={searchMany} disabled={busy || !bulk.trim()}><Text style={s.btnTxt}>Check and add</Text></TouchableOpacity>
            {report.map((r, i) => <Text key={i} style={s.note}>{maskPhone(normalisePhone(r.phone) ?? r.phone)} — {REASON[r.result]}</Text>)}

            <View style={s.inline}>
              <TouchableOpacity style={[s.btnGhost, { flex: 1 }]} onPress={() => save(false)} disabled={busy}><Text style={s.btnTxt}>Save & add later</Text></TouchableOpacity>
              <TouchableOpacity style={[s.btn, { flex: 1 }, busy && { opacity: 0.6 }]} onPress={() => save(true)} disabled={busy}><Text style={s.btnTxt}>{busy ? 'Saving…' : 'Submit squad'}</Text></TouchableOpacity>
            </View>
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.sm },
  title: { ...TYPE.h2, color: COLORS.text },
  h: { ...TYPE.title, color: COLORS.primary, marginTop: SPACING.md },
  note: { ...TYPE.body, fontSize: 12, color: COLORS.textSecondary },
  name: { ...TYPE.title, fontSize: 14, color: COLORS.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  remove: { ...TYPE.body, fontWeight: '700', color: COLORS.red },
  inline: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center' },
  input: { backgroundColor: COLORS.card, color: COLORS.text, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, ...TYPE.body },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 12, paddingHorizontal: 16, borderRadius: RADIUS.md, alignItems: 'center' },
  btnGhost: { backgroundColor: COLORS.card2, paddingVertical: 12, paddingHorizontal: 16, borderRadius: RADIUS.md, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  btnTxt: { ...TYPE.button, fontSize: 14, color: COLORS.onPrimary },
});
