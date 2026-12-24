import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Modal, Alert, TextInput } from 'react-native';import { getMatchHistory, canManageMatch, getPlayerPublicProfiles } from '../../utils/firebase';
import { getPartnerships } from '../../utils/matchAnalytics';
import { AdBanner } from '../../components/AdPlaceholder';
import { showInterstitial, getAdConfig } from '../../ads/AdService';
import { needsHistoryAd } from '../../ads/adConfig';
import { parseDateInput, formatDateInput, validateWindow } from '../../utils/newsWindow';
import { COLORS, RADIUS, SPACING, TYPE, SHADOW, GRADIENTS } from '../../constants/theme';
import Header from '../../components/Header';
import AppIcon from '../../components/AppIcon';

// Partnerships come from the rules engine.
//
// This screen used to carry its own ball-result parser and partnership
// reconstruction — the third copy in the codebase, and the only one that
// handled run-outs correctly. The engine now owns both, so all three views
// (Live, Scorecard, Match History) agree by construction instead of by
// three separate implementations happening to match.
const partnershipsFor = (inn: any, players: any[], match: any) =>
  getPartnerships(inn, { ...match, team1Players: players, team2Players: players }).map(p => ({
    names: p.label,
    runs: p.runs,
    balls: p.balls,
    unbeaten: p.unbeaten,
  }));

type SortKey = 'runs' | 'avg' | 'sr' | 'wickets' | 'eco' | 'bowlAvg';
type DateFilter = 'today' | 'week' | 'month60' | 'custom' | 'lifetime';
// Today, 7 days and 60 days are free of ads. Lifetime and Custom Range show one
// interstitial (when enabled in Remote Config) before the results.
const FREE_TIERS: DateFilter[] = ['today', 'week', 'month60'];

