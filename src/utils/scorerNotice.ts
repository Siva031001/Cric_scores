// Notices telling someone they were asked to score a match. Pure.

export interface ScorerNotice {
  id: string;
  title: string;
  from: string;
  createdAt: number;
  matchId?: string;
  tournamentId?: string;
  read?: boolean;
}

/** Ten digits, or null when the text is not an Indian mobile number. */
export const scorerPhone = (text: string): string | null => {
  const d = text.replace(/\D/g, '');
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
};

export const noticeList = (raw: Record<string, Omit<ScorerNotice, 'id'>> | null | undefined): ScorerNotice[] =>
  Object.entries(raw ?? {}).map(([id, n]) => ({ ...n, id })).sort((a, b) => b.createdAt - a.createdAt);

/** Where tapping a notice should go. A started match opens directly. */
export const noticeTarget = (
  n: ScorerNotice, match: { status?: string; assignedScorerPhone?: string | null } | null, myPhone: string,
): { screen: 'Scoring' | 'Scorecard' | 'TournamentDetail'; params: Record<string, string> } | null => {
  if (match && n.matchId) {
    if (match.assignedScorerPhone !== myPhone) return null; // taken away again
    return { screen: match.status === 'completed' ? 'Scorecard' : 'Scoring', params: { matchId: n.matchId } };
  }
  return n.tournamentId ? { screen: 'TournamentDetail', params: { tournamentId: n.tournamentId } } : null;
};
