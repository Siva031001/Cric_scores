// Which "My Live Stream" tab a match belongs to. Uses the match's real status
// (the same field the scoring engine writes) and the overlay setup. It never
// claims an outside video stream is on air, because the app cannot know that.
export type Bucket = 'active' | 'scheduled' | 'completed' | 'draft';

/** What the app knows about a match's broadcast. hasBroadcast = the owner saved an overlay setup for it. */
export interface BroadcastInfo { hasBroadcast: boolean; active?: boolean }

/**
 * Only matches that have a saved broadcast setup are listed. A live match with no setup is not
 * a broadcast, so it is not shown here.
 *  completed = the match finished
 *  draft     = setup saved, but switched off, or the match has not started yet
 *  scheduled = setup saved for a match marked scheduled / upcoming
 *  active    = setup saved and switched on, match live or paused
 */
export const bucketFor = (m: any, b: BroadcastInfo | null | undefined): Bucket | null => {
  if (!b?.hasBroadcast) return null;
  const done = m?.status === 'completed' || m?.matchStatus === 'COMPLETED';
  if (done) return 'completed';
  if (b.active === false) return 'draft';
  if (m?.matchStatus === 'SCHEDULED' || m?.status === 'scheduled' || m?.status === 'upcoming') return 'scheduled';
  if (m?.status === 'live' || m?.status === 'paused') return 'active';
  return 'draft';
};
