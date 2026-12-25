// Run Out under "Out". One flow for every kind of delivery:
//   delivery type -> completed runs -> (who scored them, no-ball only) -> dismissed batter
//   -> end -> fielder -> next batter.
// This file only decides what the scoring engine is told. It does not score anything itself.

export type RunOutDelivery = 'NORMAL' | 'BYE' | 'LEG_BYE' | 'WIDE' | 'NO_BALL';
export type RunOutAttr = 'BATTER' | 'BYE' | 'LEG_BYE';

export const RUN_OUT_DELIVERIES: Array<{ key: RunOutDelivery; label: string; sub: string }> = [
  { key: 'NORMAL', label: 'Normal delivery', sub: 'Runs off the bat' },
  { key: 'BYE', label: 'Byes', sub: 'Extras, not against the bowler' },
  { key: 'LEG_BYE', label: 'Leg Byes', sub: 'Extras, not against the bowler' },
  { key: 'WIDE', label: 'Wide', sub: 'Wide run is added; extra runs count as wides' },
  { key: 'NO_BALL', label: 'No Ball', sub: 'No-ball run is added; extra runs go to the batter, byes or leg byes' },
];

export const RUN_OUT_MAX_RUNS = 5;
export const runOutRunOptions = (): number[] => [0, 1, 2, 3, 4, 5];

export const runsQuestion = (d: RunOutDelivery): string => {
  switch (d) {
    case 'BYE': return 'How many byes were completed?';
    case 'LEG_BYE': return 'How many leg byes were completed?';
    case 'WIDE': return 'How many extra runs were completed? (the wide run is added for you)';
    case 'NO_BALL': return 'How many runs were completed? (the no-ball run is added for you)';
    default: return 'How many runs were completed?';
  }
};

/** Only a no-ball with completed runs needs the extra "who scored them" question. */
export const needsAttribution = (d: RunOutDelivery, runs: number): boolean => d === 'NO_BALL' && runs > 0;

/** The part of the scoring action that depends on the delivery type. */
export const runOutDeliveryFields = (d: RunOutDelivery, runs: number, attr: RunOutAttr) => {
  switch (d) {
    case 'WIDE':
      return { illegalDelivery: { type: 'WIDE' as const, totalRuns: 1 + runs } };
    case 'NO_BALL':
      return { illegalDelivery: { type: 'NO_BALL' as const, totalRuns: 1 + runs, attribution: runs > 0 ? attr : ('BATTER' as RunOutAttr) } };
    case 'BYE':
      return { runsCompleted: runs, runAttribution: 'BYE' as RunOutAttr };
    case 'LEG_BYE':
      return { runsCompleted: runs, runAttribution: 'LEG_BYE' as RunOutAttr };
    default:
      return { runsCompleted: runs, runAttribution: 'BATTER' as RunOutAttr };
  }
};
