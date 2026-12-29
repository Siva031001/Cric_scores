import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../constants/theme';
import { getMyHomepageMatches, getCurrentUser } from '../utils/firebase';
import { BroadcastPlan, getPlans, payWithRazorpay, formatMoney, planValidity } from '../utils/broadcast';
import { billingMode, buyWithPlay, restorePlayPurchases } from '../utils/playBilling';

interface Props {
  /** Match to pre-select for the One Match plan (when opened from a match). */
  matchId?: string | null;
  /** Called after the backend confirmed the payment. matchId is set for a One Match plan. */
  onPaid: (info: { matchId: string | null }) => void;
}

// Select a plan, pick the match (One Match only), pay. Which payment screen opens depends on
// the build: Razorpay (direct APK) or Google Play (Play Store).
// The plan unlocks only after the backend verifies the payment; this panel never decides that.
export default function PlanPurchase({ matchId: presetMatch, onPaid }: Props) {
  const [plans, setPlans] = useState<BroadcastPlan[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<BroadcastPlan | null>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [matchId, setMatchId] = useState<string | null>(presetMatch ?? null);
  const [busy, setBusy] = useState(false);
  const [states, setStates] = useState<string[]>([]);
  const [billingState, setBillingState] = useState<string | null>(null);
  const [pickingState, setPickingState] = useState(false);
  const mode = billingMode();
  const paying = useRef(false); // blocks a second tap while a payment is in progress

  useEffect(() => {
    getPlans().then((r) => { setPlans(r.plans); setStates(r.states ?? []); }).catch((e) => setError(e?.message ?? 'Could not load plans.'));
    const uid = getCurrentUser()?.uid;
    getMyHomepageMatches().then((all: any[]) => setMatches((all ?? []).filter((m) => m.scorerId === uid && m.status !== 'completed'))).catch(() => {});
  }, []);

  // Finish any Google Play purchase that was paid but never confirmed.
  useEffect(() => {
    restorePlayPurchases().then((n) => { if (n > 0) Alert.alert('Payment verified', 'Your earlier purchase is now active.'); });
  }, []);

  const needsMatch = selected?.scope === 'match';
  const needsState = mode === 'choice';
  const canPay = !!selected && (!needsMatch || !!matchId) && (!needsState || !!billingState) && !busy;

  const pay = async () => {
    if (!selected || paying.current) return;
    paying.current = true; setBusy(true);
    try {
      const match = needsMatch ? matchId : null;
      const r = mode === 'razorpay' ? await payWithRazorpay(selected.id, match) : await buyWithPlay(selected.id, match, billingState);
      if (r.result === 'paid') {
        Alert.alert('Payment verified', 'Your plan is active.');
        onPaid({ matchId: needsMatch ? matchId : null });
      } else if (r.result === 'pending') {
        Alert.alert('Payment is being confirmed', 'If money was taken, your plan will appear in My Purchases within a few minutes. You do not need to pay again.');
      } else if (r.result === 'failed') {
        Alert.alert('Payment failed', r.message ?? 'The payment did not complete. You have not been charged.');
      }
    } catch (e: any) {
      Alert.alert('Could not start payment', e?.message ?? 'Please try again.');
    } finally { paying.current = false; setBusy(false); }
  };

  return (
    <View style={s.wrap}>
      <Text style={s.h}>Select a plan</Text>
      <Text style={s.note}>Every plan includes all graphics, fonts, colours and styles. No auto-renewal.</Text>
      {!plans && !error ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 12 }} /> : null}
      {error ? <Text style={s.err}>{error}</Text> : null}
      {(plans ?? []).map((p) => (
        <TouchableOpacity key={p.id} style={[s.plan, selected?.id === p.id && s.planOn]} onPress={() => setSelected(p)}>
          <View style={{ flex: 1 }}>
            <Text style={s.planName}>{p.name}</Text>
            <Text style={s.note}>{planValidity(p)}</Text>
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
                <View style={{ flex: 1 }}>
                  <Text style={s.planName}>{m.team1} vs {m.team2}</Text>
                  <Text style={s.note}>{m.status === 'live' ? 'LIVE' : 'Upcoming'} · ID {m.id}</Text>
                </View>
              </TouchableOpacity>
            ))}
        </View>
      )}

      {selected && (
        <View style={s.box}>
          <Text style={s.note}>Total payable</Text>
          <Text style={s.total}>{formatMoney(selected.amount, selected.currency)}</Text>
          {needsState && (
            <>
              <TouchableOpacity style={s.plan} onPress={() => setPickingState(!pickingState)}>
                <Text style={s.planName}>{billingState ?? 'Select your state'}</Text>
              </TouchableOpacity>
              <Text style={s.note}>Needed for tax records if you pay with Razorpay.</Text>
              {pickingState && states.map((st) => (
                <TouchableOpacity key={st} style={[s.plan, billingState === st && s.planOn]} onPress={() => { setBillingState(st); setPickingState(false); }}>
                  <Text style={s.note}>{st}</Text>
                </TouchableOpacity>
              ))}
            </>
          )}
          <TouchableOpacity style={[s.pay, !canPay && { opacity: 0.5 }]} disabled={!canPay} onPress={pay}>
            {busy ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={s.payTxt}>{mode === 'razorpay' ? 'Pay with Razorpay' : 'Buy now'}</Text>}
          </TouchableOpacity>
          <Text style={s.note}>Your link unlocks only after we verify the payment{mode === 'razorpay' ? ' with Razorpay' : ''}.</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 8 },
  h: { ...TYPE.title, color: COLORS.text },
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
});
