import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, RADIUS, TYPE } from '../constants/theme';

export type StatsCol = { label: string; w: number; sort?: string; get: (r: any) => string };

const MEDAL = ['#F5B301', '#B8C0CC', '#CD7F32'];

// The shared look of the Tournament Statistics tables: rank dot, player + team,
// numeric columns, tap a column header to sort, tap a row for details.
// It only draws rows it is given. Queries and sorting stay with the caller, so
// Match History and Tournament Statistics each keep their own calculations.
export default function StatsTable({ cols, rows, sortKey, onSort, onRowPress, emptyText = 'No players found' }: {
  cols: StatsCol[];
  rows: { key: string; name: string; team?: string; [k: string]: any }[];
  sortKey?: string;
  onSort?: (k: string) => void;
  onRowPress?: (r: any) => void;
  emptyText?: string;
}) {
  return (
    <View style={s.table}>
      <View style={[s.row, s.headRow]}>
        <Text style={[s.hCell, { width: 26 }]}>#</Text>
        <Text style={[s.hCell, { flex: 1, textAlign: 'left' }]}>Player</Text>
        {cols.map(c => c.sort ? (
          <TouchableOpacity key={c.label} style={{ width: c.w }} onPress={() => onSort?.(c.sort!)}>
            <Text style={[s.hCell, sortKey === c.sort && s.hCellOn]}>{c.label}{sortKey === c.sort ? ' ▼' : ''}</Text>
          </TouchableOpacity>
        ) : <Text key={c.label} style={[s.hCell, { width: c.w }]}>{c.label}</Text>)}
      </View>
      {rows.length === 0 ? <Text style={s.empty}>{emptyText}</Text> : rows.map((r, i) => (
        <TouchableOpacity key={r.key} disabled={!onRowPress} style={[s.row, i % 2 === 1 && s.rowAlt, i === 0 && s.rowTop]} onPress={() => onRowPress?.(r)} activeOpacity={0.7}>
          <View style={[s.rankDot, i < 3 && { backgroundColor: MEDAL[i] }]}><Text style={[s.rankTxt, i < 3 && { color: '#000' }]}>{i + 1}</Text></View>
          <View style={{ flex: 1, paddingRight: 4 }}>
            <Text style={s.name} numberOfLines={1}>{r.name}</Text>
            {!!r.team && <Text style={s.team} numberOfLines={1}>{r.team}</Text>}
          </View>
          {cols.map(c => <Text key={c.label} style={[s.cell, { width: c.w }, (!!c.sort && c.sort === sortKey) && s.cellOn]}>{c.get(r)}</Text>)}
        </TouchableOpacity>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  empty: { ...TYPE.body, color: COLORS.textMuted, textAlign: 'center', marginVertical: 20 },
  table: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.borderSoft },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 8 },
  rowAlt: { backgroundColor: COLORS.card2 },
  rowTop: { backgroundColor: COLORS.primarySoft },
  headRow: { backgroundColor: COLORS.card2, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  hCell: { ...TYPE.label, fontSize: 10, color: COLORS.textSecondary, textAlign: 'center' },
  hCellOn: { color: COLORS.primary },
  cell: { ...TYPE.body, fontSize: 13, color: COLORS.text, textAlign: 'center' },
  cellOn: { color: COLORS.primary, fontWeight: 'bold' },
  rankDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: 4, backgroundColor: COLORS.card2 },
  rankTxt: { ...TYPE.label, fontSize: 10, color: COLORS.textSecondary },
  name: { ...TYPE.bodyStrong, fontSize: 13, color: COLORS.text },
  team: { ...TYPE.caption, fontSize: 10, color: COLORS.textSecondary },
});
