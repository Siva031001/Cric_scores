// Tournament batting and bowling tables, built from the completed matches of
// ONE tournament. Pure functions: matches in, rows out. Because the rows are
// rebuilt from each match's stored innings every time, Undo Ball / Edit Ball
// corrections show up without any double counting.

export interface BatRow {
  key: string; name: string; team: string;
  matches: number; innings: number; notOuts: number; runs: number; balls: number;
  highest: number; highestNotOut: boolean;
  average: number | null; strikeRate: number | null;
  fours: number; sixes: number; fifties: number; hundreds: number; ducks: number;
}

export interface BowlRow {
  key: string; name: string; team: string;
  matches: number; innings: number; legalBalls: number; maidens: number; runs: number; wickets: number;
  bestW: number; bestR: number | null;
  average: number | null; economy: number | null; strikeRate: number | null;
  threeW: number; fiveW: number; wides: number; noBalls: number; dots: number;
}

/** Overs as 'overs.balls' from legal balls (3.4 means 3 overs 4 balls, not 3.4 decimal). */
export const oversText = (legalBalls: number): string => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

export function buildTournamentStats(matches: any[]): { batting: BatRow[]; bowling: BowlRow[] } {
  const bat: Record<string, BatRow & { _m: Set<string> }> = {};
  const bowl: Record<string, BowlRow & { _m: Set<string>; _bestSet: boolean }> = {};

  (matches ?? []).forEach((m, mi) => {
    const mid = String(m?.matchId ?? m?.id ?? mi);
    const sides = [
      { inn: m.innings1, batRoster: m.team1Players ?? [], bowlRoster: m.team2Players ?? [], batTeam: m.team1, bowlTeam: m.team2 },
      { inn: m.innings2, batRoster: m.team2Players ?? [], bowlRoster: m.team1Players ?? [], batTeam: m.team2, bowlTeam: m.team1 },
    ];
    sides.forEach(({ inn, batRoster, bowlRoster, batTeam, bowlTeam }) => {
      if (!inn) return;
      const nameOf = (gid: any, pid: any, roster: any[]) =>
        (gid ? [...batRoster, ...bowlRoster].find((p: any) => p.globalPlayerId === gid)?.name : roster.find((p: any) => p.id === pid)?.name) ?? 'Player';

      Object.values(inn.batsmanStats ?? {}).forEach((bs: any) => {
        if (!bs || !((bs.balls ?? 0) > 0 || bs.isOut)) return; // did not bat
        const key = bs.globalPlayerId ?? `local:${bs.playerId}:${batTeam}`;
        const r = (bat[key] ??= { key, name: '', team: '', matches: 0, innings: 0, notOuts: 0, runs: 0, balls: 0, highest: 0, highestNotOut: false, average: null, strikeRate: null, fours: 0, sixes: 0, fifties: 0, hundreds: 0, ducks: 0, _m: new Set() });
        const runs = bs.runs ?? 0;
        r.name = nameOf(bs.globalPlayerId, bs.playerId, batRoster); r.team = batTeam;
        r._m.add(mid); r.innings += 1; r.runs += runs; r.balls += bs.balls ?? 0;
        r.fours += bs.fours ?? 0; r.sixes += bs.sixes ?? 0;
        if (!bs.isOut) r.notOuts += 1;
        if (runs > r.highest || (runs === r.highest && !bs.isOut)) { r.highest = runs; r.highestNotOut = !bs.isOut; }
        if (runs >= 100) r.hundreds += 1; else if (runs >= 50) r.fifties += 1;
        if (bs.isOut && runs === 0) r.ducks += 1;
      });

      Object.values(inn.bowlerStats ?? {}).forEach((bw: any) => {
        if (!bw) return;
        const legal = (bw.overs ?? 0) * 6 + (bw.balls ?? 0);
        if (legal === 0 && !(bw.wides || bw.noBalls)) return;
        const key = bw.globalPlayerId ?? `local:${bw.playerId}:${bowlTeam}`;
        const r = (bowl[key] ??= { key, name: '', team: '', matches: 0, innings: 0, legalBalls: 0, maidens: 0, runs: 0, wickets: 0, bestW: 0, bestR: null, average: null, economy: null, strikeRate: null, threeW: 0, fiveW: 0, wides: 0, noBalls: 0, dots: 0, _m: new Set(), _bestSet: false });
        const w = bw.wickets ?? 0, runs = bw.runs ?? 0;
        r.name = nameOf(bw.globalPlayerId, bw.playerId, bowlRoster); r.team = bowlTeam;
        r._m.add(mid); r.innings += 1; r.legalBalls += legal; r.maidens += bw.maidens ?? 0; r.runs += runs; r.wickets += w;
        r.wides += bw.wides ?? 0; r.noBalls += bw.noBalls ?? 0; r.dots += bw.dots ?? 0;
        if (w >= 5) r.fiveW += 1; else if (w >= 3) r.threeW += 1;
        if (!r._bestSet || w > r.bestW || (w === r.bestW && runs < (r.bestR ?? Infinity))) { r.bestW = w; r.bestR = runs; r._bestSet = true; }
      });
    });
  });

  const batting = Object.values(bat).map(({ _m, ...r }) => ({
    ...r, matches: _m.size,
    average: ratio(r.runs, r.innings - r.notOuts),
    strikeRate: (() => { const v = ratio(r.runs * 100, r.balls); return v; })(),
  }));
  const bowling = Object.values(bowl).map(({ _m, _bestSet, ...r }) => ({
    ...r, matches: _m.size,
    average: ratio(r.runs, r.wickets),
    economy: ratio(r.runs * 6, r.legalBalls),
    strikeRate: ratio(r.legalBalls, r.wickets),
  }));
  return { batting, bowling };
}

export type BatSort = 'runs' | 'average' | 'strikeRate' | 'sixes';
export type BowlSort = 'wickets' | 'economy' | 'average';

const num = (v: number | null, empty: number) => (v === null ? empty : v);

export const sortBatting = (rows: BatRow[], by: BatSort): BatRow[] =>
  [...rows].sort((a, b) => num(b[by] as any, -1) - num(a[by] as any, -1) || b.runs - a.runs || a.name.localeCompare(b.name));

/** Lower is better for economy and average; undefined (null) values go last. */
export const sortBowling = (rows: BowlRow[], by: BowlSort): BowlRow[] =>
  [...rows].sort((a, b) => {
    if (by === 'wickets') return b.wickets - a.wickets || num(a.economy, 1e9) - num(b.economy, 1e9) || a.name.localeCompare(b.name);
    return num(a[by], 1e9) - num(b[by], 1e9) || b.wickets - a.wickets;
  });

export const filterRows = <T extends { name: string; team: string }>(rows: T[], team: string | null, q: string): T[] => {
  const s = q.trim().toLowerCase();
  return rows.filter(r => (!team || r.team === team) && (!s || r.name.toLowerCase().includes(s)));
};

export const fmt = (v: number | null, d = 2): string => (v === null ? '-' : v.toFixed(d));
