import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { getMyHomepageMatches, getCurrentUser } from '../../utils/firebase';
import { BroadcastPlan, getPlans, buyPlan, formatMoney } from '../../utils/broadcast';

// Streaming: free graphics preview, then view plans and unlock.
// Prices come from the backend. The app only shows them; it cannot change them.
const validity = (p: BroadcastPlan) =>
  p.scope === 'match' ? 'One selected match' : p.hours === 24 ? '24 hours' : p.hours === 168 ? '7 days' : p.hours === 720 ? '30 days' : '365 days';

export default function StreamingPlansScreen({ navigation, route }: any) {
  const [plans, setPlans] = useState<BroadcastPlan[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<BroadcastPlan | null>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [matchId, setMatchId] = useState<string | null>(route?.params?.matchId ?? null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPlans().then(setPlans).catch((e) => setError(e?.message ?? 'Could not load plans.'));
    const uid = getCurrentUser()?.uid;
    getMyHomepageMatches().then((all: any[]) => setMatches((all ?? []).filter((m) => m.scorerId === uid && m.status !== 'completed'))).catch(() => {});
  }, []);

  const needsMatch = selected?.scope === 'match';
  const canPay = !!selected && (!needsMatch || !!matchId) && !busy;

  const pay = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const r = await buyPlan(selected.id, needsMatch ? matchId : null);
      if (r.result === 'paid') {
        Alert.alert('Payment verified', 'Your plan is active.', [
          { text: 'Open Live Score Broadcast', onPress: () => navigation.replace('TickerStudio', needsMatch ? { matchId } : undefined) },
        ]);
      } else if (r.result === 'pending') {
        Alert.alert('Payment is being confirmed', 'If money was taken, your plan will appear in My Purchases within a few minutes. You do not need to pay again.');
      } else if (r.result === 'failed') {
        Alert.alert('Payment failed', r.message ?? 'The payment did not complete. You have not been charged.');
      }
    } catch (e: any) {
      Alert.alert('Could not start payment', e?.message ?? 'Please try again.');
    } finally { setBusy(false); }
  };

  return (
    <View style={s.container}>
      <Header title="Streaming" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content}>
        <TouchableOpacity style={s.previewCard} onPress={() => navigation.navigate('TickerStudio', { previewOnly: true })}>
          <Text style={s.h}>Free Graphics Preview</Text>
          <Text style={s.note}>Try every template, font and colour with sample match data. Free for everyone.</Text>
        </TouchableOpacity>

        <Text style={s.section}>View Plans & Unlock</Text>
        <Text style={s.note}>Every plan includes all graphics, fonts, colours and styles. No auto-renewal.</Text>
        {!plans && !error ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} /> : null}
        {error ? <Text style={s.err}>{error}</Text> : null}
        {(plans ?? []).map((p) => (
          <TouchableOpacity key={p.id} style={[s.plan, selected?.id === p.id && s.planOn]} onPress={() => setSelected(p)}>
            <View style={{ flex: 1 }}>
              <Text style={s.planName}>{p.name}</Text>
              <Text style={s.note}>{validity(p)}</Text>
            </View>
            <Text style={s.price}>{formatMoney(p.amount, p.currency)}</Text>
          </TouchableOpacity>
        ))}

        {needsMatch && (
          <View style={s.box}>
            <Text style={s.h}>Select the match</Text>
            {matches.length === 0 ? <Text style={s.note}>You have no live or upcoming match that you score. Start a match first.</Text> :
              matches.map((m) => (
                <TouchableOpacity key={m.id} style={[s.plan, matchId === m.id && s.planOn]} onPress={() => setMatchId(m.id)}>
                  <Text style={s.planName}>{m.team1} vs {m.team2}</Text>
                </TouchableOpacity>
              ))}
          </View>
        )}

        {selected && (
          <View style={s.box}>
            <Text style={s.note}>Total payable</Text>
            <Text style={s.total}>{formatMoney(selected.amount, selected.currency)}</Text>
            <TouchableOpacity style={[s.pay, !canPay && { opacity: 0.5 }]} disabled={!canPay} onPress={pay}>
              {busy ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.payTxt}>Pay with Razorpay</Text>}
            </TouchableOpacity>
            <Text style={s.note}>Your plan unlocks only after we verify the payment with Razorpay.</Text>
          </View>
        )}

        <TouchableOpacity onPress={() => navigation.navigate('MyPurchases')}><Text style={s.link}>My Purchases</Text></TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: 10 },
  previewCard: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg, borderWidth: 1, borderColor: COLORS.primary + '66', gap: 4 },
  h: { ...TYPE.title, color: COLORS.text },
  section: { ...TYPE.h2, color: COLORS.text, marginTop: SPACING.md },
  note: { ...TYPE.caption, color: COLORS.textSecondary },
  err: { ...TYPE.body, color: COLORS.live },
  plan: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: 14, borderWidth: 1, borderColor: COLORS.borderSoft },
  planOn: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  planName: { ...TYPE.bodyStrong, color: COLORS.text },
  price: { ...TYPE.h2, color: COLORS.primary },
  box: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 8 },
  total: { ...TYPE.h1, color: COLORS.text },
  pay: { backgroundColor: COLORS.primary, height: 50, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  payTxt: { ...TYPE.button, color: COLORS.onPrimary },
  link: { ...TYPE.bodyStrong, color: COLORS.primary, textAlign: 'center', marginTop: SPACING.lg },
});
