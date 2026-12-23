import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Modal, ActivityIndicator, Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { DISTRIBUTION, paymentsAllowed } from '../../constants/distribution';
import { getMyHomepageMatches, getCurrentUser } from '../../utils/firebase';
import {
  Plan, formatRupees, validityText, PAYMENT_TERMS, getBroadcastPlans, createBroadcastOrder, verifyBroadcastPayment,
  buildCheckoutHtml, parseCheckoutMessage,
} from '../../utils/broadcast';

// Select Plan (match first for One Match) -> terms -> Razorpay checkout -> the SERVER verifies
// the payment -> your plan unlocks. The phone saying "success" never unlocks anything by itself.
export default function BroadcastPlansScreen({ navigation, route }: any) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Plan | null>(null);
  const [matchId, setMatchId] = useState<string | null>(route?.params?.matchId ?? null);
  const [myMatches, setMyMatches] = useState<any[]>([]);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkout, setCheckout] = useState<{ html: string; orderId: string } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const uid = getCurrentUser()?.uid;

  useEffect(() => {
    getBroadcastPlans().then(setPlans).catch((e) => setError(e.message));
    getMyHomepageMatches().then((all: any[]) => setMyMatches((all ?? []).filter((m) => m.scorerId === uid && m.status !== 'completed'))).catch(() => {});
  }, [uid]);

  const needsMatch = !!selected?.needsMatch;
  const canPay = !!selected && accepted && (!needsMatch || !!matchId) && !busy && !verifying && paymentsAllowed();

  const pay = async () => {
    if (!selected || !canPay) return;
    setBusy(true);
    try {
      const o = await createBroadcastOrder(selected.planId, needsMatch ? matchId! : undefined);
      setCheckout({ orderId: o.orderId, html: buildCheckoutHtml({ keyId: o.keyId, orderId: o.orderId, amountPaise: o.amountPaise, planName: o.planName }) });
    } catch (e: any) {
      Alert.alert('Could not start payment', e?.message ?? 'Please try again.');
    } finally { setBusy(false); }
  };

  const onCheckoutMessage = async (raw: string) => {
    const m = parseCheckoutMessage(raw);
    if (!m) return;
    if (m.type === 'dismissed') { setCheckout(null); return; }
    if (m.type === 'failed') { setCheckout(null); Alert.alert('Payment not completed', m.description); return; }
    setCheckout(null);
    setVerifying(true);
    try {
      await verifyBroadcastPayment(m.orderId, m.paymentId, m.signature); // the server checks it with Razorpay
      Alert.alert('Plan unlocked', 'Your payment is verified. You can now make your production overlay link.', [
        { text: 'My Purchases', onPress: () => navigation.replace('MyPurchases') },
      ]);
    } catch (e: any) {
      // Money may have been taken. The webhook will still activate it; reassure and point to support.
      Alert.alert('We are confirming your payment', (e?.message ?? '') + '\n\nIf you were charged, your plan will start in a few minutes. Check My Purchases, or contact support.', [
        { text: 'My Purchases', onPress: () => navigation.replace('MyPurchases') },
      ]);
    } finally { setVerifying(false); }
  };

  return (
    <View style={s.container}>
      <Header title="Broadcast Plans" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.lead}>All existing graphics, fonts, styles and overlays are included in every plan.</Text>
        <Text style={s.note}>One-time purchases. No automatic renewal.</Text>
        {!paymentsAllowed() && (
          <View style={s.warn}><Text style={s.warnTxt}>Purchases are not available in this version of the app yet ({DISTRIBUTION} build). Your free preview still works.</Text></View>
        )}
        {error ? <Text style={[s.note, { color: COLORS.red }]}>{error}</Text> : null}
        {plans === null && !error ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} /> : null}

        {(plans ?? []).map((p) => (
          <TouchableOpacity key={p.planId} style={[s.plan, selected?.planId === p.planId && s.planOn]} onPress={() => { setSelected(p); setAccepted(false); }} activeOpacity={0.85}>
            <View style={{ flex: 1 }}>
              <Text style={s.planName}>{p.name}</Text>
              <Text style={s.note}>{validityText(p)}{p.needsMatch ? ' • choose the match before paying' : ' • all your matches'}</Text>
              {p.taxPaise > 0 ? <Text style={s.note}>Includes tax {formatRupees(p.taxPaise)}</Text> : null}
            </View>
            <Text style={s.price}>{formatRupees(p.totalPaise)}</Text>
          </TouchableOpacity>
        ))}

        {needsMatch && (
          <>
            <Text style={s.h}>Choose the match</Text>
            <Text style={s.note}>This plan works for one match only. It cannot be moved to another match.</Text>
            {myMatches.length === 0 ? <Text style={s.note}>No live or upcoming matches that you score.</Text> : myMatches.map((m) => (
              <TouchableOpacity key={m.id} style={[s.plan, matchId === m.id && s.planOn]} onPress={() => setMatchId(m.id)}>
                <View style={{ flex: 1 }}><Text style={s.planName}>{m.team1} vs {m.team2}</Text><Text style={s.note}>{m.status === 'live' ? 'LIVE' : 'Upcoming'}</Text></View>
              </TouchableOpacity>
            ))}
          </>
        )}

        {selected && (
          <>
            <Text style={s.h}>Before you pay</Text>
            {PAYMENT_TERMS.map((t, i) => <Text key={i} style={s.term}>• {t}</Text>)}
            <TouchableOpacity style={s.check} onPress={() => setAccepted((a) => !a)} activeOpacity={0.8}>
              <View style={[s.box, accepted && s.boxOn]}>{accepted ? <Text style={s.tick}>✓</Text> : null}</View>
              <Text style={s.checkTxt}>I have read the terms, privacy and refund policy.</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.payBtn, !canPay && { opacity: 0.45 }]} disabled={!canPay} onPress={pay}>
              {busy || verifying ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.payTxt}>Proceed to Payment — {formatRupees(selected.totalPaise)}</Text>}
            </TouchableOpacity>
            {needsMatch && !matchId ? <Text style={[s.note, { color: COLORS.red }]}>Choose a match first.</Text> : null}
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={!!checkout} animationType="slide" onRequestClose={() => setCheckout(null)}>
        <View style={s.checkoutWrap}>
          <TouchableOpacity style={s.close} onPress={() => setCheckout(null)}><Text style={s.closeTxt}>Close</Text></TouchableOpacity>
          {checkout ? (
            <WebView
              source={{ html: checkout.html, baseUrl: 'https://crik-runs.web.app' }}
              originWhitelist={['https://*', 'about:*']}
              javaScriptEnabled domStorageEnabled
              onMessage={(e) => onCheckoutMessage(e.nativeEvent.data)}
              style={{ flex: 1, backgroundColor: '#101019' }}
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.sm },
  lead: { ...TYPE.title, color: COLORS.text },
  h: { ...TYPE.h2, color: COLORS.text, marginTop: SPACING.lg },
  note: { ...TYPE.body, fontSize: 12, color: COLORS.textSecondary },
  warn: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.red },
  warnTxt: { ...TYPE.body, color: COLORS.text, fontSize: 13 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  planOn: { borderColor: COLORS.primary, borderWidth: 2, backgroundColor: COLORS.primarySoft },
  planName: { ...TYPE.title, color: COLORS.text },
  price: { ...TYPE.h2, color: COLORS.primaryLight },
  term: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary },
  check: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.sm },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tick: { color: COLORS.onPrimary, fontWeight: '900' },
  checkTxt: { ...TYPE.body, color: COLORS.text, flex: 1, fontSize: 13 },
  payBtn: { backgroundColor: COLORS.primary, paddingVertical: 15, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm },
  payTxt: { ...TYPE.button, fontSize: 15, color: COLORS.onPrimary },
  checkoutWrap: { flex: 1, backgroundColor: '#101019', paddingTop: 44 },
  close: { alignSelf: 'flex-end', padding: SPACING.md },
  closeTxt: { ...TYPE.body, color: COLORS.textSecondary, fontWeight: '700' },
});