export default function MatchHistoryDetailScreen({ navigation }: any) {
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview'|'batting'|'bowling'|'fielding'>('overview');
  const [filter, setFilter] = useState<string>('all');
  const [matchTypeFilter, setMatchTypeFilter] = useState<'all'|'tournament'|'normal'>('all');
  const [ballTypeFilter, setBallTypeFilter] = useState<'all'|'Leather Ball'|'Tennis Ball'|'Turf'>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('week');
  const [showMatchTypeDropdown, setShowMatchTypeDropdown] = useState(false);
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const [showBallTypeDropdown, setShowBallTypeDropdown] = useState(false);
  const [showRangeModal, setShowRangeModal] = useState(false);
  const [rangeStartText, setRangeStartText] = useState('');
  const [rangeEndText, setRangeEndText] = useState('');
  const [range, setRange] = useState<{ start: number; end: number } | null>(null);
  const [batSort, setBatSort] = useState<SortKey>('runs');
  const [bolSort, setBolSort] = useState<SortKey>('wickets');
  // Live current name per globalPlayerId, so a post-registration rename
  // (or a former guest name) overrides whatever was frozen into each old
  // match's roster at play time. Populated once matches load; see effect below.
  const [liveNames, setLiveNames] = useState<Record<string, string>>({});

  useEffect(() => {
    getMatchHistory()
      .then(d => {
        const sorted = (d ?? []).sort((a: any, b: any) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        setMatches(sorted);
        const ids = new Set<string>();
        sorted.forEach((m: any) => {
          [m.innings1, m.innings2].forEach((inn: any) => {
            Object.values(inn?.batsmanStats ?? {}).forEach((bs: any) => { if (bs?.globalPlayerId) ids.add(bs.globalPlayerId); });
            Object.values(inn?.bowlerStats ?? {}).forEach((bw: any) => { if (bw?.globalPlayerId) ids.add(bw.globalPlayerId); });
          });
        });
        if (ids.size > 0) {
          getPlayerPublicProfiles(Array.from(ids)).then((profiles) => {
            const names: Record<string, string> = {};
            Object.entries(profiles).forEach(([id, p]: [string, any]) => { if (p?.name) names[id] = p.name; });
            setLiveNames(names);
          }).catch(() => {});
        }
      })
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={s.loadingTxt}>Loading your match history...</Text>
      </View>
    );
  }

  const handleSelectDateFilter = async (tier: DateFilter) => {
    setShowDateDropdown(false);
    if (FREE_TIERS.includes(tier)) { setDateFilter(tier); return; }
    if (tier === 'custom') { setShowRangeModal(true); return; }
    // Lifetime: one interstitial per session, then the results. Never blocks.
    await showInterstitial('lifetime_stats', 'lifetime');
    setDateFilter('lifetime');
  };

  const applyCustomRange = async () => {
    const bad = validateWindow(rangeStartText, rangeEndText);
    if (bad || !rangeStartText.trim() || !rangeEndText.trim()) {
      Alert.alert('Check the dates', bad ?? 'Enter both a start date and an end date.');
      return;
    }
    const start = parseDateInput(rangeStartText) as number;
    const end = parseDateInput(rangeEndText, true) as number;
    setShowRangeModal(false);
    // A range that only covers the recent days (inside the free window) needs no ad.
    if (needsHistoryAd(start, getAdConfig())) {
      await showInterstitial('custom_range_stats', `${start}-${end}`);
    }
    setRange({ start, end });
    setDateFilter('custom');
  };

  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const dateFilteredMatches = (() => {
    switch (dateFilter) {
      case 'today': return matches.filter((m: any) => (now - (m.createdAt ?? 0)) <= DAY);
      case 'week': return matches.filter((m: any) => (now - (m.createdAt ?? 0)) <= 7 * DAY);
      case 'month60': return matches.filter((m: any) => (now - (m.createdAt ?? 0)) <= 60 * DAY);
      case 'lifetime': return matches;
      case 'custom': return range ? matches.filter((m: any) => (m.createdAt ?? 0) >= range.start && (m.createdAt ?? 0) <= range.end) : matches;
      default: return matches.filter((m: any) => (now - (m.createdAt ?? 0)) <= 7 * DAY);
    }
  })();

  const typeFilteredMatches = matchTypeFilter === 'all'
    ? dateFilteredMatches
    : matchTypeFilter === 'tournament'
      ? dateFilteredMatches.filter((m: any) => !!m.tournamentId)
      : dateFilteredMatches.filter((m: any) => !m.tournamentId);

  const ballFilteredMatches = ballTypeFilter === 'all'
    ? typeFilteredMatches
    : typeFilteredMatches.filter((m: any) => m.ballType === ballTypeFilter);

  const formResults = typeFilteredMatches
    .filter((m: any) => m.status === 'completed')
    .slice(0, 5)
    .map((m: any) => {
      // Structured result first; the sentence is only a legacy fallback.
      const r = m.result;
      if (r) {
        if (r.resultType === 'NO_RESULT' || r.resultType === 'ABANDONED') return null;
        if (r.resultType === 'TIE') return 'T';
        // A Super Over decides who progressed, so it reads as a W or an L.
        if (r.winnerTeam) return r.winnerTeam === m.team1 ? 'W' : 'L';
        return null;
      }
      const w = m.winner ?? '';
      if (w.toLowerCase().includes('tied') || w.toLowerCase().includes('tie')) return 'T';
      if (w.includes(m.team1 + ' won')) return 'W';
      if (w.includes(m.team2 + ' won')) return 'L';
      return null;
    })
    .filter(Boolean);

  const batMap: any = {};
  ballFilteredMatches.forEach((m: any) => {
  // Check BOTH innings — whichever roster this scorer's own team appears in.
  // team1Players is always the batting-side roster of innings1, team2Players
  // is the batting-side roster of innings2 (post toss-adjustment upstream).
  [
    { inn: m.innings1, roster: m.team1Players ?? [] },
    { inn: m.innings2, roster: m.team2Players ?? [] },
  ].forEach(({ inn, roster }) => {
    if (!inn?.batsmanStats) return;
    Object.values(inn.batsmanStats).forEach((bs: any) => {
      if (!bs) return;
      const k = String(bs.playerId ?? 0);
      const player = roster.find((p: any) => String(p.id) === k);
      if (!player) return;
      // Key by globalPlayerId when available so the SAME person across
      // different teams/matches aggregates into one row, not duplicate rows.
      const key = bs.globalPlayerId ?? (k + ':' + player.name);
      if (!batMap[key]) batMap[key] = { runs: 0, balls: 0, fours: 0, sixes: 0, outs: 0, innings: 0, scores: [], name: player.name };
      batMap[key].runs += bs.runs ?? 0;
      batMap[key].balls += bs.balls ?? 0;
      batMap[key].fours += bs.fours ?? 0;
      batMap[key].sixes += bs.sixes ?? 0;
      if ((bs.balls ?? 0) > 0) { batMap[key].innings += 1; batMap[key].scores.push(bs.runs ?? 0); }
      if (bs.isOut) batMap[key].outs += 1;
      batMap[key].name = (bs.globalPlayerId && liveNames[bs.globalPlayerId]) || player.name;
    });
  });
});

  const bolMap: any = {};
    ballFilteredMatches.forEach((m: any) => {
  // Bowling roster for innings1 is team2Players; for innings2 it's team1Players.
  [
    { inn: m.innings1, roster: m.team2Players ?? [] },
    { inn: m.innings2, roster: m.team1Players ?? [] },
  ].forEach(({ inn, roster }) => {
    if (!inn?.bowlerStats) return;
    Object.values(inn.bowlerStats).forEach((bw: any) => {
      if (!bw) return;
      const k = String(bw.playerId ?? 0);
      const player = roster.find((p: any) => String(p.id) === k);
      if (!player) return;
      const key = bw.globalPlayerId ?? (k + ':' + player.name);
      if (!bolMap[key]) bolMap[key] = { overs: 0, balls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0, innings: 0, figures: [], name: player.name };
      bolMap[key].overs += bw.overs ?? 0;
      bolMap[key].balls += bw.balls ?? 0;
      bolMap[key].runs += bw.runs ?? 0;
      bolMap[key].wickets += bw.wickets ?? 0;
      bolMap[key].wides += bw.wides ?? 0;
      bolMap[key].noBalls += bw.noBalls ?? 0;
      if ((bw.overs ?? 0) > 0 || (bw.balls ?? 0) > 0) {
        bolMap[key].innings += 1;
        bolMap[key].figures.push({ w: bw.wickets ?? 0, r: bw.runs ?? 0 });
      }
      bolMap[key].name = (bw.globalPlayerId && liveNames[bw.globalPlayerId]) || player.name;
    });
  });
});

  const fieldMap: any = {};
  ballFilteredMatches.forEach((m: any) => {
    [m.innings1, m.innings2].forEach((inn: any) => {
      if (!inn?.fieldingStats) return;
      Object.values(inn.fieldingStats).forEach((fs: any) => {
        if (!fs) return;
        const name = fs.displayName ?? 'Unknown';
        if (!fieldMap[name]) fieldMap[name] = { name, catches: 0, runOuts: 0, stumpings: 0 };
        fieldMap[name].catches   += fs.catches   ?? 0;
        fieldMap[name].runOuts   += fs.runOuts   ?? 0;
        fieldMap[name].stumpings += fs.stumpings ?? 0;
      });
    });
  });
  const fieldTotals = (Object.values(fieldMap) as any[]).reduce(
    (acc: any, f: any) => ({
      catches: acc.catches + (f.catches ?? 0),
      runOuts: acc.runOuts + (f.runOuts ?? 0),
      stumpings: acc.stumpings + (f.stumpings ?? 0),
    }),
    { catches: 0, runOuts: 0, stumpings: 0 }
  );
  const fieldRows = (Object.values(fieldMap) as any[]).sort(
    (a: any, b: any) => (b.catches + b.runOuts + b.stumpings) - (a.catches + a.runOuts + a.stumpings)
  );

  const allPartnerships: any[] = [];
  ballFilteredMatches.forEach((m: any) => {
    // Process BOTH innings — team1/team1Players always corresponds to
    // whoever batted in innings1, team2/team2Players to whoever batted in
    // innings2 (same convention used throughout ScoringScreen). Previously
    // only innings1 was processed, silently dropping every partnership
    // formed while chasing.
    if (m.innings1) {
      partnershipsFor(m.innings1, m.team1Players, m).forEach((p: any) =>
        allPartnerships.push({ ...p, teamName: m.team1, opponent: m.team2, date: m.matchDate })
      );
    }
    if (m.innings2) {
      partnershipsFor(m.innings2, m.team2Players, m).forEach((p: any) =>
        allPartnerships.push({ ...p, teamName: m.team2, opponent: m.team1, date: m.matchDate })
      );
    }
  });
  const topPartnerships = [...allPartnerships].sort((a, b) => b.runs - a.runs).slice(0, 5);

  const StatRow = ({ label, value, highlight, index }: any) => (
    <View style={[
      s.statRow,
      typeof index === 'number' && index % 2 === 1 && s.statRowAlt,
      highlight && s.statRowHighlight,
    ]}>
      <Text style={s.statLbl}>{label}</Text>
      <Text style={[s.statVal, highlight && { color: COLORS.primaryLight }]}>{value ?? '-'}</Text>
    </View>
  );

  const ScoreStrip = ({ scores }: { scores: number[] }) => {
    if (!scores || scores.length === 0) return null;
    const recent = scores.slice(-8);
    return (
      <View style={s.scoreStrip}>
        {recent.map((v, i) => (
          <View key={i} style={[
            s.scoreDot,
            v >= 50 && { backgroundColor: COLORS.yellow, borderColor: COLORS.yellow },
            v >= 100 && { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
          ]}>
            <Text style={[s.scoreDotTxt, v >= 50 && { color: '#000' }]}>{v}</Text>
          </View>
        ))}
      </View>
    );
  };

  const TABS = [
    { key: 'overview', label: 'Matches',  icon: '📋' },
    { key: 'batting',  label: 'Batting',  icon: '🏏' },
    { key: 'bowling',  label: 'Bowling',  icon: '🎯' },
    { key: 'fielding', label: 'Fielding', icon: '🧤' },
  ];

  const COUNTERS = [
    { n: ballFilteredMatches.length, l: 'Total', f: 'all' },
    { n: ballFilteredMatches.filter((m: any) => m.status === 'completed').length, l: 'Done', f: 'completed' },
   ];

  const filteredMatches = filter === 'all'
    ? ballFilteredMatches
    : ballFilteredMatches.filter((m: any) => m.status === filter);

  const battingEntries = Object.entries(batMap).map(([id, bs]: any) => {
    const avg = bs.outs > 0 ? bs.runs / bs.outs : bs.runs;
    const sr = bs.balls > 0 ? (bs.runs / bs.balls) * 100 : 0;
    return [id, bs, avg, sr];
  }).sort((x: any, y: any) => {
    if (batSort === 'avg') return y[2] - x[2];
    if (batSort === 'sr') return y[3] - x[3];
    return y[1].runs - x[1].runs;
  });

  const bowlingEntries = Object.entries(bolMap).map(([id, bw]: any) => {
    const totalOv = (bw.overs ?? 0) + (bw.balls ?? 0) / 6;
    const eco = totalOv > 0 ? bw.runs / totalOv : 999;
    const bowlAvg = (bw.wickets ?? 0) > 0 ? bw.runs / bw.wickets : 999;
    return [id, bw, eco, bowlAvg];
  }).sort((x: any, y: any) => {
    if (bolSort === 'eco') return x[2] - y[2];
    if (bolSort === 'bowlAvg') return x[3] - y[3];
    return y[1].wickets - x[1].wickets;
  });

  const SortChip = ({ label, active, onPress }: any) => (
    <TouchableOpacity style={[s.sortChip, active && s.sortChipActive]} onPress={onPress} activeOpacity={0.7}>
      <Text style={[s.sortChipTxt, active && s.sortChipTxtActive]}>{label}</Text>
    </TouchableOpacity>
  );

  const SectionHeader = ({ title, subtitle }: any) => (
    <View style={s.sectionHeader}>
      {/* Colour bar anchor, matching the shared SectionHeader component's
          left accent — purely decorative, no change to title/subtitle. */}
      <View pointerEvents="none" style={s.sectionHeaderBar} />
      <View style={s.sectionHeaderTextCol}>
        <Text style={s.sectionHeaderTitle}>{title}</Text>
        {subtitle ? <Text style={s.sectionHeaderSub}>{subtitle}</Text> : null}
      </View>
    </View>
  );

  return (
    <View style={s.container}>
      <Header title="Match History" onBack={() => navigation.goBack()} rightText="Teams" onRight={() => navigation.navigate('MyTeams')} />

      <View style={s.filterBlock}>
  <View style={s.filterScrollRow}>
    {COUNTERS.map((x: any, i: number) => (
      <TouchableOpacity key={i} style={[s.filterChip, filter === x.f && s.filterChipActive]} onPress={() => setFilter(x.f)} activeOpacity={0.7}>
        <Text style={[s.filterChipTxt, filter === x.f && s.filterChipTxtActive]}>{x.l} <Text style={s.filterChipCount}>{x.n}</Text></Text>
      </TouchableOpacity>
    ))}
  </View>

  <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: SPACING.lg, marginTop: 8 }}>
    <TouchableOpacity style={s.dropdownBtn} onPress={() => setShowMatchTypeDropdown(true)}>
      <Text style={s.dropdownBtnTxt}>
        {matchTypeFilter === 'all' ? 'All Types' : matchTypeFilter === 'tournament' ? 'Tournament' : 'Normal'}
      </Text>
      <Text style={s.dropdownArrow}>▼</Text>
    </TouchableOpacity>
    <TouchableOpacity style={s.dropdownBtn} onPress={() => setShowDateDropdown(true)}>
      <Text style={s.dropdownBtnTxt}>
        {dateFilter === 'today' ? 'Today' : dateFilter === 'week' ? 'Last 7 Days' : dateFilter === 'month60' ? 'Last 60 Days' : dateFilter === 'custom' ? 'Custom Range' : 'Lifetime'}
      </Text>
      <Text style={s.dropdownArrow}>▼</Text>
    </TouchableOpacity>
    <TouchableOpacity style={s.dropdownBtn} onPress={() => setShowBallTypeDropdown(true)}>
      <Text style={s.dropdownBtnTxt}>
        {ballTypeFilter === 'all' ? 'Match Type' : ballTypeFilter}
      </Text>
      <Text style={s.dropdownArrow}>▼</Text>
    </TouchableOpacity>
  </View>

  <Modal visible={showMatchTypeDropdown} transparent animationType="fade">
    <TouchableOpacity style={s.dropdownOverlay} activeOpacity={1} onPress={() => setShowMatchTypeDropdown(false)}>
      <View style={s.dropdownMenu}>
        {(['all','tournament','normal'] as const).map(tf => (
          <TouchableOpacity key={tf} style={s.dropdownItem} onPress={() => { setMatchTypeFilter(tf); setShowMatchTypeDropdown(false); }}>
            <Text style={[s.dropdownItemTxt, matchTypeFilter === tf && { color: COLORS.primary, fontWeight: 'bold' }]}>
              {tf === 'all' ? 'All Types' : tf === 'tournament' ? 'Tournament' : 'Normal'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </TouchableOpacity>
  </Modal>

  <Modal visible={showDateDropdown} transparent animationType="fade">
    <TouchableOpacity style={s.dropdownOverlay} activeOpacity={1} onPress={() => setShowDateDropdown(false)}>
      <View style={s.dropdownMenu}>
        {([['today','Today'],['week','Last 7 Days']] as const).map(([k, l]) => (
          <TouchableOpacity key={k} style={s.dropdownItem} onPress={() => handleSelectDateFilter(k as DateFilter)}>
            <Text style={[s.dropdownItemTxt, dateFilter === k && { color: COLORS.primary, fontWeight: 'bold' }]}>{l}</Text>
          </TouchableOpacity>
        ))}
        <View style={s.dropdownDivider} />
        {([['month60','Last 60 Days'],['custom','Custom Date Range'],['lifetime','Lifetime Statistics']] as const).map(([k, l]) => (
          <TouchableOpacity key={k} style={s.dropdownItem} onPress={() => handleSelectDateFilter(k as DateFilter)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[s.dropdownItemTxt, dateFilter === k && { color: COLORS.primary, fontWeight: 'bold' }]}>{l}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </TouchableOpacity>
  </Modal>

  <Modal visible={showBallTypeDropdown} transparent animationType="fade">
    <TouchableOpacity style={s.dropdownOverlay} activeOpacity={1} onPress={() => setShowBallTypeDropdown(false)}>
      <View style={s.dropdownMenu}>
        {(['all','Leather Ball','Tennis Ball','Turf'] as const).map(bt => (
          <TouchableOpacity key={bt} style={s.dropdownItem} onPress={() => { setBallTypeFilter(bt); setShowBallTypeDropdown(false); }}>
            <Text style={[s.dropdownItemTxt, ballTypeFilter === bt && { color: COLORS.primary, fontWeight: 'bold' }]}>
              {bt === 'all' ? 'Match Type' : bt}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </TouchableOpacity>
  </Modal>
</View>

      <View style={s.tabs}>
        {TABS.map(t => (
          <TouchableOpacity key={t.key} style={[s.tab, tab === t.key && s.tabActive]} onPress={() => setTab(t.key as any)} activeOpacity={0.7}>
            <AppIcon emoji={t.icon} size={15} color={tab === t.key ? COLORS.onPrimary : COLORS.textSecondary} />
            <Text style={[s.tabTxt, tab === t.key && s.tabTxtActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {tab === 'overview' && (
          <View>
            {formResults.length > 0 && (
              <View style={s.formCard}>
                <View style={s.cardEdge} pointerEvents="none" />
                <View pointerEvents="none" style={[s.cardBlobA, { backgroundColor: GRADIENTS.violet[0] }]} />
                <View pointerEvents="none" style={[s.cardBlobB, { backgroundColor: GRADIENTS.violet[1] }]} />
                <Text style={s.formLabel}>RECENT FORM</Text>
                <View style={s.formRow}>
                  {formResults.map((r: any, i: number) => (
                    <View key={i} style={[
                      s.formPill,
                      r === 'W' && { backgroundColor: COLORS.primary },
                      r === 'L' && { backgroundColor: COLORS.red },
                      r === 'T' && { backgroundColor: COLORS.yellow },
                    ]}>
                      <Text style={[s.formPillTxt, r === 'T' && { color: '#000' }]}>{r}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {topPartnerships.length > 0 && (
              <View style={s.partnershipsBox}>
                <View style={s.cardEdge} pointerEvents="none" />
                <View pointerEvents="none" style={[s.cardBlobA, { backgroundColor: GRADIENTS.gold[0] }]} />
                <View pointerEvents="none" style={[s.cardBlobB, { backgroundColor: GRADIENTS.gold[1] }]} />
                <SectionHeader title="Best Partnerships" subtitle="Highest run-scoring pairs" />
                {topPartnerships.map((p: any, i: number) => (
                  <View key={i} style={[s.partnershipRow, i === topPartnerships.length - 1 && { borderBottomWidth: 0 }]}>
                    <View style={[s.partnershipRank, i === 0 && s.partnershipRankGold]}>
                      <Text style={[s.partnershipRankTxt, i === 0 && { color: '#000' }]}>{i + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.partnershipNames}>{p.names}</Text>
                      <Text style={s.partnershipSub}>vs {p.opponent}{p.date ? ' • ' + p.date : ''}</Text>
                    </View>
                    <Text style={s.partnershipRuns}>{p.runs}{p.unbeaten ? '*' : ''} <Text style={s.partnershipBalls}>({p.balls})</Text></Text>
                  </View>
                ))}
              </View>
            )}

            {filteredMatches.length === 0 ? (
              <View style={s.empty}>
                <View style={s.emptyDisc}>
                  <AppIcon emoji="📭" size={38} color={COLORS.textMuted} />
                </View>
                <Text style={s.emptyTxt}>{filter === 'all' ? 'No matches yet' : 'No ' + filter + ' matches'}</Text>
                <Text style={s.emptySub}>Start a new match to see it appear here.</Text>
                {filter === 'all' && (
                  <TouchableOpacity style={s.startBtn} onPress={() => navigation.navigate('NewMatch')} activeOpacity={0.85}>
                    <Text style={s.startBtnTxt}>Start New Match</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={s.matchList}>
                <SectionHeader title={filter === 'all' ? 'All Matches' : (COUNTERS.find(c => c.f === filter)?.l ?? '') + ' Matches'} subtitle={filteredMatches.length + ' match' + (filteredMatches.length !== 1 ? 'es' : '')} />
                {filteredMatches.map((m: any, i: number) => (
                  <TouchableOpacity key={m.id ?? i} style={[
                      s.matchCard,
                      m.status === 'live' && { borderLeftWidth: 3, borderLeftColor: COLORS.live },
                      m.status === 'paused' && { borderLeftWidth: 3, borderLeftColor: COLORS.warning },
                      m.status === 'completed' && { borderLeftWidth: 3, borderLeftColor: COLORS.success },
                    ]} activeOpacity={0.85}
                    onPress={async () => {
                      if (m.status !== 'live') { navigation.navigate('Scorecard', { matchId: m.id }); return; }
                      const allowed = await canManageMatch(m);
                      navigation.navigate(allowed ? 'Scoring' : 'Scorecard', { matchId: m.id });
                    }}>
                    <View style={s.cardEdge} pointerEvents="none" />
                    <View style={s.mCardTop}>
                      <Text style={s.mDate}>{m.matchDate ?? ''}</Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {m.tournamentId ? (
                          <View style={[s.mBadge, { backgroundColor: COLORS.yellow + '1f', borderColor: COLORS.yellow + '55' }]}>
                            <AppIcon emoji="🏆" size={10} color={COLORS.yellow} />
                          </View>
                        ) : null}
                        <View style={[s.mBadge, m.status === 'live' ? s.mBadgeLive : m.status === 'paused' ? s.mBadgePaused : s.mBadgeDone]}>
                          <Text style={[s.mBadgeTxt, m.status === 'live' && { color: COLORS.live }, m.status === 'paused' && { color: COLORS.warning }, m.status === 'completed' && { color: COLORS.success }]}>
                            {m.status === 'live' ? 'Live' : m.status === 'paused' ? 'Paused' : 'Done'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <Text style={s.mTeams}>{m.team1} <Text style={s.mVsInline}>vs</Text> {m.team2}</Text>
                    {m.venue ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                             <AppIcon emoji="📍" size={12} color={COLORS.textSecondary} />
                             <Text style={s.mVenue}>{m.venue}</Text>
                          </View>
                            ) : null}

                    <View style={s.mScoresBlock}>
                      <View style={s.mScoreRow}>
                        <Text style={s.mTeamName} numberOfLines={1}>{m.team1}</Text>
                        <Text style={s.mScore}>{m.innings1?.runs ?? 0}/{m.innings1?.wickets ?? 0} <Text style={s.mScoreOvers}>({m.innings1?.overs ?? 0}.{m.innings1?.balls ?? 0})</Text></Text>
                      </View>
                      <View style={s.mScoreDivider} />
                      <View style={s.mScoreRow}>
                        <Text style={s.mTeamName} numberOfLines={1}>{m.team2}</Text>
                        <Text style={s.mScore}>{m.innings2?.runs ?? 0}/{m.innings2?.wickets ?? 0} <Text style={s.mScoreOvers}>({m.innings2?.overs ?? 0}.{m.innings2?.balls ?? 0})</Text></Text>
                      </View>
                    </View>

                    {m.winner ? (
                      <View style={s.mWinnerBanner}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <AppIcon emoji="🏆" size={12} color={COLORS.yellow} />
                          <Text style={s.mWinnerTxt}>{m.winner}</Text>
                        </View>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        {tab === 'batting' && (
          <View style={s.statsArea}>
            {Object.keys(batMap).length === 0 ? (
              <View style={s.empty}>
                <View style={s.emptyDisc}>
                  <AppIcon emoji="📭" size={38} color={COLORS.textMuted} />
                </View>
                <Text style={s.emptyTxt}>No batting stats yet</Text>
                <Text style={s.emptySub}>Stats appear here after you score matches where your team bats first (team1)</Text>
              </View>
            ) : (
              <>
                <SectionHeader title="Batting Stats" subtitle={Object.keys(batMap).length + ' player' + (Object.keys(batMap).length !== 1 ? 's' : '')} />
                <View style={s.sortRow}>
                  <SortChip label="Runs" active={batSort === 'runs'} onPress={() => setBatSort('runs')} />
                  <SortChip label="Average" active={batSort === 'avg'} onPress={() => setBatSort('avg')} />
                  <SortChip label="Strike Rate" active={batSort === 'sr'} onPress={() => setBatSort('sr')} />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING.lg, gap: 12 }}>
  {battingEntries.map(([id, bs, avgN, srN]: any) => {
    const avg = bs.outs > 0 ? avgN.toFixed(1) : bs.runs > 0 ? bs.runs + '*' : '0';
    const sr = srN.toFixed(1);
    const hs = bs.scores.length > 0 ? Math.max(...bs.scores) : 0;
    const fifties  = bs.scores.filter((x: number) => x >= 50 && x < 100).length;
    const hundreds = bs.scores.filter((x: number) => x >= 100).length;
    return (
      <View key={id} style={[s.pCard, { width: 220, marginHorizontal: 0 }]}>
        <View style={s.cardEdge} pointerEvents="none" />
        <View style={s.pCardHead}>
          <View style={[s.pAvatar, SHADOW.glow(COLORS.primary)]}>
            <Text style={s.pAvatarTxt}>{(bs.name ?? 'P').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.pName} numberOfLines={1}>{bs.name}</Text>
            <Text style={s.pSub}>{bs.innings} inn</Text>
          </View>
        </View>
        <View style={s.pHighlight}>
          <View pointerEvents="none" style={[s.pHighlightTint, { backgroundColor: COLORS.primary }]} />
          <Text style={s.pHNum}>{bs.runs}</Text>
          <Text style={s.pHLbl}>RUNS</Text>
        </View>
        <View style={s.statGrid}>
          <StatRow label="SR" value={sr} highlight index={0} />
          <StatRow label="Avg" value={avg} highlight index={1} />
          <StatRow label="HS" value={hs} index={2} />
          <StatRow label="4s/6s" value={bs.fours + '/' + bs.sixes} index={3} />
        </View>
      </View>
    );
  })}
</ScrollView>
              </>
            )}
          </View>
        )}

        {tab === 'bowling' && (
          <View style={s.statsArea}>
            {Object.keys(bolMap).length === 0 ? (
              <View style={s.empty}>
                <View style={s.emptyDisc}>
                  <AppIcon emoji="📭" size={38} color={COLORS.textMuted} />
                </View>
                <Text style={s.emptyTxt}>No bowling stats yet</Text>
                <Text style={s.emptySub}>Stats appear after your team bowls in the 2nd innings</Text>
              </View>
            ) : (
              <>
                <SectionHeader title="Bowling Stats" subtitle={Object.keys(bolMap).length + ' player' + (Object.keys(bolMap).length !== 1 ? 's' : '')} />
                <View style={s.sortRow}>
                  <SortChip label="Wickets" active={bolSort === 'wickets'} onPress={() => setBolSort('wickets')} />
                  <SortChip label="Economy" active={bolSort === 'eco'} onPress={() => setBolSort('eco')} />
                  <SortChip label="Average" active={bolSort === 'bowlAvg'} onPress={() => setBolSort('bowlAvg')} />
                </View>
                {bowlingEntries.map(([id, bw, ecoN, bowlAvgN]: any) => {
                  const eco = ecoN < 999 ? ecoN.toFixed(2) : '0.00';
                  const totalBalls = (bw.overs ?? 0) * 6 + (bw.balls ?? 0);
                  const bowlSR  = (bw.wickets ?? 0) > 0 ? (totalBalls / bw.wickets).toFixed(1) : '-';
                  const bowlAvg = bowlAvgN < 999 ? bowlAvgN.toFixed(1) : '-';
                  const figs    = bw.figures ?? [];
                  const bbf     = figs.length > 0 ? [...figs].sort((a: any, b: any) => b.w - a.w || a.r - b.r)[0] : null;
                  return (
                    <View key={id} style={s.pCard}>
                      <View style={s.cardEdge} pointerEvents="none" />
                      <View style={s.pCardHead}>
                        <View style={[s.pAvatar, { backgroundColor: COLORS.red }, SHADOW.glow(COLORS.red)]}>
                          <Text style={s.pAvatarTxt}>{(bw.name ?? 'P').charAt(0).toUpperCase()}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.pName}>{bw.name}</Text>
                          <Text style={s.pSub}>{bw.innings} innings bowled</Text>
                        </View>
                        <View style={[s.pHighlight, { backgroundColor: COLORS.red + '1a', borderColor: COLORS.red }]}>
                          <View pointerEvents="none" style={[s.pHighlightTint, { backgroundColor: COLORS.red }]} />
                          <Text style={[s.pHNum, { color: COLORS.red }]}>{bw.wickets ?? 0}</Text>
                          <Text style={s.pHLbl}>WKTS</Text>
                        </View>
                      </View>
                      <View style={s.statGrid}>
                        <StatRow label="Overs"           value={(bw.overs ?? 0) + '.' + (bw.balls ?? 0)} index={0} />
                        <StatRow label="Runs Conceded"   value={bw.runs ?? 0} index={1} />
                        <StatRow label="Economy"         value={eco}    highlight={bolSort === 'eco'} index={2} />
                        <StatRow label="Bowling SR"      value={bowlSR} highlight index={3} />
                        <StatRow label="Average"         value={bowlAvg} highlight={bolSort === 'bowlAvg'} index={4} />
                        <StatRow label="Wides"           value={bw.wides ?? 0} index={5} />
                        <StatRow label="No Balls"        value={bw.noBalls ?? 0} index={6} />
                        <StatRow label="Best Bowling"    value={bbf ? bbf.w + '/' + bbf.r : '-'} highlight index={7} />
                      </View>
                    </View>
                  );
                })}
              </>
            )}
          </View>
        )}

        {tab === 'fielding' && (
          <View style={s.statsArea}>
            <SectionHeader title="Fielding Overview" />
            <View style={s.fieldSummary}>
              {[
                { icon: '🧤', label: 'Catches',   value: fieldTotals.catches,   color: COLORS.blue },
                { icon: '🏃', label: 'Run Outs',  value: fieldTotals.runOuts,   color: COLORS.orange },
                { icon: '🥅', label: 'Stumpings', value: fieldTotals.stumpings, color: COLORS.purple },
                { icon: '📋', label: 'Matches',   value: ballFilteredMatches.length, color: COLORS.primary },
              ].map((f, i) => (
                <View key={i} style={[s.fieldingBox, { borderColor: f.color + '55' }, SHADOW.glow(f.color)]}>
                  <View pointerEvents="none" style={s.cardEdge} />
                  <View pointerEvents="none" style={[s.fieldingTint, { backgroundColor: f.color }]} />
                  <View style={[s.fieldingIcon, { backgroundColor: f.color + '22' }]}>
                    <AppIcon emoji={f.icon} size={20} color={f.color} />
                  </View>
                  <Text style={[s.fieldingVal, { color: f.color }]}>{f.value}</Text>
                  <Text style={s.fieldingLbl}>{f.label}</Text>
                </View>
              ))}
            </View>

            {fieldRows.length === 0 ? (
              <View style={s.empty}>
                <View style={s.emptyDisc}>
                  <AppIcon emoji="📭" size={38} color={COLORS.textMuted} />
                </View>
                <Text style={s.emptyTxt}>No fielding stats yet</Text>
                <Text style={s.emptySub}>
                  Fielding stats are recorded when you select a fielder during Caught, Stumped, or Run Out dismissals while scoring.
                </Text>
              </View>
            ) : (
              <>
                <SectionHeader title="By Player" subtitle={fieldRows.length + ' player' + (fieldRows.length !== 1 ? 's' : '')} />
                {(fieldRows as any[]).map((f: any, i: number) => {
                  const total = (f.catches ?? 0) + (f.runOuts ?? 0) + (f.stumpings ?? 0);
                  return (
                    <View key={f.name ?? i} style={s.pCard}>
                      <View style={s.cardEdge} pointerEvents="none" />
                      <View style={s.pCardHead}>
                        <View style={[s.pAvatar, { backgroundColor: COLORS.teal }, SHADOW.glow(COLORS.teal)]}>
                          <Text style={s.pAvatarTxt}>{(f.name ?? 'F').charAt(0).toUpperCase()}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.pName}>{f.name}</Text>
                        </View>
                        <View style={[s.pHighlight, { backgroundColor: COLORS.teal + '1a', borderColor: COLORS.teal }]}>
                          <View pointerEvents="none" style={[s.pHighlightTint, { backgroundColor: COLORS.teal }]} />
                          <Text style={[s.pHNum, { color: COLORS.teal }]}>{total}</Text>
                          <Text style={s.pHLbl}>TOTAL</Text>
                        </View>
                      </View>
                      <View style={s.statGrid}>
                        <StatRow label="Catches"   value={f.catches   ?? 0} highlight={f.catches   > 0} index={0} />
                        <StatRow label="Run Outs"  value={f.runOuts   ?? 0} highlight={f.runOuts   > 0} index={1} />
                        <StatRow label="Stumpings" value={f.stumpings ?? 0} highlight={f.stumpings > 0} index={2} />
                      </View>
                    </View>
                  );
                })}
              </>
            )}
            
          </View>
        )}
        

        <View style={{ height: 40 }} />
      </ScrollView>
      <View style={s.adBar}>
        <AdBanner />
      </View>

      <Modal visible={showRangeModal} transparent animationType="fade">
        <View style={s.dropdownOverlay}>
          <View style={[s.dropdownMenu, { padding: SPACING.lg, minWidth: 280 }]}>
            <Text style={{ ...TYPE.title, color: COLORS.text, textAlign: 'center', marginBottom: SPACING.sm }}>Custom Date Range</Text>
            <TextInput style={{ backgroundColor: COLORS.card2, color: COLORS.text, padding: 12, borderRadius: RADIUS.md, marginBottom: 8 }}
              placeholder="Start date, e.g. 2026-01-01" placeholderTextColor={COLORS.textMuted}
              value={rangeStartText} onChangeText={setRangeStartText} keyboardType="numbers-and-punctuation" maxLength={10} />
            <TextInput style={{ backgroundColor: COLORS.card2, color: COLORS.text, padding: 12, borderRadius: RADIUS.md }}
              placeholder="End date, e.g. 2026-06-30" placeholderTextColor={COLORS.textMuted}
              value={rangeEndText} onChangeText={setRangeEndText} keyboardType="numbers-and-punctuation" maxLength={10} />
            <TouchableOpacity style={{ backgroundColor: COLORS.primary, padding: 14, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.md }} onPress={applyCustomRange}>
              <Text style={{ ...TYPE.button, color: COLORS.onPrimary }}>Show Statistics</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ padding: 12, alignItems: 'center' }} onPress={() => setShowRangeModal(false)}>
              <Text style={{ ...TYPE.caption, color: COLORS.textMuted }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, gap: 12 },
  loadingTxt: { ...TYPE.body, color: COLORS.textSecondary },

  // Shared 1px lit top edge, reused by every card on this screen. On a
  // near-black background this is what makes a surface read as raised —
  // cheaper and less muddy than a heavier border.
  cardEdge: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: COLORS.edgeHighlight },
  // Soft two-tone blob pair, built from plain overlapping tinted Views (no
  // gradient library) — decorates a card's top-right corner. Requires the
  // card to already have overflow:'hidden', which every card using this does.
  cardBlobA: { position: 'absolute', top: -30, right: -24, width: 100, height: 100, borderRadius: 50, opacity: 0.12 },
  cardBlobB: { position: 'absolute', top: 6, right: -46, width: 76, height: 76, borderRadius: 38, opacity: 0.10 },
  adBar: { paddingHorizontal: SPACING.lg, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.borderSoft },

  // ── Filter block ──
  filterBlock: { paddingTop: SPACING.sm, paddingBottom: 8 },
  dropdownBtn: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.borderSoft, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, ...SHADOW.sm },
  dropdownBtnTxt: { ...TYPE.caption, fontWeight: '700', color: COLORS.text },
  dropdownArrow: { color: COLORS.primaryLight, fontSize: 9 },
  dropdownOverlay: { flex: 1, backgroundColor: COLORS.scrim, justifyContent: 'center', alignItems: 'center' },
  // Menus sit on the highest surface so they detach clearly from the cards
  // behind them.
  dropdownMenu: { backgroundColor: COLORS.surface3, borderRadius: RADIUS.lg, paddingVertical: 8, minWidth: 210, borderWidth: 1, borderColor: COLORS.border, ...SHADOW.lg },
  dropdownItem: { paddingVertical: 12, paddingHorizontal: 20 },
  dropdownItemTxt: { ...TYPE.body, color: COLORS.textSecondary },
  dropdownDivider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.borderSoft, marginVertical: 4 },

  // Segmented pill track: the selected chip is a filled primary pill with dark
  // ink, the same control used on Home / My Teams / Tournament Detail.
  filterScrollRow: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.borderSoft, borderRadius: RADIUS.round, padding: 4, marginHorizontal: SPACING.lg, ...SHADOW.sm },
  filterChip: { flex: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.round, alignItems: 'center' },
  filterChipActive: { backgroundColor: COLORS.primary },
  filterChipTxt: { ...TYPE.label, fontSize: 10, color: COLORS.textSecondary },
  filterChipTxtActive: { color: COLORS.onPrimary },
  filterChipCount: { ...TYPE.numSm, fontSize: 11 },
  filterDivider: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: COLORS.borderSoft, marginHorizontal: 2 },

  // ── Tabs ──
  tabs: { flexDirection: 'row', gap: 4, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.borderSoft, borderRadius: RADIUS.round, padding: 4, marginHorizontal: SPACING.lg, marginTop: SPACING.sm, ...SHADOW.sm },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', gap: 2, borderRadius: RADIUS.round },
  tabActive: { backgroundColor: COLORS.primary },
  tabIcon: { fontSize: 15 },
  tabTxt: { ...TYPE.label, fontSize: 9, color: COLORS.textSecondary },
  tabTxtActive: { color: COLORS.onPrimary },

  scroll: { flex: 1 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingHorizontal: SPACING.lg, marginTop: SPACING.lg, marginBottom: SPACING.sm },
  sectionHeaderBar: { width: 3, height: 18, borderRadius: 2, backgroundColor: COLORS.primary },
  sectionHeaderTextCol: { flex: 1 },
  sectionHeaderTitle: { ...TYPE.h2, fontSize: 17, color: COLORS.text },
  sectionHeaderSub: { ...TYPE.caption, color: COLORS.textMuted, marginTop: 2 },

  // ── Recent form strip ──
  formCard: { marginHorizontal: SPACING.lg, marginTop: SPACING.lg, backgroundColor: COLORS.card, borderRadius: RADIUS.xl, padding: 14, borderWidth: 1, borderColor: COLORS.borderSoft, overflow: 'hidden', ...SHADOW.md },
  formLabel: { ...TYPE.label, color: COLORS.textMuted, marginBottom: SPACING.sm },
  formRow: { flexDirection: 'row', gap: 9 },
  formPill: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.borderSoft, justifyContent: 'center', alignItems: 'center', ...SHADOW.sm },
  formPillTxt: { ...TYPE.bodyStrong, fontSize: 13, color: '#fff' },


  // ── Best partnerships ──
  // Rank medallion left, the pair's names at readable body weight, and runs as
  // the heaviest figure on the row since that is what the list is sorted by.
  partnershipsBox: { marginHorizontal: SPACING.lg, marginTop: SPACING.lg, backgroundColor: COLORS.card, borderRadius: RADIUS.xl, paddingHorizontal: 14, paddingBottom: 6, borderWidth: 1, borderColor: COLORS.borderSoft, overflow: 'hidden', ...SHADOW.md },
  partnershipRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.borderSoft },
  partnershipRank: { width: 26, height: 26, borderRadius: 13, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primary + '44', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  partnershipRankGold: { backgroundColor: COLORS.yellow, borderColor: COLORS.yellow, ...SHADOW.glow(COLORS.yellow) },
  partnershipRankTxt: { ...TYPE.num, fontSize: 11, color: COLORS.primaryLight },
  partnershipNames: { ...TYPE.bodyStrong, fontSize: 13, color: COLORS.text },
  partnershipSub: { ...TYPE.caption, fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  partnershipRuns: { ...TYPE.num, fontSize: 18, color: COLORS.primaryLight },
  partnershipBalls: { ...TYPE.numSm, fontSize: 11, fontWeight: '500', color: COLORS.textMuted },

  // ── Match cards ──
  matchList: { paddingBottom: SPACING.sm },
  matchCard: { backgroundColor: COLORS.card, borderRadius: RADIUS.xl, padding: 16, marginHorizontal: SPACING.lg, marginBottom: 12, borderWidth: 1, borderColor: COLORS.borderSoft, overflow: 'hidden', ...SHADOW.md },
  mCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
  mDate: { ...TYPE.numSm, fontSize: 11, color: COLORS.textMuted },
  // Status badges use the app-wide semantics: live is COLORS.live (never red,
  // which reads as an error), done is success, paused is warning.
  mBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: RADIUS.round, borderWidth: 1, borderColor: 'transparent' },
  mBadgeLive: { backgroundColor: COLORS.live + '1f', borderColor: COLORS.live + '55' },
  mBadgeDone: { backgroundColor: COLORS.success + '1a', borderColor: COLORS.success + '44' },
  mBadgePaused: { backgroundColor: COLORS.warning + '1f', borderColor: COLORS.warning + '55' },
  mBadgeTxt: { ...TYPE.label, fontSize: 9, color: COLORS.text },
  mTeams: { ...TYPE.title, fontSize: 16, color: COLORS.text, marginBottom: 3 },
  mVsInline: { ...TYPE.body, fontSize: 13, color: COLORS.textMuted },
  mVenue: { ...TYPE.caption, color: COLORS.textSecondary },
  // Nested raised surface so the two scorelines read as a mini scoreboard
  // rather than more body text.
  mScoresBlock: { backgroundColor: COLORS.card2, borderRadius: RADIUS.md, padding: 12, marginTop: SPACING.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.borderSoft },
  mScoreRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  mTeamName: { ...TYPE.bodyStrong, fontSize: 13, color: COLORS.textSecondary, flex: 1, marginRight: 8 },
  mScore: { ...TYPE.num, fontSize: 19, color: COLORS.text },
  mScoreOvers: { ...TYPE.numSm, fontSize: 11, fontWeight: '500', color: COLORS.textMuted },
  mScoreDivider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.borderSoft, marginVertical: 3 },
  // Tinted, with a left accent rather than a filled bar: the result is
  // information, not an alert.
  mWinnerBanner: { marginTop: SPACING.sm, backgroundColor: COLORS.yellow + '14', borderRadius: RADIUS.sm, paddingVertical: 8, paddingHorizontal: 10, borderLeftWidth: 3, borderLeftColor: COLORS.yellow },
  mWinnerTxt: { ...TYPE.bodyStrong, fontSize: 12, color: COLORS.yellow, flex: 1 },

  // ── Empty states ──
  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: SPACING.xl },
  // The icon sits in a tinted disc so it anchors the block instead of floating.
  emptyDisc: { width: 76, height: 76, borderRadius: 38, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.borderSoft, justifyContent: 'center', alignItems: 'center', marginBottom: SPACING.md, ...SHADOW.sm },
  emptyIcon: { fontSize: 40, marginBottom: SPACING.sm, opacity: 0.6 },
  emptyTxt: { ...TYPE.title, color: COLORS.text, marginBottom: 6, textAlign: 'center' },
  emptySub: { ...TYPE.caption, color: COLORS.textMuted, textAlign: 'center', lineHeight: 18, maxWidth: 280 },
  startBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 26, paddingVertical: 13, borderRadius: RADIUS.round, marginTop: SPACING.md, ...SHADOW.glow(COLORS.primary) },
  startBtnTxt: { ...TYPE.button, color: COLORS.onPrimary },

  statsArea: { paddingBottom: SPACING.lg, gap: 14 },
  sortRow: { flexDirection: 'row', gap: 4, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.borderSoft, borderRadius: RADIUS.round, padding: 4, marginHorizontal: SPACING.lg, marginBottom: 2, ...SHADOW.sm },
  sortChip: { flex: 1, paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADIUS.round, alignItems: 'center' },
  sortChipActive: { backgroundColor: COLORS.primary },
  sortChipTxt: { ...TYPE.label, fontSize: 10, color: COLORS.textSecondary },
  sortChipTxtActive: { color: COLORS.onPrimary },

  // ── Player stat cards ──
  pCard: { backgroundColor: COLORS.card, borderRadius: RADIUS.xl, padding: SPACING.md, marginHorizontal: SPACING.lg, borderWidth: 1, borderColor: COLORS.borderSoft, overflow: 'hidden', ...SHADOW.md },
  pCardHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: SPACING.sm, paddingBottom: SPACING.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.borderSoft },
  pAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', ...SHADOW.sm },
  pAvatarTxt: { ...TYPE.title, color: '#fff' },
  pName: { ...TYPE.title, fontSize: 15, color: COLORS.text },
  pSub: { ...TYPE.caption, fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  // The headline figure (runs / wickets / total) is the biggest thing in the
  // card, in tabular figures so it never shifts width.
  pHighlight: { backgroundColor: COLORS.primarySoft, borderRadius: RADIUS.md, paddingVertical: 8, paddingHorizontal: 12, alignItems: 'center', borderWidth: 1, borderColor: COLORS.primary + '55', minWidth: 62, overflow: 'hidden' },
  // Soft tint circle behind the headline figure, same technique as the shared
  // StatCard component's `color` tint — decorative only.
  pHighlightTint: { position: 'absolute', top: -22, right: -22, width: 64, height: 64, borderRadius: 32, opacity: 0.16 },
  pHNum: { ...TYPE.displaySm, fontSize: 26, color: COLORS.primary },
  pHLbl: { ...TYPE.label, fontSize: 9, color: COLORS.textMuted, marginTop: 1 },

  scoreStrip: { flexDirection: 'row', gap: 6, marginBottom: 12, flexWrap: 'wrap' },
  scoreDot: { minWidth: 28, height: 24, borderRadius: RADIUS.sm, backgroundColor: COLORS.card2, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5, borderWidth: 1, borderColor: COLORS.borderSoft },
  scoreDotTxt: { ...TYPE.numSm, fontSize: 10, color: COLORS.text },

  // Label left in uppercase tracking, figure right in tabular numerals, so the
  // values form a clean right-hand column instead of ragged text.
  statGrid: { gap: 0 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.borderSoft },
  // Zebra tint and a soft highlight tint — background-only, so a dense stat
  // list reads as scannable rows without touching row height or column
  // alignment.
  statRowAlt: { backgroundColor: COLORS.card2 },
  statRowHighlight: { backgroundColor: COLORS.primarySoft },
  statLbl: { ...TYPE.colLabel, color: COLORS.textMuted },
  statVal: { ...TYPE.num, color: COLORS.text, textAlign: 'right' },

  // ── Fielding summary grid ──
  fieldSummary: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: SPACING.lg, marginBottom: 4 },
  fieldingBox: { width: '46%', backgroundColor: COLORS.card, borderRadius: RADIUS.xl, padding: 16, alignItems: 'center', borderWidth: 1, overflow: 'hidden', ...SHADOW.sm },
  // Soft tint circle behind the icon, same technique as StatCard's `color`
  // tint — decorative only, the icon/value/label are unchanged.
  fieldingTint: { position: 'absolute', top: -26, right: -26, width: 84, height: 84, borderRadius: 42, opacity: 0.16 },
  fieldingIcon: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginBottom: 9 },
  fieldingIconTxt: { fontSize: 20 },
  fieldingVal: { ...TYPE.displaySm, fontSize: 26 },
  fieldingLbl: { ...TYPE.label, fontSize: 10, color: COLORS.textSecondary, marginTop: 4 },
});
