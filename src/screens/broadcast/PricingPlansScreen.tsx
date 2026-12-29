import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../../constants/theme';
import Header from '../../components/Header';
import { BroadcastPlan, getPlans, formatMoney, planValidity } from '../../utils/broadcast';

const INCLUDED = [
  'All graphics templates and bar designs',
  'All fonts, colours, sizes and languages',
  'Production overlay links for OBS, vMix and more',
  'Score ticker, batting, bowling and summary cards',
  'Stop and restart your broadcast any time',
];

// Pricing & Plans: information only. Buying happens inside Live Score Broadcast.
// Prices come from the backend; the app cannot change them.
export default function PricingPlansScreen({ navigation }: any) {
  const [plans, setPlans] = useState<BroadcastPlan[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { getPlans().then((r) => setPlans(r.plans)).catch((e) => setError(e?.message ?? 'Could not load plans.')); }, []);

  return (
    <View style={s.container}>
      <Header title="Pricing & Plans" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content}>
        {!plans && !error ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} /> : null}
        {error ? <Text style={s.err}>{error}</Text> : null}
        {(plans ?? []).map((p) => (
          <View key={p.id} style={s.plan}>
            <View style={{ flex: 1 }}>
              <Text style={s.planName}>{p.name}</Text>
              <Text style={s.note}>Valid for: {planValidity(p)}</Text>
              <Text style={s.note}>{p.scope === 'match' ? 'Works for the match you pick when you buy.' : 'Works for any match you score while the plan is valid.'}</Text>
            </View>
            <Text style={s.price}>{formatMoney(p.amount, p.currency)}</Text>
          </View>
        ))}

        <View style={s.box}>
          <Text style={s.h}>Every plan includes</Text>
          {INCLUDED.map((t) => <Text key={t} style={s.item}>• {t}</Text>)}
          <Text style={s.note}>No auto-renewal. Stopping or restarting a broadcast does not change how long your plan lasts.</Text>
        </View>

        <View style={s.box}>
          <Text style={s.h}>How to buy</Text>
          <Text style={s.item}>1. Open Live Score Broadcast.</Text>
          <Text style={s.item}>2. Preview the graphics for free.</Text>
          <Text style={s.item}>3. Select a plan and pay.</Text>
          <Text style={s.item}>4. Your production link unlocks after the payment is verified.</Text>
          <TouchableOpacity style={s.cta} onPress={() => navigation.navigate('TickerStudio')}>
            <Text style={s.ctaTxt}>Open Live Score Broadcast</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: 10, paddingBottom: 60 },
  h: { ...TYPE.title, color: COLORS.text },
  note: { ...TYPE.caption, color: COLORS.textSecondary },
  err: { ...TYPE.body, color: COLORS.live },
  plan: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: 14, borderWidth: 1, borderColor: COLORS.borderSoft, gap: 8 },
  planName: { ...TYPE.bodyStrong, color: COLORS.text },
  price: { ...TYPE.h2, color: COLORS.primary },
  box: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 6 },
  item: { ...TYPE.body, color: COLORS.text },
  cta: { backgroundColor: COLORS.primary, height: 48, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  ctaTxt: { ...TYPE.button, color: COLORS.onPrimary },
});
