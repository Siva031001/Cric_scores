import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Modal, TextInput, Alert } from 'react-native';
import database from '@react-native-firebase/database';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import {
  formatRupees, PAYMENT_STATUS_TEXT, ENTITLEMENT_STATUS_TEXT, REFUND_REASONS, REFUND_STATUS_TEXT,
  getBroadcastInvoicePdf, requestBroadcastRefund,
} from '../../utils/broadcast';
import { getCurrentUser } from '../../utils/firebase';

const dateText = (ms?: number) => (ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');

// One purchase: details, receipt (view / share as PDF), refund request and its status.
export default function PaymentDetailScreen({ route, navigation }: any) {
  const { internalId } = route.params ?? {};
  const uid = getCurrentUser()?.uid;
  const [p, setP] = useState<any>(null);
  const [inv, setInv] = useState<any>(null);
  const [ent, setEnt] = useState<any>(null);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [offset, setOffset] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!internalId || !uid) return;
    const pr = database().ref(`payments/${internalId}`);
    const onP = (snap: any) => {
      const v = snap.val(); setP(v);
      if (v?.entitlementId) database().ref(`entitlements/${uid}/${v.entitlementId}`).once('value').then((x: any) => setEnt(x.val()));
    };
    pr.on('value', onP);
    database().ref(`invoices/${internalId}`).once('value').then((x: any) => setInv(x.val())).catch(() => {});
    database().ref('.info/serverTimeOffset').once('value').then((x: any) => setOffset(Number(x.val()) || 0));
    const rr = database().ref(`refundsByUser/${uid}`);
    const onR = async (snap: any) => {
      const list = await Promise.all(Object.keys(snap.val() ?? {}).map(async (id) => ({ id, ...(await database().ref(`refunds/${id}`).once('value')).val() })));
      setRefunds(list.filter((r: any) => r.internalId === internalId).sort((a: any, b: any) => b.createdAtMs - a.createdAtMs));
    };
    rr.on('value', onR);
    return () => { pr.off('value', onP); rr.off('value', onR); };
  }, [internalId, uid]);

  const shareReceipt = async () => {
    setPdfBusy(true);
    try {
      const { base64, fileName } = await getBroadcastInvoicePdf(internalId);
      const ShareSheet = require('react-native-share').default;
      await ShareSheet.open({ url: `data:application/pdf;base64,${base64}`, type: 'application/pdf', filename: fileName, title: 'Cric Scores receipt', failOnCancel: false });
    } catch (e: any) {
      Alert.alert('Could not open the receipt', e?.message ?? 'Please try again.');
    } finally { setPdfBusy(false); }
  };

  const sendRefund = async () => {
    if (!reason) return;
    setSending(true);
    try {
      await requestBroadcastRefund(internalId, reason, notes);
      setAsk(false); setNotes(''); setReason('');
      Alert.alert('Request sent', 'The owner will review it. You can follow the status here.');
    } catch (e: any) {
      Alert.alert('Cannot request a refund', e?.message ?? 'Please try again.');
    } finally { setSending(false); }
  };

  if (!p) return <View style={s.container}><Header title="Payment Details" onBack={() => navigation.goBack()} /><ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} /></View>;

  const serverNow = Date.now() + offset;
  const snap = p.priceSnapshot ?? {};
  const open = refunds.some((r) => ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'].includes(r.status));
  const refunded = p.refundedPaise ?? 0;
  const row = (k: string, v: string) => (<View key={k} style={s.row}><Text style={s.k}>{k}</Text><Text style={s.v} selectable>{v}</Text></View>);

  return (
    <View style={s.container}>
      <Header title="Payment Details" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content}>
        <Text style={[s.status, p.status === 'ACTIVATED' ? { color: COLORS.primary } : p.status === 'FAILED' || p.status === 'REFUNDED' ? { color: COLORS.red } : null]}>
          {PAYMENT_STATUS_TEXT[p.status] ?? p.status}
        </Text>
        <Text style={s.big}>{snap.planName} — {formatRupees(snap.totalPaise ?? 0)}</Text>
        {p.testMode ? <Text style={[s.note, { color: COLORS.yellow }]}>TEST MODE payment. No real money.</Text> : null}

        {row('Plan status', ent ? ENTITLEMENT_STATUS_TEXT(ent, serverNow) : p.status === 'ACTIVATED' ? 'Active' : '-')}
        {p.matchId ? row('Match', p.matchId) : null}
        {row('Paid on', dateText(p.activatedAtMs ?? p.createdAtMs))}
        {ent?.expiresAtMs ? row('Valid until', dateText(ent.expiresAtMs)) : null}
        {row('Amount', `${formatRupees(snap.totalPaise ?? 0)} ${snap.currency ?? 'INR'}`)}
        {snap.taxPaise ? row('Tax included', formatRupees(snap.taxPaise)) : null}
        {row('Order ID', p.orderId ?? '-')}
        {row('Payment ID', p.paymentId ?? '-')}
        {inv?.number ? row('Receipt number', inv.number) : null}
        {refunded > 0 ? row('Refunded', formatRupees(refunded)) : null}

        {inv ? (
          <TouchableOpacity style={s.btn} onPress={shareReceipt} disabled={pdfBusy}>
            {pdfBusy ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.btnTxt}>View / Share Invoice or Receipt (PDF)</Text>}
          </TouchableOpacity>
        ) : p.status === 'ACTIVATED' ? <Text style={s.note}>Your receipt is being prepared.</Text> : null}

        <Text style={s.h}>Refunds</Text>
        {refunds.length === 0 ? <Text style={s.note}>No refund requested.</Text> : refunds.map((r) => (
          <View key={r.id} style={s.card}>
            <Text style={s.v}>{REFUND_REASONS.find((x) => x.id === r.reason)?.label ?? r.reason}</Text>
            <Text style={s.note}>{REFUND_STATUS_TEXT[r.status] ?? r.status}</Text>
            {r.amountPaise ? <Text style={s.note}>Amount: {formatRupees(r.amountPaise)}</Text> : null}
            {r.status === 'REJECTED' && r.reviewNote ? <Text style={s.note}>Reason: {r.reviewNote}</Text> : null}
            <Text style={s.note}>Requested {dateText(r.createdAtMs)}</Text>
          </View>
        ))}
        {(p.status === 'ACTIVATED' || p.status === 'ACTIVATING' || p.status === 'PENDING') && !open && refunded < (p.capturedPaise ?? snap.totalPaise ?? 0) ? (
          <TouchableOpacity style={s.btnGhost} onPress={() => setAsk(true)}><Text style={s.btnTxt}>Request Refund</Text></TouchableOpacity>
        ) : null}
        <Text style={s.note}>A refund request is a request for the owner to review. Money is returned only after the payment provider confirms it.</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Settings')}><Text style={s.link}>Payment support: Settings → Need Help</Text></TouchableOpacity>
        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={ask} transparent animationType="slide" onRequestClose={() => setAsk(false)}>
        <View style={s.overlay}><View style={s.sheet}>
          <Text style={s.big}>Request Refund</Text>
          {REFUND_REASONS.map((r) => (
            <TouchableOpacity key={r.id} style={[s.reason, reason === r.id && s.reasonOn]} onPress={() => setReason(r.id)}><Text style={s.v}>{r.label}</Text></TouchableOpacity>
          ))}
          <TextInput style={s.input} placeholder="Anything we should know? (optional)" placeholderTextColor={COLORS.textMuted} value={notes} onChangeText={setNotes} multiline maxLength={500} />
          <View style={s.rowBtns}>
            <TouchableOpacity style={[s.btnGhost, { flex: 1 }]} onPress={() => setAsk(false)}><Text style={s.btnTxt}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity style={[s.btn, { flex: 1 }, !reason && { opacity: 0.45 }]} disabled={!reason || sending} onPress={sendRefund}>
              {sending ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.btnTxt}>Submit</Text>}
            </TouchableOpacity>
          </View>
        </View></View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.sm },
  status: { ...TYPE.h2, color: COLORS.text },
  big: { ...TYPE.title, color: COLORS.text, fontSize: 18 },
  h: { ...TYPE.h2, color: COLORS.text, marginTop: SPACING.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACING.md, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  k: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary },
  v: { ...TYPE.body, fontSize: 13, color: COLORS.text, flexShrink: 1, textAlign: 'right' },
  note: { ...TYPE.body, fontSize: 12, color: COLORS.textSecondary },
  link: { ...TYPE.body, fontSize: 13, fontWeight: '700', color: COLORS.blue },
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, gap: 3, borderWidth: 1, borderColor: COLORS.border },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm },
  btnGhost: { backgroundColor: COLORS.card2, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm, borderWidth: 1, borderColor: COLORS.border },
  btnTxt: { ...TYPE.button, fontSize: 14, color: COLORS.onPrimary },
  overlay: { flex: 1, backgroundColor: COLORS.scrim, justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.surface3, borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, gap: SPACING.sm },
  reason: { padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  reasonOn: { borderColor: COLORS.primary, borderWidth: 2 },
  input: { backgroundColor: COLORS.card, color: COLORS.text, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, minHeight: 64, ...TYPE.body },
  rowBtns: { flexDirection: 'row', gap: SPACING.sm },
});
