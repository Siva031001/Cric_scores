// Shared by the Cloud Functions: the Realtime Database wrapper the handlers expect,
// server time, and a safe error translator. The only place besides index files that
// touches firebase-admin.
const admin = require('firebase-admin');
const { HttpsError } = require('firebase-functions/v2/https');

function rtdb() {
  const root = admin.database();
  return {
    get: async (p) => (await root.ref(p).once('value')).val(),
    set: async (p, v) => root.ref(p).set(v),
    update: async (o) => root.ref().update(o),
    transaction: async (p, fn) => {
      const r = await root.ref(p).transaction((cur) => fn(cur));
      return { committed: r.committed, value: r.snapshot.val() };
    },
    // Registered players only. Index: players/.indexOn phoneNumber.
    findRegisteredPlayerByPhone: async (phone) => {
      const snap = await root.ref('players').orderByChild('phoneNumber').equalTo(phone).once('value');
      let found = null;
      snap.forEach((c) => { const v = c.val(); if (!found && v?.playerType === 'REGISTERED') found = { id: c.key, ...v }; return undefined; });
      return found;
    },
  };
}

const nowMs = () => Date.now(); // SERVER time, never the phone's clock
const newId = () => admin.database().ref().push().key;

const CODES = { 400: 'invalid-argument', 401: 'unauthenticated', 402: 'failed-precondition', 403: 'permission-denied', 404: 'not-found', 409: 'already-exists', 422: 'failed-precondition', 429: 'resource-exhausted', 502: 'unavailable' };

// Turns an internal error into a safe one for the app. Details stay in the logs.
function wrap(fn) {
  return async (request) => {
    try {
      return await fn(request);
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      if (e.code && CODES[e.code]) throw new HttpsError(CODES[e.code], e.message);
      console.error('function error', e.message);
      throw new HttpsError('internal', 'Something went wrong. Please try again.');
    }
  };
}

const need = (request) => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Sign in first');
  return request.auth.uid;
};

module.exports = { rtdb, nowMs, newId, wrap, need, CODES };
