// Firebase Web SDK init — same project as the RN app and as admin/src/main.jsx.
// This is the standard public web API key for this Firebase project (not a
// secret; Firebase's own security model is enforced by database rules, not
// by hiding this config — admin/ already ships this exact config today).
import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { getAuth, signInAnonymously } from 'firebase/auth';

const app = initializeApp({
  apiKey: 'AIzaSyCj3IUUqhOKKvfMX1OcPI_Pd7uZtXZaqLw',
  databaseURL: 'https://crik-runs-default-rtdb.asia-southeast1.firebasedatabase.app',
});

export const db = getDatabase(app);
export const auth = getAuth(app);

// The overlay is read-only and has no user of its own: it signs in
// anonymously (the same way the scoring app does) so the database rules'
// "signed-in" requirement is met. It never writes anything.
let authPromise = null;
export const ensureSignedIn = () => {
  if (!authPromise) {
    authPromise = (auth.currentUser ? Promise.resolve() : signInAnonymously(auth).then(() => undefined)).catch((e) => {
      authPromise = null; // allow a retry on the next call
      throw e;
    });
  }
  return authPromise;
};
