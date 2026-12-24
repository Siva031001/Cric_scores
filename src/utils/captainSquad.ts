// Pure rules for a captain building a tournament squad from mobile numbers.
// No Firebase here, so everything is easy to test.

export const MAX_SQUAD_SIZE = 20;
export const LOOKUPS_PER_MINUTE = 10;

/** Returns the 10-digit Indian mobile number, or null when it is not valid. */
export const normalizeMobile = (raw: string): string | null => {
  let d = (raw ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
};

/** 98******72 — the captain sees enough to confirm, not the full number. */
export const maskMobile = (m: string): string => (m.length === 10 ? `${m.slice(0, 2)}******${m.slice(8)}` : '');

export interface SquadPlayer { id: number | string; name: string; globalPlayerId?: string | null; phoneNumber?: string | null }

export type AddCheck = { ok: true } | { ok: false; reason: string };

export const checkCanAdd = (
  squad: SquadPlayer[],
  candidate: { globalPlayerId: string; phoneNumber?: string | null },
  opts: { locked: boolean; finalized: boolean; isCaptain: boolean; max?: number }
): AddCheck => {
  if (!opts.isCaptain) return { ok: false, reason: 'Only the captain of this team can change the squad.' };
  if (opts.locked) return { ok: false, reason: 'The organizer has locked the squads.' };
  if (opts.finalized) return { ok: false, reason: 'This squad is finalized.' };
  if (squad.length >= (opts.max ?? MAX_SQUAD_SIZE)) return { ok: false, reason: `A squad can have at most ${opts.max ?? MAX_SQUAD_SIZE} players.` };
  const dup = squad.some(p =>
    (p.globalPlayerId && p.globalPlayerId === candidate.globalPlayerId) ||
    (candidate.phoneNumber && p.phoneNumber && p.phoneNumber === candidate.phoneNumber));
  if (dup) return { ok: false, reason: 'This player is already in the squad.' };
  return { ok: true };
};

/** Next free numeric id inside one squad (existing ids are small integers). */
export const nextPlayerId = (squad: SquadPlayer[]): number =>
  squad.reduce((m, p) => (typeof p.id === 'number' && p.id > m ? p.id : m), -1) + 1;

/** Simple sliding-window limiter so one captain cannot scan the player list. */
export const createLookupLimiter = (max = LOOKUPS_PER_MINUTE, windowMs = 60_000) => {
  let hits: number[] = [];
  return (now = Date.now()): boolean => {
    hits = hits.filter(t => now - t < windowMs);
    if (hits.length >= max) return false;
    hits.push(now);
    return true;
  };
};
