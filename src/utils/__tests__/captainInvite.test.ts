import { planCaptainInvite } from '../captainInvite';

const make = (codes: string[]) => { let i = 0; return () => codes[Math.min(i++, codes.length - 1)]; };

describe('planCaptainInvite', () => {
  it('adds one team and one invite with a code', () => {
    const r = planCaptainInvite({ teams: [], captainInvites: [] }, ' Lions ', make(['AAA111']), 1000);
    expect(r.inviteCode).toBe('AAA111');
    expect(r.tournament.teams).toHaveLength(1);
    expect(r.tournament.teams[0].teamName).toBe('Lions');
    expect(r.tournament.captainInvites[0]).toMatchObject({ status: 'pending', inviteCode: 'AAA111', teamId: r.tournament.teams[0].teamId });
  });
  it('a second request for the same team gives the same code and no second team', () => {
    const first = planCaptainInvite({ teams: [], captainInvites: [] }, 'Lions', make(['AAA111']), 1000);
    const again = planCaptainInvite(first.tournament, 'lions ', make(['BBB222']), 2000);
    expect(again.reused).toBe(true);
    expect(again.inviteCode).toBe('AAA111');
    expect(again.tournament.teams).toHaveLength(1);
    expect(again.tournament.captainInvites).toHaveLength(1);
  });
  it('never reuses a code that is already taken in the tournament', () => {
    const t = { teams: [], captainInvites: [{ teamId: 'x', teamName: 'Other', inviteCode: 'AAA111', status: 'submitted' }] };
    expect(planCaptainInvite(t, 'Lions', make(['AAA111', 'CCC333']), 1).inviteCode).toBe('CCC333');
  });
  it('an invite that was already used does not block a new invite for the same name', () => {
    const t = { teams: [], captainInvites: [{ teamId: 'x', teamName: 'Lions', inviteCode: 'AAA111', status: 'approved' }] };
    expect(planCaptainInvite(t, 'Lions', make(['ZZZ999']), 1).reused).toBe(false);
  });
});
