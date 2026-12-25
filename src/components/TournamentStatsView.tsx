import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Modal } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../constants/theme';
import {
  buildTournamentStats, sortBatting, sortBowling, filterRows, fmt, oversText,
  BatRow, BowlRow, BatSort, BowlSort,
} from '../utils/tournamentStats';

export interface FieldRow { key: string; name: string; team: string; catches: number; runOuts: number; stumpings: number }
type Col = { label: string; w: number; sort?: string; get: (r: any) => string };

// Column headers double as sort buttons (tap to sort). The first column is the key stat.
const BAT_COLS: Col[] = [
  { label: 'Inn', w: 34, get: (r: BatRow) => String(r.innings) },
  { label: 'Runs', w: 46, sort: 'runs', get: (r: BatRow) => String(r.runs) },
  { label: 'HS', w: 42, get: (r: BatRow) => `${r.highest}${r.highestNotOut ? '*' : ''}` },
  { label: 'Avg', w: 46, sort: 'average', get: (r: BatRow) => fmt(r.average) },
  { label: 'SR', w: 48, sort: 'strikeRate', get: (r: BatRow) => fmt(r.strikeRate, 1) },
  { label: '6s', w: 34, sort: 'sixes', get: (r: BatRow) => String(r.sixes) },
];
const BOWL_COLS: Col[] = [
  { label: 'Inn', w: 34, get: (r: BowlRow) => String(r.innings) },
  { label: 'Ov', w: 42, get: (r: BowlRow) => oversText(r.legalBalls) },
  { label: 'Wkts', w: 44, sort: 'wickets', get: (r: BowlRow) => String(r.wickets) },
  { label: 'Econ', w: 46, sort: 'economy', get: (r: BowlRow) => fmt(r.economy) },
  { label: 'Avg', w: 46, sort: 'average', get: (r: BowlRow) => fmt(r.average) },
  { label: 'Best', w: 44, get: (r: BowlRow) => (r.bestR === null ? '-' : `${r.bestW}/${r.bestR}`) },
];
const FIELD_COLS: Col[] = [
  { label: 'Ct', w: 44, get: (r: FieldRow) => String(r.catches) },
  { label: 'RO', w: 44, get: (r: FieldRow) => String(r.runOuts) },
  { label: 'St', w: 44, get: (r: FieldRow) => String(r.stumpings) },
  { label: 'Total', w: 54, get: (r: FieldRow) => String(r.catches + r.runOuts + r.stumpings) },
];
const MEDAL = ['#F5B301', '#B8C0CC', '#CD7F32'];

