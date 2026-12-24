import { useEffect, useRef, useState } from 'react';
import { onValue, ref, get } from 'firebase/database';
import { db, ensureSignedIn } from './firebase';
import Ticker from './Ticker';
import { mergeConfig, DEFAULT_CONFIG } from './config';
import { SAMPLE_MATCH } from './sampleMatch';

// URL forms:
//   ?t=<token>            permanent link made in the app's Ticker Studio. The
//                         look (template, colours, language…) is read live from
//                         overlays/<token>, so changing it needs no new link.
//   ?m=<matchId>&theme=…  the older link style; still works.
//   ?demo=1&cfg=<b64>     FREE preview with sample data (no database, no plan needed).
// Production links need ?t=<token>; the old ?m=<matchId> link style is switched off
// because it gave live data to anyone, with no plan.
function decodeCfg(b64) {
  try {
    const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function readQueryParams() {
  const p = new URLSearchParams(window.location.search);
  const hidden = (p.get('hide') || '').split(',').map((s) => s.trim()).filter(Boolean);
  return {
    token: (p.get('t') || '').trim(),
    demo: p.get('demo') === '1',
    matchId: (p.get('m') || p.get('matchId') || '').trim(),
    cfg: p.get('cfg') ? decodeCfg(p.get('cfg')) : null,
    lang: p.get('lang') || null,
    view: ['batting', 'bowling', 'summary'].includes(p.get('view')) ? p.get('view') : 'ticker',
    inn: p.get('inn') === '1' ? 1 : p.get('inn') === '2' ? 2 : null,
    legacy: {
      template: p.get('layout') === 'bar' ? 'bar' : 'classic',
      themeId: p.get('theme') || 'classic',
      show: Object.fromEntries(hidden.map((k) => [k, false])),
      sponsor: { text: p.get('sponsorText') || '', logo: p.get('sponsorLogo') || '' },
    },
  };
}

const Note = ({ children }) => (
  <div style={{ color: '#fff', fontFamily: 'monospace', padding: 12, background: 'rgba(0,0,0,0.6)', borderRadius: 6, display: 'inline-block' }}>{children}</div>
);

export default function App() {
  const [params] = useState(readQueryParams);
  const { token, cfg, lang, legacy, view, inn, demo } = params;
  const [record, setRecord] = useState(null); // overlays/<token>
  const [recordStatus, setRecordStatus] = useState(token ? 'loading' : 'none');
  const [match, setMatch] = useState(null);
  const [status, setStatus] = useState('connecting');
  const [tournamentName, setTournamentName] = useState('');
  const [connected, setConnected] = useState(true);
  const everConnectedRef = useRef(false);
  // Firebase's listener survives brief network blips and replays the last
  // value on reconnect; if it genuinely errors out we keep the last good
  // snapshot on screen rather than blanking to zeros.
  const lastGoodMatch = useRef(null);
  const [authed, setAuthed] = useState(false);
  const [authFailed, setAuthFailed] = useState(false);

  const matchId = demo ? '' : (token ? record?.matchId : '') || '';

  useEffect(() => {
    let alive = true;
    const attempt = () => ensureSignedIn().then(() => alive && setAuthed(true)).catch(() => {
      if (!alive) return;
      setAuthFailed(true);
      setTimeout(attempt, 5000); // keep retrying — OBS pages stay open for hours
    });
    attempt();
    return () => { alive = false; };
  }, []);

  // `.info/connected` is the documented way to see real connection state;
  // a per-path error callback only fires for permanent errors.
  useEffect(() => {
    if (!authed) return;
    return onValue(ref(db, '.info/connected'), (snap) => {
      const isConnected = snap.val() === true;
      if (isConnected) everConnectedRef.current = true;
      setConnected(isConnected);
    });
  }, [authed]);

  // The token record: which match + how it should look. Live, so the owner
  // can change template / colours / language during the stream.
  useEffect(() => {
    if (!token || !authed) return;
    return onValue(
      ref(db, 'overlays/' + token),
      (snap) => {
        const v = snap.val();
        setRecord(v);
        setRecordStatus(v ? 'ok' : 'missing');
      },
      () => setRecordStatus('missing')
    );
  }, [token, authed]);

  useEffect(() => {
    if (!matchId || !authed) return;
    return onValue(
      ref(db, 'matches/' + matchId),
      (snap) => {
        const val = snap.val();
        if (val) { lastGoodMatch.current = val; setMatch(val); setStatus('ok'); }
        else setStatus('not-found');
      },
      () => setStatus('disconnected')
    );
  }, [matchId, authed]);

  // Tournament name: one-time read — it doesn't change mid-match.
  useEffect(() => {
    if (!match?.tournamentId || !authed) return;
    get(ref(db, 'tournaments/' + match.tournamentId + '/name')).then((s) => setTournamentName(s.val() || '')).catch(() => {});
  }, [match?.tournamentId, authed]);

  if (!token && !demo) {
    return <Note>Use the overlay link from the Cric Scores app: Live Stream → Live Score Broadcast.</Note>;
  }
  if (demo) {
    const demoConfig = mergeConfig(lang ? { ...(cfg ?? DEFAULT_CONFIG), lang } : (cfg ?? DEFAULT_CONFIG));
    return <Ticker match={SAMPLE_MATCH} config={demoConfig} tournamentName="Sample Cup" view={view} inn={inn} connectionLost={false} />;
  }
  if (token && recordStatus === 'missing') return <Note>Overlay link not found.</Note>;
  if (token && record?.active === false) return null; // owner switched this overlay off
  if (!authed) return authFailed ? <Note>Connecting…</Note> : null;
  if ((token && recordStatus === 'loading') || (status === 'connecting' && !match)) {
    // Nothing while connecting — a spinner would end up on the broadcast.
    return null;
  }
  if (status === 'not-found') return <Note>Match "{matchId}" not found.</Note>;

  const shown = lastGoodMatch.current ?? match;
  if (!shown) return null;

  const base = cfg ?? (token ? record?.config : legacy) ?? DEFAULT_CONFIG;
  const config = mergeConfig(lang ? { ...base, lang } : base);

  return (
    <Ticker
      match={shown}
      config={config}
      tournamentName={tournamentName}
      view={view}
      inn={inn}
      connectionLost={status === 'disconnected' || (everConnectedRef.current && !connected)}
    />
  );
}
