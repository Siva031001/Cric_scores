// Reporting and blocking for News Feed posters. Pure functions.

export const REPORT_REASONS: [string, string][] = [
  ['offensive', 'Offensive or abusive'],
  ['spam', 'Spam or advertising'],
  ['false', 'False or misleading'],
  ['other', 'Something else'],
];

/** What one person has chosen not to see: posters they reported and accounts they blocked. */
export interface HiddenContent {
  posts?: Record<string, boolean>;
  users?: Record<string, boolean>;
}

export const withoutHidden = <T extends { id: string; createdBy: string }>(posts: T[], hidden: HiddenContent): T[] =>
  posts.filter((p) => !hidden.posts?.[p.id] && !hidden.users?.[p.createdBy]);

/** "3 reports: offensive, spam" for admins, or '' when there are none. */
export const reportSummary = (reports: Record<string, { reason: string }> | undefined): string => {
  const list = Object.values(reports ?? {});
  if (!list.length) return '';
  const reasons = Array.from(new Set(list.map((r) => r.reason))).sort().join(', ');
  return `${list.length} report${list.length > 1 ? 's' : ''}: ${reasons}`;
};