// Batting / Bowling / Fielding tables for one tournament: leader card, team filter,
// player search, tap a column header to sort, tap a row for every number for that player.
export default function TournamentStatsView({ matches, kind, fielding = [] }: { matches: any[]; kind: 'batting' | 'bowling' | 'fielding'; fielding?: FieldRow[] }) {
  const stats = useMemo(() => buildTournamentStats(matches), [matches]);
  const [team, setTeam] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [batSort, setBatSort] = useState<BatSort>('runs');
  const [bowlSort, setBowlSort] = useState<BowlSort>('wickets');
  const [open, setOpen] = useState<BatRow | BowlRow | null>(null);

  const rows: any[] = kind === 'batting' ? stats.batting : kind === 'bowling' ? stats.bowling : fielding;
  const teams = useMemo(() => Array.from(new Set(rows.map(r => r.team).filter(Boolean))).sort() as string[], [rows]);
  const filtered = filterRows(rows as any, team, q) as any[];
  const list: any[] = kind === 'batting' ? sortBatting(filtered, batSort)
    : kind === 'bowling' ? sortBowling(filtered, bowlSort)
    : [...filtered].sort((a, b) => (b.catches + b.runOuts + b.stumpings) - (a.catches + a.runOuts + a.stumpings));
  const cols = kind === 'batting' ? BAT_COLS : kind === 'bowling' ? BOWL_COLS : FIELD_COLS;
  const cur = kind === 'batting' ? batSort : kind === 'bowling' ? bowlSort : '';

  const best = list[0];
  const leaderLabel = kind === 'batting' ? 'Most runs' : kind === 'bowling' ? 'Most wickets' : 'Most dismissals';
  const leaderValue = !best ? '' : kind === 'batting' ? `${best.runs} runs` : kind === 'bowling' ? `${best.wickets} wickets` : `${best.catches + best.runOuts + best.stumpings} dismissals`;
  const setSort = (k: string) => (kind === 'batting' ? setBatSort(k as BatSort) : setBowlSort(k as BowlSort));

  return (
    <View>
      {best && cur === (kind === 'batting' ? 'runs' : kind === 'bowling' ? 'wickets' : '') && (
        <View style={s.leader}>
          <Text style={s.leaderLbl}>{leaderLabel}</Text>
          <Text style={s.leaderName}>{best.name}{best.team ? ` (${best.team})` : ''}</Text>
          <Text style={s.leaderVal}>{leaderValue}</Text>
        </View>
      )}

      <TextInput style={s.search} placeholder="Search player" placeholderTextColor={COLORS.textMuted} value={q} onChangeText={setQ} />
      {teams.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          {[null, ...teams].map(t => (
            <TouchableOpacity key={t ?? 'all'} style={[s.chip, team === t && s.chipOn]} onPress={() => setTeam(t)}>
              <Text style={[s.chipTxt, team === t && s.chipTxtOn]}>{t ?? 'All teams'}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <View style={s.table}>
        <View style={[s.row, s.headRow]}>
          <Text style={[s.hCell, { width: 26 }]}>#</Text>
          <Text style={[s.hCell, { flex: 1, textAlign: 'left' }]}>Player</Text>
          {cols.map(c => c.sort ? (
            <TouchableOpacity key={c.label} style={{ width: c.w }} onPress={() => setSort(c.sort!)}>
              <Text style={[s.hCell, cur === c.sort && s.hCellOn]}>{c.label}{cur === c.sort ? ' ▼' : ''}</Text>
            </TouchableOpacity>
          ) : <Text key={c.label} style={[s.hCell, { width: c.w }]}>{c.label}</Text>)}
        </View>
        {list.length === 0 ? <Text style={s.empty}>No players found</Text> : list.map((r, i) => (
          <TouchableOpacity key={r.key} disabled={kind === 'fielding'} style={[s.row, i % 2 === 1 && s.rowAlt, i === 0 && s.rowTop]} onPress={() => setOpen(r)} activeOpacity={0.7}>
            <View style={[s.rankDot, i < 3 && { backgroundColor: MEDAL[i] }]}><Text style={[s.rankTxt, i < 3 && { color: '#000' }]}>{i + 1}</Text></View>
            <View style={{ flex: 1, paddingRight: 4 }}>
              <Text style={s.name} numberOfLines={1}>{r.name}</Text>
              {!!r.team && <Text style={s.team} numberOfLines={1}>{r.team}</Text>}
            </View>
            {cols.map(c => <Text key={c.label} style={[s.cell, { width: c.w }, (!!c.sort && c.sort === cur) && s.cellOn]}>{c.get(r)}</Text>)}
          </TouchableOpacity>
        ))}
      </View>

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <TouchableOpacity style={s.overlay} activeOpacity={1} onPress={() => setOpen(null)}>
          <View style={s.sheet}>
            {open && <>
              <Text style={s.sheetName}>{open.name}</Text>
              <Text style={s.team}>{open.team}</Text>
              {(kind === 'batting' ? batLines(open as BatRow) : bowlLines(open as BowlRow)).map(([k, v]) => (
                <View key={k} style={s.line}><Text style={s.lineK}>{k}</Text><Text style={s.lineV}>{v}</Text></View>
              ))}
            </>}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const batLines = (r: BatRow): [string, string][] => [
  ['Matches', String(r.matches)], ['Innings', String(r.innings)], ['Not outs', String(r.notOuts)], ['Runs', String(r.runs)],
  ['Balls faced', String(r.balls)], ['Highest score', `${r.highest}${r.highestNotOut ? '*' : ''}`], ['Average', fmt(r.average)],
  ['Strike rate', fmt(r.strikeRate, 1)], ['Fours', String(r.fours)], ['Sixes', String(r.sixes)],
  ['Fifties', String(r.fifties)], ['Hundreds', String(r.hundreds)], ['Ducks', String(r.ducks)],
];
const bowlLines = (r: BowlRow): [string, string][] => [
  ['Matches', String(r.matches)], ['Innings bowled', String(r.innings)], ['Overs', oversText(r.legalBalls)], ['Maidens', String(r.maidens)],
  ['Runs conceded', String(r.runs)], ['Wickets', String(r.wickets)], ['Best bowling', r.bestR === null ? '-' : `${r.bestW}/${r.bestR}`],
  ['Average', fmt(r.average)], ['Economy', fmt(r.economy)], ['Strike rate', fmt(r.strikeRate, 1)],
  ['3-wicket hauls', String(r.threeW)], ['5-wicket hauls', String(r.fiveW)], ['Wides', String(r.wides)], ['No balls', String(r.noBalls)], ['Dot balls', String(r.dots)],
];

const s = StyleSheet.create({
  leader: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.md, borderWidth: 1, borderColor: COLORS.primary + '55' },
  leaderLbl: { ...TYPE.label, color: COLORS.textSecondary },
  leaderName: { ...TYPE.bodyStrong, color: COLORS.text, marginTop: 2 },
  leaderVal: { ...TYPE.h2, color: COLORS.primary },
  search: { backgroundColor: COLORS.card2, color: COLORS.text, padding: 10, borderRadius: RADIUS.md, marginBottom: 8 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: RADIUS.round, borderWidth: 1, borderColor: COLORS.border, marginRight: 6, backgroundColor: COLORS.card },
  chipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipTxt: { ...TYPE.caption, color: COLORS.textSecondary },
  chipTxtOn: { color: COLORS.onPrimary, fontWeight: 'bold' },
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
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: SPACING.lg },
  sheet: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg },
  sheetName: { ...TYPE.title, color: COLORS.text },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: COLORS.borderSoft },
  lineK: { ...TYPE.body, color: COLORS.textSecondary },
  lineV: { ...TYPE.bodyStrong, color: COLORS.text },
});
