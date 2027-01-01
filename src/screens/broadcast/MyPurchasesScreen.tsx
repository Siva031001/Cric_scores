import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { getMyPurchases, getInvoiceData, requestRefund, formatMoney } from '../../utils/broadcast';
import { createInvoicePdf } from '../../utils/invoicePdf';
import { SUPPORT_EMAIL } from '../../constants/links';

const REASONS: [string, string][] = [
  ['duplicate_payment', 'Duplicate payment'], ['plan_not_activated', 'Plan not activated'], ['technical_issue', 'Technical issue'],
  ['incorrect_plan', 'Incorrect plan selected'], ['feature_not_working', 'Feature not working'], ['other', 'Other'],
];
const STATUS_TEXT: Record<string, string> = { active: 'Active', expired: 'Expired', pending: 'Pending', revoked: 'Revoked', refunded: 'Refunded', none: '-' };
const REFUND_TEXT: Record<string, string> = {
  requested: 'Requested', under_review: 'Under review', approved: 'Approved', rejected: 'Rejected', processing: 'Processing', processed: 'Processed', failed: 'Failed',
};
const fmt = (ms?: number | null) => (ms ? new Date(ms).toLocaleString('en-IN') : '-');

// Active plan + purchase history. Everything shown comes from the backend.
export default function MyPurchasesScreen({ navigation }: any) {
  const [data, setData] = useState<{ purchases: any[]; refunds: any[] } | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [refundFor, setRefundFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getMyPurchases().then((d) => { setData(d); setError(''); }).catch((e) => setError((e?.message ?? 'Could not load purchases.') + (e?.code ? `  (${e.code})` : '')));
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const active = (data?.purchases ?? []).find((p) => p.entitlementStatus === 'active');
  const remaining = (ms: number) => { const h = Math.max(0, Math.floor((ms - Date.now()) / 3600000)); return h >= 48 ? `${Math.floor(h / 24)} days` : `${h} hours`; };

  const invoice = async (p: any) => {
    setBusy(true);
    try {
      const d = await getInvoiceData(p.orderId);
      const { base64, fileName } = await createInvoicePdf(d, p);
      await require('react-native-share').default.open({
        url: `data:application/pdf;base64,${base64}`, type: 'application/pdf', filename: fileName, useInternalStorage: true, failOnCancel: false,
      });
    } catch (e: any) {
      if (!/did not share|cancel/i.test(String(e?.message))) Alert.alert('Invoice', e?.message ?? 'Could not create the invoice.');
    } finally { setBusy(false); }
  };

  const sendRefund = async (orderId: string, reason: string) => {
    setBusy(true);
    try {
      await requestRefund(orderId, reason, '');
      setRefundFor(null); load();
      Alert.alert('Refund requested', 'We will review your request. If approved, refunds usually reach your bank in 5–7 working days after processing. The exact credit date depends on your bank.');
    } catch (e: any) { Alert.alert('Refund', e?.message ?? 'Could not send the request.'); }
    finally { setBusy(false); }
  };

  return (
    <View style={s.container}>
      <Header title="My Purchases" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content}>
        {!data && !error ? <ActivityIndicator color={COLORS.primary} /> : null}
        {error ? <Text style={s.err}>{error}</Text> : null}

        {data && (
          <View style={s.card}>
            <Text style={s.h}>Active Plan</Text>
            {active ? (
              <>
                <Text style={s.big}>{active.planName}</Text>
                {active.matchId ? <Text style={s.note}>Match: {active.matchId}</Text> : null}
                <Text style={s.note}>Activated: {fmt(active.activatedAt)}</Text>
                <Text style={s.note}>Expires: {fmt(active.expiresAt)}</Text>
                <Text style={s.ok}>Remaining: {remaining(active.expiresAt)}</Text>
                <TouchableOpacity style={s.btn} onPress={() => navigation.navigate('TickerStudio')}><Text style={s.btnTxt}>Open Live Score Broadcast</Text></TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={s.note}>No active plan. Graphics preview is always free.</Text>
                <TouchableOpacity style={s.btn} onPress={() => navigation.navigate('TickerStudio')}><Text style={s.btnTxt}>View Plans & Unlock</Text></TouchableOpacity>
              </>
            )}
          </View>
        )}

        <Text style={s.h}>Purchase History</Text>
        {data && data.purchases.length === 0 ? <Text style={s.note}>No purchases yet.</Text> : null}
        {(data?.purchases ?? []).map((p) => (
          <View key={p.orderId} style={s.card}>
            <TouchableOpacity onPress={() => setOpen(open === p.orderId ? null : p.orderId)}>
              <View style={s.row}><Text style={s.big}>{p.planName}</Text><Text style={s.price}>{formatMoney(p.amount, p.currency)}</Text></View>
              <Text style={s.note}>{fmt(p.createdAt)} • Payment: {p.status} • Plan: {STATUS_TEXT[p.entitlementStatus] ?? p.entitlementStatus}</Text>
            </TouchableOpacity>
            {open === p.orderId && (
              <View style={{ gap: 4, marginTop: 8 }}>
                <Text style={s.note}>Method: {p.method ?? '-'}</Text>
                <Text selectable style={s.note}>{p.provider === 'google' ? `Google Play Order ID: ${p.googleOrderId ?? '-'}` : `Razorpay Order ID: ${p.orderId}`}</Text>
                {p.provider === 'google' ? null : <Text selectable style={s.note}>Razorpay Payment ID: {p.razorpayPaymentId ?? '-'}</Text>}
                <Text style={s.note}>Invoice / receipt no.: {p.invoiceNumber ?? '-'}</Text>
                {p.refundedAmount ? <Text style={s.note}>Refunded: {formatMoney(p.refundedAmount, p.currency)}</Text> : null}
                {p.invoiceNumber ? <TouchableOpacity style={s.btn2} disabled={busy} onPress={() => invoice(p)}><Text style={s.btn2Txt}>Download / Share Invoice (PDF)</Text></TouchableOpacity> : null}
                {p.status === 'paid' && p.refundable > 0 ? <TouchableOpacity style={s.btn2} onPress={() => setRefundFor(refundFor === p.orderId ? null : p.orderId)}><Text style={s.btn2Txt}>Request Refund</Text></TouchableOpacity> : null}
                {refundFor === p.orderId && REASONS.map(([k, label]) => (
                  <TouchableOpacity key={k} style={s.reason} disabled={busy} onPress={() => sendRefund(p.orderId, k)}><Text style={s.btn2Txt}>{label}</Text></TouchableOpacity>
                ))}
                <TouchableOpacity onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Payment%20support%20${p.orderId}`)}><Text style={s.link}>Payment Support</Text></TouchableOpacity>
              </View>
            )}
          </View>
        ))}

        <Text style={s.h}>Refund History</Text>
        {data && data.refunds.length === 0 ? <Text style={s.note}>No refund requests.</Text> : null}
        {(data?.refunds ?? []).map((r) => (
          <View key={r.refundId} style={s.card}>
            <View style={s.row}><Text style={s.big}>{REFUND_TEXT[r.status] ?? r.status}</Text><Text style={s.price}>{formatMoney(r.approvedAmount ?? r.requestedAmount, r.currency ?? 'INR')}</Text></View>
            <Text style={s.note}>Requested: {fmt(r.requestedAt)} • Reason: {String(r.reason).replace(/_/g, ' ')}</Text>
            {r.razorpayRefundId ? <Text selectable style={s.note}>Refund ID: {r.razorpayRefundId}</Text> : null}
            {r.status === 'processing' ? <Text style={s.note}>Bank credit usually takes 5–7 working days. We cannot promise an exact date.</Text> : null}
            {r.adminNote ? <Text style={s.note}>Note: {r.adminNote}</Text> : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: 10 },
  h: { ...TYPE.h2, color: COLORS.text, marginTop: SPACING.sm },
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  big: { ...TYPE.bodyStrong, color: COLORS.text },
  price: { ...TYPE.bodyStrong, color: COLORS.primary },
  note: { ...TYPE.caption, color: COLORS.textSecondary },
  ok: { ...TYPE.bodyStrong, color: COLORS.success },
  err: { ...TYPE.body, color: COLORS.live },
  btn: { backgroundColor: COLORS.primary, height: 46, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  btnTxt: { ...TYPE.button, color: COLORS.onPrimary },
  btn2: { borderWidth: 1, borderColor: COLORS.primary, borderRadius: RADIUS.md, padding: 10, alignItems: 'center', marginTop: 4 },
  btn2Txt: { ...TYPE.bodyStrong, color: COLORS.primary },
  reason: { borderWidth: 1, borderColor: COLORS.borderSoft, borderRadius: RADIUS.md, padding: 10, alignItems: 'center' },
  link: { ...TYPE.bodyStrong, color: COLORS.primary, textAlign: 'center', marginTop: 6 },
});
