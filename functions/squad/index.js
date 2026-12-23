// Cloud Functions for the captain squad. The logic is in squad.js (tested); this file
// only connects it to Firebase.
const { onCall } = require('firebase-functions/v2/https');
const { rtdb, nowMs, wrap, need } = require('../shared/rtdb');
const squad = require('./squad');

exports.claimCaptainInvite = onCall(wrap(async (request) => {
  const uid = need(request);
  const { tournamentId, teamId, inviteCode } = request.data ?? {};
  return squad.claimInvite({ uid, tournamentId: String(tournamentId || ''), teamId: String(teamId || ''), inviteCode: String(inviteCode || ''), db: rtdb(), now: nowMs() });
}));

exports.lookupSquadPlayers = onCall(wrap(async (request) => {
  const uid = need(request);
  const { tournamentId, teamId, phones } = request.data ?? {};
  return squad.lookupPlayers({ uid, tournamentId: String(tournamentId || ''), teamId: String(teamId || ''), phones, db: rtdb(), now: nowMs() });
}));

exports.saveCaptainSquad = onCall(wrap(async (request) => {
  const uid = need(request);
  const { tournamentId, teamId, globalPlayerIds, final } = request.data ?? {};
  return squad.saveSquad({ uid, tournamentId: String(tournamentId || ''), teamId: String(teamId || ''), globalPlayerIds, final: !!final, db: rtdb(), now: nowMs() });
}));
