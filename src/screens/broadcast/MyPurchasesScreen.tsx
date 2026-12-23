import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Modal, TextInput, Alert } from 'react-native';
import database from '@react-native-firebase/database';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { getCurrentUser, isCurrentUserAdmin } from '../../utils/firebase';
import {
  formatRupees, remainingText, PAYMENT_STATUS_TEXT, ENTITLEMENT_STATUS_TEXT, REFUND_REASONS, reviewBroadcastRefund,
} from '../../utils/broadcast';

const dateText = (ms?: number) => (ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');

export default function MyPurchasesScreen({ navigation }: any) {
  const uid = getCurrentUser()?.uid;
  const [ents, setEnts] = useState<any[]>([]);
  const [rows, setRows] = useState<any[] | null>(null);
  const [offset, setOffset] = useState(0); // server clock minus phone clock
  const [isOwner, setIsOwner] = useState(false);
  const [toReview, setToReview] = useState<any[]>([]);
  const [rejecting, setRejecting] = useState<any | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!uid) return;
    const off = database().ref('.info/serverTimeOffset');
    const onOff = (snap: any) => setOffset(Number(snap.val()) || 0);
    off.on('value', onOff);
    const eRef = database().ref(`entitlements/${uid}`);
    const onEnt = (snap: any) => setEnts(Object.values(snap.val() ?? {}));
    eRef.on('value', onEnt);
    const pRef = database().ref(`paymentsByUser/${uid}`);
    const onPay = async (snap: any) => {
      const ids = Object.keys(snap.val() ?? {});
      const list = await Promise.all(ids.map(async (id) => {
        const [p, inv] = await Promise.all([database().ref(`payments/${id}`).once('value'), database().ref(`invoices/${id}`).once('value')]);
        return p.val() ? { id, ...p.val(), invoice: inv.val() } : null;
      }));
      setRows(list.filter(Boolean).sort((a: any, b: any) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)));
    };
    pRef.on('value', onPay, () => setRows([]));
    return () => { off.off('value', onOff); eRef.off('value', onEnt); pRef.off('value', onPay); };
  }, [uid]);

  // The owner sees refund requests waiting for a decision.
  useEffect(() => {
    isCurrentUserAdmin().then((ok) => {
      setIsOwner(ok);
      if (!ok) return;
      database().ref('refunds').on('value', (snap: any) => {
        const all = Object.entries(snap.val() ?? {}).map(([id, v]: any) => ({ id, ...v }));
        setToReview(all.filter((r) => r.status === 'REQUESTED' || r.status === 'UNDER_REVIEW').sort((a, b) => a.createdAtMs - b.createdAtMs));
      });
    });
  }, []);

  const serverNow = Date.now() + offset;
  const live = ents.filter((e) => e.status === 'ACTIVE' && !e.revoked);
  const time = live.filter((e) => e.type === 'TIME' && e.expiresAtMs > serverNow).sort((a, b) => b.expiresAtMs - a.expiresAtMs)[0];
  const oneMatch = live.filter((e) => e.type === 'ONE_MATCH');

  const decide = async (r: any, decision: 'APPROVE' | 'REJECT', note?: string) => {
    setBusy(true);
    try {
      const out: any = await reviewBroadcastRefund(r.id, decision, undefined, note);
      Alert.alert(decision === 'APPROVE' ? 'Sent to Razorpay' : 'Request rejected', decision === 'APPROVE' ? 'The refund is processing. The status updates when Razorpay confirms.' : 'The customer will see the reason.');
      void out;
    } catch (e: any) { Alert.alert('Could not complete', e?.message ?? 'Try again.'); }
    finally { setBusy(false); setRejecting(null); setRejectNote(''); }
  };

  return (
    <View style={s.container}>
      <Header title="My Purchases" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.h}>Active plan</Text>
        {!time && oneMatch.length === 0 ? (
          <View style={s.card}>
            <Text style={s.name}>No active plan</Text>
            <Text style={s.note}>The free graphics preview is always available. Buy a plan to unlock your production overlay link.</Text>
            <TouchableOpacity style={s.btn} onPress={() => navigation.navigate('BroadcastPlans')}><Text style={s.btnTxt}>View Plans & Unlock</Text></TouchableOpacity>
          </View>
        ) : (
          <>
            {time && (
              <View style={s.card}>
                <Text style={s.name}>{(time.planId || '').replace('ONE_', 'One ').replace('_', ' ').toLowerCase().replace(/\b\w/g, (c: string) => c.toUpperCase())} plan</Text>
                <Text style={s.note}>Valid until {dateText(time.expiresAtMs)}</Text>
                <Text style={s.ok}>{remainingText(time.expiresAtMs, serverNow)} — all your matches</Text>
              </View>
            )}
            {oneMatch.map((e) => (
              <View key={e.id} style={s.card}>
                <Text style={s.name}>One Match plan</Text>
                <Text style={s.note}>Match {e.matchId}. It ends when that match is finalised.</Text>
              </View>
            ))}
          </>
        )}

        <Text style={s.h}>Purchase history</Text>
        {rows === null ? <ActivityIndicator color={COLORS.primary} /> : rows.length === 0 ? <Text style={s.note}>No purchases yet.</Text> : rows.map((p) => {
          const ent = ents.find((e) => e.id === p.entitlementId);
          return (
            <TouchableOpacity key={p.id} style={s.card} onPress={() => navigation.navigate('PaymentDetail', { internalId: p.id })} activeOpacity={0.85}>
              <View style={s.rowBetween}>
                <Text style={s.name}>{p.priceSnapshot?.planName}</Text>
                <Text style={s.price}>{formatRupees(p.priceSnapshot?.totalPaise ?? 0)}</Text>
              </View>
              <Text style={s.note}>{dateText(p.activatedAtMs ?? p.createdAtMs)}{p.testMode ? ' • TEST PAYMENT' : ''}</Text>
              <Text style={s.note}>Payment: {PAYMENT_STATUS_TEXT[p.status] ?? p.status}{ent ? ` • Plan: ${ENTITLEMENT_STATUS_TEXT(ent, serverNow)}` : ''}</Text>
              {p.invoice?.number ? <Text style={s.note}>Receipt {p.invoice.number}</Text> : null}
            </TouchableOpacity>
          );
        })}

        {isOwner && (
          <>
            <Text style={s.h}>Refund requests to review</Text>
            {toReview.length === 0 ? <Text style={s.note}>Nothing waiting.</Text> : toReview.map((r) => (
              <View key={r.id} style={s.card}>
                <Text style={s.name}>{REFUND_REASONS.find((x) => x.id === r.reason)?.label ?? r.reason}</Text>
                <Text style={s.note}>Requested {dateText(r.createdAtMs)} • Refundable {formatRupees(r.refundablePaise ?? 0)} of {formatRupees(r.originalPaise ?? 0)}</Text>
                <Text style={s.note}>Check: {r.eligibility}{r.notes ? ` • "${r.notes}"` : ''}</Text>
                <View style={s.rowBetween}>
                  <TouchableOpacity style={[s.btn, { flex: 1 }]} disabled={busy} onPress={() => Alert.alert('Approve refund?', `Send ${formatRupees(r.refundablePaise ?? 0)} back through Razorpay?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Approve', onPress: () => decide(r, 'APPROVE') }])}>
                    <Text style={s.btnTxt}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.btnGhost, { flex: 1 }]} disabled={busy} onPress={() => setRejecting(r)}><Text style={s.btnTxt}>Reject</Text></TouchableOpacity>
                </View>
              </View>
            ))}
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={!!rejecting} transparent animationType="fade" onRequestClose={() => setRejecting(null)}>
        <View style={s.overlay}><View style={s.sheet}>
          <Text style={s.name}>Why is it rejected?</Text>
          <TextInput style={s.input} placeholder="Short reason the customer will see" placeholderTextColor={COLORS.textMuted} value={rejectNote} onChangeText={setRejectNote} multiline maxLength={300} />
          <View style={s.rowBetween}>
            <TouchableOpacity style={[s.btnGhost, { flex: 1 }]} onPress={() => setRejecting(null)}><Text style={s.btnTxt}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity style={[s.btn, { flex: 1 }]} disabled={!rejectNote.trim() || busy} onPress={() => decide(rejecting, 'REJECT', rejectNote)}><Text style={s.btnTxt}>Reject</Text></TouchableOpacity>
          </View>
        </View></View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.sm },
  h: { ...TYPE.h2, color: COLORS.text, marginTop: SPACING.md },
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 4, borderWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm, marginTop: 4 },
  name: { ...TYPE.title, color: COLORS.text },
  price: { ...TYPE.title, color: COLORS.primaryLight },
  note: { ...TYPE.body, fontSize: 12, color: COLORS.textSecondary },
  ok: { ...TYPE.body, fontSize: 13, fontWeight: '700', color: COLORS.primary },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 12, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm },
  btnGhost: { backgroundColor: COLORS.card2, paddingVertical: 12, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm, borderWidth: 1, borderColor: COLORS.border },
  btnTxt: { ...TYPE.button, fontSize: 14, color: COLORS.onPrimary },
  overlay: { flex: 1, backgroundColor: COLORS.scrim, justifyContent: 'center', padding: SPACING.lg },
  sheet: { backgroundColor: COLORS.surface3, borderRadius: RADIUS.lg, padding: SPACING.lg, gap: SPACING.sm },
  input: { backgroundColor: COLORS.card, color: COLORS.text, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, minHeight: 70, ...TYPE.body },
});
