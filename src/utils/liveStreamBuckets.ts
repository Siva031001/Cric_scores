// Which "My Live Stream" tab a match belongs to. Uses the match's real status
// (the same field the scoring engine writes) and the overlay setup. It never
// claims an outside video stream is on air, because the app cannot know that.
export type Bucket = 'active' | 'scheduled' | 'completed' | 'draft';

export const bucketFor = (m: any, overlay: { active?: boolean } | null | undefined): Bucket | null => {
  const done = m?.status === 'completed' || m?.matchStatus === 'COMPLETED';
  if (done) return 'completed';
  // A broadcast set up but switched off, on a match that is not finished = draft.
  if (overlay && overlay.active === false) return 'draft';
  if (m?.matchStatus === 'SCHEDULED' || m?.status === 'scheduled' || m?.status === 'upcoming') return 'scheduled';
  if (m?.status === 'live' || m?.status === 'paused') return 'active';
  return null;
};
