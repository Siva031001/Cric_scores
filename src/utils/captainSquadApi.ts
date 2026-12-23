// Calls to the server for the captain squad. The server does the real checks
// (assigned captain, lock, roster limit, rate limit); the app rules in captainSquad.ts
// only give quick feedback.
import { Lookup } from './captainSquad';

const call = async (name: string, data: any): Promise<any> => {
  const functionsMod = require('@react-native-firebase/functions').default;
  try {
    const { data: out } = await functionsMod().httpsCallable(name)(data);
    return out;
  } catch (e: any) {
    throw new Error(e?.message ?? 'Something went wrong. Please try again.');
  }
};

export const claimCaptainInvite = (tournamentId: string, teamId: string, inviteCode: string) =>
  call('claimCaptainInvite', { tournamentId, teamId, inviteCode });

export const lookupSquadPlayers = async (tournamentId: string, teamId: string, phones: string[]): Promise<Lookup[]> =>
  (await call('lookupSquadPlayers', { tournamentId, teamId, phones })).results as Lookup[];

export const saveCaptainSquad = (tournamentId: string, teamId: string, globalPlayerIds: string[], final: boolean) =>
  call('saveCaptainSquad', { tournamentId, teamId, globalPlayerIds, final });
