// My Live Stream tabs. A match is placed by its REAL status, so the tab can never
// disagree with the match, and there is no second "stream record" to keep in step.
//
//   Active    = a match in progress (live or paused) with its opening players chosen
//   Scheduled = a match planned for later
//   Completed = a finished match
//   Draft     = a match that was started but not finalised (no opening batters yet),
//               or one with an unknown status
//
// "Active" means the MATCH is in progress. The app does not host video, so it never
// claims an external stream is running.

export type Bucket = 'active' | 'scheduled' | 'completed' | 'draft';

const inningsStarted = (m: any): boolean => {
  const inn = m?.currentInnings === 2 ? m?.innings2 : m?.innings1;
  return !!inn && typeof inn.strikerId === 'number' && inn.strikerId >= 0;
};

export function bucketOf(m: any): Bucket {
  const st = String(m?.status ?? '').toLowerCase();
  if (st === 'completed') return 'completed';
  if (st === 'scheduled' || st === 'upcoming') return 'scheduled';
  if (st === 'live' || st === 'paused') return inningsStarted(m) ? 'active' : 'draft';
  return 'draft';
}

export function bucketMatches(list: any[]): Record<Bucket, any[]> {
  const out: Record<Bucket, any[]> = { active: [], scheduled: [], completed: [], draft: [] };
  const seen = new Set<string>();
  for (const m of list ?? []) {
    if (!m) continue;
    const key = String(m.id ?? m.matchId ?? '');
    if (key) { if (seen.has(key)) continue; seen.add(key); } // the same match is never listed twice
    out[bucketOf(m)].push(m);
  }
  const t = (m: any) => m.startedAt ?? m.createdAt ?? 0;
  out.active.sort((a, b) => t(b) - t(a));
  out.completed.sort((a, b) => t(b) - t(a));
  out.draft.sort((a, b) => t(b) - t(a));
  out.scheduled.sort((a, b) => (a.dateMs ?? a.createdAt ?? 0) - (b.dateMs ?? b.createdAt ?? 0)); // soonest first
  return out;
}
