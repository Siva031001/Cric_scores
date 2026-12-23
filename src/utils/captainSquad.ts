// Captain squad rules. Pure functions (no database calls), so they can be tested.
// A registered mobile number is the player's user-facing ID. The stable player record
// (globalPlayerId) is found from the phone and is never created for an unknown number.

export const MAX_SQUAD = 15;

export type SquadEntry = {
  id: number; name: string; role: string; battingStyle: string; bowlingStyle: string;
  isCaptain: boolean; isWicketKeeper: boolean; playerType: 'registered'; phoneNumber: string; globalPlayerId: string;
};

export type Lookup =
  | { status: 'FOUND'; phone: string; name: string; globalPlayerId: string; role?: string; battingStyle?: string; bowlingStyle?: string }
  | { status: 'NOT_REGISTERED'; phone: string }
  | { status: 'INVALID'; raw: string };

/** 10-digit Indian mobile. A leading 91 or 0 is dropped. Returns null for anything else. */
export function normalisePhone(raw: string): string | null {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length === 10 && /^[6-9]/.test(d) ? d : null;
}

/**
 * Splits a pasted list into numbers. Lines, commas and semicolons separate numbers. A chunk like
 * "98765 43210" or "+91 98765 43210" is ONE number written with spaces. A chunk is split on spaces
 * only when every piece is a whole number by itself ("9876543210 9123456789"). The same number
 * in different formats is kept once, in order.
 */
export function parsePhoneList(text: string): string[] {
  const chunks = String(text ?? '').split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  const keep = (raw: string) => {
    const key = normalisePhone(raw) ?? raw;
    if (!seen.has(key)) { seen.add(key); out.push(raw); }
  };
  for (const chunk of chunks) {
    if (normalisePhone(chunk)) { keep(chunk); continue; }
    const pieces = chunk.split(/\s+/).filter(Boolean);
    if (pieces.length > 1 && pieces.every((x) => normalisePhone(x))) pieces.forEach(keep);
    else keep(chunk); // reported as INVALID later, not silently dropped
  }
  return out;
}

/** Last four digits only: ******1021. */
export function maskPhone(phone: string): string {
  const d = String(phone ?? '').replace(/\D/g, '');
  return d.length >= 4 ? '******' + d.slice(-4) : '******';
}

export type AddResult = 'ADDED' | 'ALREADY_ADDED' | 'DUPLICATE_IN_LIST' | 'NOT_REGISTERED' | 'INVALID' | 'FULL';

export function toSquadEntry(id: number, lk: Extract<Lookup, { status: 'FOUND' }>): SquadEntry {
  return {
    id, name: lk.name, role: lk.role ?? 'Batter', battingStyle: lk.battingStyle ?? 'Right Hand', bowlingStyle: lk.bowlingStyle ?? '',
    isCaptain: false, isWicketKeeper: false, playerType: 'registered', phoneNumber: lk.phone, globalPlayerId: lk.globalPlayerId,
  };
}

/** Adds many lookups at once and says what happened to each. Never goes above MAX_SQUAD, never creates anyone. */
export function addMany(squad: SquadEntry[], lookups: Lookup[]): { squad: SquadEntry[]; report: Array<{ phone: string; result: AddResult }> } {
  const next = [...squad];
  const report: Array<{ phone: string; result: AddResult }> = [];
  const addedNow = new Set<string>();
  let nextId = next.reduce((m, p) => Math.max(m, p.id), -1) + 1;
  for (const lk of lookups) {
    if (lk.status === 'INVALID') { report.push({ phone: lk.raw, result: 'INVALID' }); continue; }
    if (lk.status === 'NOT_REGISTERED') { report.push({ phone: lk.phone, result: 'NOT_REGISTERED' }); continue; }
    if (addedNow.has(lk.globalPlayerId)) { report.push({ phone: lk.phone, result: 'DUPLICATE_IN_LIST' }); continue; }
    if (next.some((p) => p.globalPlayerId === lk.globalPlayerId || p.phoneNumber === lk.phone)) { report.push({ phone: lk.phone, result: 'ALREADY_ADDED' }); continue; }
    if (next.length >= MAX_SQUAD) { report.push({ phone: lk.phone, result: 'FULL' }); continue; }
    next.push(toSquadEntry(nextId++, lk));
    addedNow.add(lk.globalPlayerId);
    report.push({ phone: lk.phone, result: 'ADDED' });
  }
  return { squad: next, report };
}

/** The team a captain is assigned to, from the invite they claimed. */
export function captainAssignment(tournament: any, uid: string | null | undefined): { teamId: string; teamName: string } | null {
  if (!uid) return null;
  const inv = (tournament?.captainInvites ?? []).find((i: any) => i.captainUid === uid);
  return inv ? { teamId: inv.teamId, teamName: inv.teamName } : null;
}

/** Only the assigned captain, only for their own team, and not once the organiser has locked teams. */
export function canEditSquad(tournament: any, uid: string | null | undefined, teamId: string): { allowed: boolean; reason?: string } {
  if (tournament?.teamsLocked) return { allowed: false, reason: 'Squads are locked by the organiser' };
  const a = captainAssignment(tournament, uid);
  if (!a || a.teamId !== teamId) return { allowed: false, reason: 'Only the assigned captain can edit this squad' };
  return { allowed: true };
}
