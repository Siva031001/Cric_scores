import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Modal } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../constants/theme';
import {
  buildTournamentStats, sortBatting, sortBowling, filterRows, fmt, oversText,
  BatRow, BowlRow, BatSort, BowlSort,
} from '../utils/tournamentStats';

const BAT_SORTS: [BatSort, string][] = [['runs', 'Runs'], ['average', 'Avg'], ['strikeRate', 'SR'], ['sixes', '6s']];
const BOWL_SORTS: [BowlSort, string][] = [['wickets', 'Wkts'], ['economy', 'Econ'], ['average', 'Avg']];

// Batting / Bowling tabs for one tournament: leader, team filter, player
// search, sorting, and a detail card with every column for a tapped player.
export default function TournamentStatsView({ matches, kind }: { matches: any[]; kind: 'batting' | 'bowling' }) {
  const stats = useMemo(() => buildTournamentStats(matches), [matches]);
  const [team, setTeam] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [batSort, setBatSort] = useState<BatSort>('runs');
  const [bowlSort, setBowlSort] = useState<BowlSort>('wickets');
  const [open, setOpen] = useState<BatRow | BowlRow | null>(null);

  const rows = kind === 'batting' ? stats.batting : stats.bowling;
  const teams = useMemo(() => Array.from(new Set(rows.map(r => r.team))).sort(), [rows]);
  const list = kind === 'batting'
    ? sortBatting(filterRows(stats.batting, team, q), batSort)
    : sortBowling(filterRows(stats.bowling, team, q), bowlSort);

  const topBat = kind === 'batting' ? sortBatting(stats.batting, 'runs')[0] : null;
  const topBowl = kind === 'bowling' ? sortBowling(stats.bowling, 'wickets')[0] : null;

  const sorts: [string, string][] = kind === 'batting' ? BAT_SORTS : BOWL_SORTS;
  const cur = kind === 'batting' ? batSort : bowlSort;

  return (
    <View>
      {(topBat || topBowl) && (
        <View style={s.leader}>
          <Text style={s.leaderLbl}>{kind === 'batting' ? 'Leading run scorer' : 'Leading wicket taker'}</Text>
          <Text style={s.leaderName}>{(topBat ?? topBowl)!.name} ({(topBat ?? topBowl)!.team})</Text>
          <Text style={s.leaderVal}>{topBat ? `${topBat.runs} runs` : `${topBowl!.wickets} wickets`}</Text>
        </View>
      )}

      <TextInput style={s.search} placeholder="Search player" placeholderTextColor={COLORS.textMuted} value={q} onChangeText={setQ} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
        {[null, ...teams].map(t => (
          <TouchableOpacity key={t ?? 'all'} style={[s.chip, team === t && s.chipOn]} onPress={() => setTeam(t)}>
            <Text style={[s.chipTxt, team === t && s.chipTxtOn]}>{t ?? 'All teams'}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={s.sortRow}>
        <Text style={s.sortLbl}>Sort</Text>
        {sorts.map(([k, label]) => (
          <TouchableOpacity key={k} style={[s.chip, cur === k && s.chipOn]} onPress={() => (kind === 'batting' ? setBatSort(k as BatSort) : setBowlSort(k as BowlSort))}>
            <Text style={[s.chipTxt, cur === k && s.chipTxtOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {list.length === 0 ? <Text style={s.empty}>No players found</Text> : list.map((r, i) => (
        <TouchableOpacity key={r.key} style={s.card} onPress={() => setOpen(r)}>
          <View style={s.head}>
            <Text style={s.rank}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.name} numberOfLines={1}>{r.name}</Text>
              <Text style={s.team} numberOfLines={1}>{r.team}</Text>
            </View>
            <Text style={s.big}>{kind === 'batting' ? (r as BatRow).runs : (r as BowlRow).wickets}</Text>
          </View>
          {kind === 'batting' ? (
            <Text style={s.sub}>Inn {(r as BatRow).innings} • Avg {fmt((r as BatRow).average)} • SR {fmt((r as BatRow).strikeRate, 1)} • HS {(r as BatRow).highest}{(r as BatRow).highestNotOut ? '*' : ''}</Text>
          ) : (
            <Text style={s.sub}>Inn {(r as BowlRow).innings} • Ov {oversText((r as BowlRow).legalBalls)} • Econ {fmt((r as BowlRow).economy)} • Best {(r as BowlRow).bestR === null ? '-' : `${(r as BowlRow).bestW}/${(r as BowlRow).bestR}`}</Text>
          )}
        </TouchableOpacity>
      ))}

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <TouchableOpacity style={s.overlay} activeOpacity={1} onPress={() => setOpen(null)}>
          <View style={s.sheet}>
            {open && <>
              <Text style={s.name}>{open.name}</Text>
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
  sortRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sortLbl: { ...TYPE.label, color: COLORS.textSecondary, marginRight: 8 },
  empty: { ...TYPE.body, color: COLORS.textMuted, textAlign: 'center', marginTop: 20 },
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, padding: 12, marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rank: { ...TYPE.label, color: COLORS.textMuted, width: 22 },
  name: { ...TYPE.bodyStrong, color: COLORS.text },
  team: { ...TYPE.caption, color: COLORS.textSecondary },
  big: { ...TYPE.h2, color: COLORS.primary },
  sub: { ...TYPE.caption, color: COLORS.textSecondary, marginTop: 6 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: SPACING.lg },
  sheet: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: COLORS.borderSoft },
  lineK: { ...TYPE.body, color: COLORS.textSecondary },
  lineV: { ...TYPE.bodyStrong, color: COLORS.text },
});
