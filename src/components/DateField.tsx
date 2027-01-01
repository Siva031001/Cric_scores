import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, ScrollView } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../constants/theme';
import { DateFmt, YMD, parseYMD, formatYMD, todayYMD, ymdKey, monthGrid, addMonths, MONTH_NAMES, yearsBetween } from '../utils/dateFormat';

interface Props {
  value: string;
  onChange: (text: string) => void;
  /** 'DMY' = DD/MM/YYYY, 'ISO' = YYYY-MM-DD. Same text the app already stored. */
  format: DateFmt;
  placeholder?: string;
  /** Earliest / latest day that can be picked (same text format as value). */
  min?: string;
  max?: string;
  /** Show a Clear button (for optional dates). */
  clearable?: boolean;
  style?: any;
}

// One calendar picker for every date in the app. It writes the same text the old
// typed fields did, so saving, validation and the database are unchanged.
export default function DateField({ value, onChange, format, placeholder = 'Select date', min, max, clearable, style }: Props) {
  const [open, setOpen] = useState(false);
  const picked = parseYMD(value, format);
  const start = picked ?? todayYMD();
  const [view, setView] = useState({ y: start.y, m: start.m });
  const [pickingYear, setPickingYear] = useState(false);
  const lo = parseYMD(min, format); const hi = parseYMD(max, format);
  const today = todayYMD();

  const show = () => { setPickingYear(false); const b = parseYMD(value, format) ?? todayYMD(); setView({ y: b.y, m: b.m }); setOpen(true); };
  const blocked = (d: number) => { const k = ymdKey({ y: view.y, m: view.m, d }); return (!!lo && k < ymdKey(lo)) || (!!hi && k > ymdKey(hi)); };
  const pick = (d: number) => { onChange(formatYMD({ y: view.y, m: view.m, d } as YMD, format)); setOpen(false); };

  return (
    <>
      <TouchableOpacity style={[s.field, style]} onPress={show} activeOpacity={0.8}>
        <Text style={[s.fieldTxt, !picked && { color: COLORS.textMuted }]}>{picked ? formatYMD(picked, format) : placeholder}</Text>
        <Text style={s.icon}>📅</Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={s.overlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <TouchableOpacity activeOpacity={1} style={s.sheet}>
            <View style={s.nav}>
              <TouchableOpacity style={s.navBtn} onPress={() => setView(addMonths(view.y, view.m, -12))}><Text style={s.navTxt}>«</Text></TouchableOpacity>
              <TouchableOpacity style={s.navBtn} onPress={() => setView(addMonths(view.y, view.m, -1))}><Text style={s.navTxt}>‹</Text></TouchableOpacity>
              <TouchableOpacity style={s.monthBtn} onPress={() => setPickingYear(!pickingYear)}>
                <Text style={s.month}>{MONTH_NAMES[view.m - 1]} {view.y} ▾</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.navBtn} onPress={() => setView(addMonths(view.y, view.m, 1))}><Text style={s.navTxt}>›</Text></TouchableOpacity>
              <TouchableOpacity style={s.navBtn} onPress={() => setView(addMonths(view.y, view.m, 12))}><Text style={s.navTxt}>»</Text></TouchableOpacity>
            </View>
            {pickingYear ? (
              <ScrollView style={s.years} contentContainerStyle={s.yearGrid}>
                {yearsBetween(lo?.y ?? today.y - 100, hi?.y ?? today.y + 10).map((y) => (
                  <TouchableOpacity key={y} style={[s.year, y === view.y && s.cellOn]} onPress={() => { setView({ y, m: view.m }); setPickingYear(false); }}>
                    <Text style={[s.dayTxt, y === view.y && s.dayTxtOn]}>{y}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
            <>
            <View style={s.week}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} style={s.dow}>{d}</Text>)}</View>
            {monthGrid(view.y, view.m).map((w, wi) => (
              <View key={wi} style={s.week}>
                {w.map((d, di) => {
                  if (!d) return <View key={di} style={s.cell} />;
                  const isSel = !!picked && picked.y === view.y && picked.m === view.m && picked.d === d;
                  const isToday = today.y === view.y && today.m === view.m && today.d === d;
                  const off = blocked(d);
                  return (
                    <TouchableOpacity key={di} style={[s.cell, isSel && s.cellOn, isToday && !isSel && s.cellToday]} disabled={off} onPress={() => pick(d)}>
                      <Text style={[s.dayTxt, isSel && s.dayTxtOn, off && { color: COLORS.textMuted, opacity: 0.4 }]}>{d}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
            </>
            )}
            <View style={s.foot}>
              {clearable && !!value ? <TouchableOpacity onPress={() => { onChange(''); setOpen(false); }}><Text style={s.footTxt}>Clear</Text></TouchableOpacity> : <View />}
              <TouchableOpacity onPress={() => setOpen(false)}><Text style={s.footTxt}>Close</Text></TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  monthBtn: { paddingVertical: 6, paddingHorizontal: 8 },
  years: { maxHeight: 260 },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  year: { width: '25%', paddingVertical: 12, alignItems: 'center', borderRadius: RADIUS.md },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, paddingVertical: 12 },
  fieldTxt: { ...TYPE.body, color: COLORS.text },
  icon: { fontSize: 16 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: SPACING.lg },
  sheet: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md },
  nav: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  navBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  navTxt: { ...TYPE.h2, color: COLORS.primary },
  month: { flex: 1, textAlign: 'center', ...TYPE.bodyStrong, color: COLORS.text },
  week: { flexDirection: 'row' },
  dow: { flex: 1, textAlign: 'center', ...TYPE.label, color: COLORS.textSecondary, paddingVertical: 4 },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  cellOn: { backgroundColor: COLORS.primary },
  cellToday: { borderWidth: 1, borderColor: COLORS.primary },
  dayTxt: { ...TYPE.body, color: COLORS.text },
  dayTxtOn: { color: COLORS.onPrimary, fontWeight: 'bold' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingHorizontal: 4 },
  footTxt: { ...TYPE.bodyStrong, color: COLORS.primary, padding: 6 },
});
