// Match highlights, found by reading a match's ball history. Read-only: it
// never writes anything and has no effect on scoring. The "AI" part (a short
// written story) is the existing generateMatchSummary function; the moments
// themselves are found by plain rules so they are fast, free and predictable.

export type HighlightKind = 'FOUR' | 'SIX' | 'WICKET' | 'HAT_TRICK' | 'FIFTY' | 'HUNDRED' | 'BIG_OVER' | 'RESULT';

export interface Highlight {
  kind: HighlightKind;
  innings: 1 | 2 | null;
  /** "12.3" — over.ball, or null when it is not tied to one delivery. */
  over: string | null;
  /** Team score right after the moment, e.g. "87/3". */
  score: string | null;
  text: string;
  /** Higher = more important; used to pick a short "top moments" list. */
  weight: number;
}

const WEIGHT: Record<HighlightKind, number> = { RESULT: 100, HUNDRED: 90, HAT_TRICK: 85, FIFTY: 70, WICKET: 60, SIX: 50, BIG_OVER: 45, FOUR: 30 };

export const isWicketToken = (r: string) => r === 'W' || r === 'W(RO)' || /^\d+W\(RO\)$/.test(r);

/** Runs a ball added to the team total (same tokens the engine writes). */
export const runsFromToken = (r: string): number => {
  if (isWicketToken(r)) return Number(r.match(/^(\d+)W/)?.[1] ?? 0);
  if (r.startsWith('WD')) return 1 + (Number(r.slice(2)) || 0);
  if (r.startsWith('NB')) return 1 + (Number(r.slice(2)) || 0);
  if (r.startsWith('LB')) return Number(r.slice(2)) || 0;
  if (r.startsWith('PEN')) return Number(r.slice(3)) || 5;
  if (r.startsWith('B')) return Number(r.slice(1)) || 0;
  const n = Number(r);
  return Number.isFinite(n) ? n : 0;
};

const isLegal = (r: string) => !r.startsWith('WD') && !r.startsWith('NB') && !r.startsWith('PEN');
const nameOf = (players: any[] | undefined, id: number | undefined) =>
  players?.find((p) => p.id === id)?.name ?? (id != null ? `Player ${id + 1}` : 'A batter');

const inningsHighlights = (match: any, no: 1 | 2): Highlight[] => {
  const inn = no === 1 ? match.innings1 : match.innings2;
  if (!inn) return [];
  const batP = no === 1 ? match.team1Players : match.team2Players;
  const bolP = no === 1 ? match.team2Players : match.team1Players;
  const out: Highlight[] = [];
  const add = (kind: HighlightKind, over: string | null, score: string | null, text: string) =>
    out.push({ kind, innings: no, over, score, text, weight: WEIGHT[kind] });

  let runs = 0;
  let wkts = 0;
  const overRuns = new Map<number, number>();
  const wicketBowlers: Array<string | null> = []; // bowler of each consecutive wicket ball
  let consecutive: number[] = [];
  const batterRuns = new Map<number, number>();
  const milestones = new Set<string>();

  for (const b of inn.ballHistory ?? []) {
    if (!b || b.type === 'NEW_BATSMAN' || typeof b.result !== 'string') continue;
    const r: string = b.result;
    const r0 = runsFromToken(r);
    runs += r0;
    const ov = b.over != null ? `${b.over}.${(b.ball ?? 0) + 1}` : null;
    if (b.over != null) overRuns.set(b.over, (overRuns.get(b.over) ?? 0) + r0);

    if (isWicketToken(r)) {
      wkts += 1;
      const who = nameOf(batP, b.batsmanId);
      const stat = inn.batsmanStats?.[`p${b.batsmanId}`];
      const how = stat?.dismissalType ? String(stat.dismissalType).replace(/_/g, ' ').toLowerCase() : 'out';
      add('WICKET', ov, `${runs}/${wkts}`, `${who} is out (${how})${b.fielderName && b.fielderName !== 'Skip' ? ` — ${b.fielderName}` : ''}`);
      consecutive.push(b.bowlerId ?? -1);
      if (consecutive.length >= 3 && consecutive.slice(-3).every((x) => x === consecutive[consecutive.length - 1] && x !== -1)) {
        add('HAT_TRICK', ov, `${runs}/${wkts}`, `Hat-trick for ${nameOf(bolP, b.bowlerId)}!`);
      }
    } else if (isLegal(r)) {
      consecutive = [];
    }

    // Runs off the bat only: plain digits (an "NB2" mixes bat and extras).
    if (/^\d+$/.test(r)) {
      const id = b.batsmanId as number;
      const before = batterRuns.get(id) ?? 0;
      const after = before + Number(r);
      batterRuns.set(id, after);
      const mark = (n: number, kind: HighlightKind, label: string) => {
        const key = `${id}-${n}`;
        if (before < n && after >= n && !milestones.has(key)) {
          milestones.add(key);
          add(kind, ov, `${runs}/${wkts}`, `${nameOf(batP, id)} reaches ${label}`);
        }
      };
      mark(50, 'FIFTY', 'a half-century (50)');
      mark(100, 'HUNDRED', 'a century (100)');
      if (r === '6') add('SIX', ov, `${runs}/${wkts}`, `SIX! ${nameOf(batP, id)}`);
      else if (r === '4') add('FOUR', ov, `${runs}/${wkts}`, `FOUR! ${nameOf(batP, id)}`);
    }
  }

  overRuns.forEach((n, over) => {
    if (n >= 15) add('BIG_OVER', `${over + 1}`.concat('.0'), null, `Big over: ${n} runs came in over ${over + 1}`);
  });
  return out;
};

/** All highlights for a match in the order they happened (result last). */
export const buildHighlights = (match: any): Highlight[] => {
  if (!match) return [];
  const list = [...inningsHighlights(match, 1), ...inningsHighlights(match, 2)];
  if (match.status === 'completed' && (match.winner || match.result?.text)) {
    list.push({ kind: 'RESULT', innings: null, over: null, score: null, text: match.result?.text ?? `${match.winner} won`, weight: WEIGHT.RESULT });
  }
  return list;
};

/** The N most important moments, still in match order. */
export const topMoments = (all: Highlight[], n = 8): Highlight[] => {
  const keep = new Set([...all].sort((a, b) => b.weight - a.weight).slice(0, n));
  return all.filter((h) => keep.has(h));
};

export const highlightsToText = (match: any, list: Highlight[]): string => {
  const lines = [`🏏 ${match?.team1} vs ${match?.team2} — Highlights`, ''];
  list.forEach((h) => {
    const icon = h.kind === 'SIX' ? '6️⃣' : h.kind === 'FOUR' ? '4️⃣' : h.kind === 'WICKET' ? '❌' : h.kind === 'RESULT' ? '🏆' : '⭐';
    lines.push(`${icon} ${h.over ? `(${h.innings === 2 ? '2nd' : '1st'} inn ${h.over}) ` : ''}${h.text}${h.score ? ` — ${h.score}` : ''}`);
  });
  return lines.join('\n');
};
