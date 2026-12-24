import { normalizeMobile, maskMobile, checkCanAdd, nextPlayerId, createLookupLimiter } from '../captainSquad';

const open = { locked: false, finalized: false, isCaptain: true };

describe('captainSquad', () => {
  it('normalizes mobiles', () => {
    expect(normalizeMobile('+91 98765 43210')).toBe('9876543210');
    expect(normalizeMobile('09876543210')).toBe('9876543210');
    expect(normalizeMobile('12345')).toBeNull();
    expect(normalizeMobile('5876543210')).toBeNull();
    expect(maskMobile('9876543210')).toBe('98******10');
  });
  it('blocks duplicates, locked, finalized, non-captains and full squads', () => {
    const squad = [{ id: 0, name: 'A', globalPlayerId: 'P1', phoneNumber: '9876543210' }];
    expect(checkCanAdd(squad, { globalPlayerId: 'P2' }, open).ok).toBe(true);
    expect(checkCanAdd(squad, { globalPlayerId: 'P1' }, open).ok).toBe(false);
    expect(checkCanAdd(squad, { globalPlayerId: 'P9', phoneNumber: '9876543210' }, open).ok).toBe(false);
    expect(checkCanAdd(squad, { globalPlayerId: 'P2' }, { ...open, locked: true }).ok).toBe(false);
    expect(checkCanAdd(squad, { globalPlayerId: 'P2' }, { ...open, finalized: true }).ok).toBe(false);
    expect(checkCanAdd(squad, { globalPlayerId: 'P2' }, { ...open, isCaptain: false }).ok).toBe(false);
    expect(checkCanAdd(squad, { globalPlayerId: 'P2' }, { ...open, max: 1 }).ok).toBe(false);
  });
  it('allocates ids', () => {
    expect(nextPlayerId([])).toBe(0);
    expect(nextPlayerId([{ id: 0, name: 'a' }, { id: 4, name: 'b' }])).toBe(5);
  });
  it('limits lookups', () => {
    const ok = createLookupLimiter(3, 1000);
    expect([ok(0), ok(1), ok(2), ok(3)]).toEqual([true, true, true, false]);
    expect(ok(1500)).toBe(true);
  });
});
