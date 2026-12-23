import { normalisePhone, parsePhoneList, maskPhone, addMany, captainAssignment, canEditSquad, toSquadEntry, MAX_SQUAD, Lookup, SquadEntry } from '../captainSquad';

const found = (phone: string, id: string, name = 'P' + id): Extract<Lookup, { status: 'FOUND' }> => ({ status: 'FOUND', phone, name, globalPlayerId: id });

describe('phone numbers', () => {
  it('normalises common Indian formats', () => {
    expect(normalisePhone('9876543210')).toBe('9876543210');
    expect(normalisePhone('+91 98765 43210')).toBe('9876543210');
    expect(normalisePhone('919876543210')).toBe('9876543210');
    expect(normalisePhone('09876543210')).toBe('9876543210');
  });
  it('rejects anything that is not a mobile number', () => {
    for (const bad of ['12345', '1234567890', '', '98765432101234', 'abcdefghij', null as any, undefined as any]) expect(normalisePhone(bad)).toBeNull();
  });
  it('parses lines, commas, semicolons and spaces; the same number in any format is kept once', () => {
    expect(parsePhoneList('9876543210\n9123456789, 9876543210;9000000001')).toEqual(['9876543210', '9123456789', '9000000001']);
    expect(parsePhoneList('98765 43210, +919876543210')).toEqual(['98765 43210']);
    expect(parsePhoneList('+91 98765 43210\n9123456789')).toEqual(['+91 98765 43210', '9123456789']);
    expect(parsePhoneList('9876543210 9123456789')).toEqual(['9876543210', '9123456789']);
    expect(parsePhoneList('12345, abc')).toEqual(['12345', 'abc']); // bad ones are kept so they can be reported
    expect(parsePhoneList('')).toEqual([]);
  });
  it('shows only the last four digits', () => {
    expect(maskPhone('9876541021')).toBe('******1021');
    expect(maskPhone('12')).toBe('******');
  });
});

describe('adding players', () => {
  it('adds registered players and reports every other outcome, creating nobody', () => {
    const squad: SquadEntry[] = [toSquadEntry(0, found('9000000001', 'G1'))];
    const { squad: next, report } = addMany(squad, [
      found('9000000002', 'G2'), found('9000000001', 'G1'), { status: 'NOT_REGISTERED', phone: '9000000003' }, { status: 'INVALID', raw: 'abc' },
    ]);
    expect(next.map((p) => p.globalPlayerId)).toEqual(['G1', 'G2']);
    expect(report).toEqual([
      { phone: '9000000002', result: 'ADDED' }, { phone: '9000000001', result: 'ALREADY_ADDED' },
      { phone: '9000000003', result: 'NOT_REGISTERED' }, { phone: 'abc', result: 'INVALID' },
    ]);
  });
  it('the same player twice in one list is added once and the repeat is reported', () => {
    const { squad, report } = addMany([], [found('9000000002', 'G2'), found('9000000002', 'G2')]);
    expect(squad).toHaveLength(1);
    expect(report.map((r) => r.result)).toEqual(['ADDED', 'DUPLICATE_IN_LIST']);
  });
  it('the roster limit cannot be bypassed, even in one big list', () => {
    const many = Array.from({ length: MAX_SQUAD + 5 }, (_, i) => found('9' + String(100000000 + i), 'G' + i));
    const { squad, report } = addMany([], many);
    expect(squad).toHaveLength(MAX_SQUAD);
    expect(report.filter((r) => r.result === 'FULL')).toHaveLength(5);
  });
  it('saved entries have the same shape the team screen uses, and ids never repeat', () => {
    const { squad } = addMany([toSquadEntry(7, found('9000000001', 'G1'))], [found('9000000002', 'G2', 'Arun')]);
    expect(squad[1]).toMatchObject({ id: 8, name: 'Arun', playerType: 'registered', globalPlayerId: 'G2', phoneNumber: '9000000002', isCaptain: false, isWicketKeeper: false });
  });
});

describe('captain access', () => {
  const t = { teamsLocked: false, captainInvites: [{ teamId: 'T1', teamName: 'Kings', inviteCode: 'X', captainUid: 'uidA' }, { teamId: 'T2', teamName: 'XI', inviteCode: 'Y' }] };
  it('finds the assigned team; nobody else, and signed-out gets nothing', () => {
    expect(captainAssignment(t, 'uidA')).toEqual({ teamId: 'T1', teamName: 'Kings' });
    expect(captainAssignment(t, 'nobody')).toBeNull();
    expect(captainAssignment(t, null)).toBeNull();
  });
  it('only the assigned captain edits, only their own team', () => {
    expect(canEditSquad(t, 'uidA', 'T1').allowed).toBe(true);
    expect(canEditSquad(t, 'uidA', 'T2').allowed).toBe(false);
    expect(canEditSquad(t, 'uidB', 'T1').allowed).toBe(false);
  });
  it('nothing is editable once teams are locked', () => {
    expect(canEditSquad({ ...t, teamsLocked: true }, 'uidA', 'T1')).toEqual({ allowed: false, reason: 'Squads are locked by the organiser' });
  });
});
