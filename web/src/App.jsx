import { useEffect, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { db, ensureSignedIn } from './firebase';
import Ticker from './Ticker';
import { mergeConfig, DEFAULT_CONFIG } from './config';
import { sampleFor } from './sample';

// URL forms:
//   ?t=<token>            permanent link made in the app's Ticker Studio. The
//                         look (template, colours, language…) is read live from
//                         overlays/<token>, so changing it needs no new link.
//   ?m=<matchId>&theme=…  the older link style; still works.
//   &preview=1&cfg=<b64>  the app's live preview — settings come from the URL.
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
    matchId: (p.get('m') || p.get('matchId') || '').trim(),
    cfg: p.get('cfg') ? decodeCfg(p.get('cfg')) : null,
    preview: p.get('preview') === '1',
    sample: p.get('sample') || '',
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
  const { token, cfg, lang, legacy, view, inn, preview, sample } = params;

  // FREE PREVIEW: sample data only. No sign-in, no database, nothing real is read,
  // so it is available before (and after) buying a plan.
  if (preview) {
    const config = mergeConfig(lang ? { ...(cfg ?? DEFAULT_CONFIG), lang } : cfg ?? DEFAULT_CONFIG);
    return <Ticker match={sampleFor(sample)} config={config} tournamentName="" view={view} inn={inn} connectionLost={false} />;
  }
  // The old "?m=<match id>" links read the scorer's raw match for free. They are retired:
  // production overlays now need a plan, and come from the app as "?t=<token>".
  if (!token) {
    return <Note>Open Live Stream → Live Score Broadcast in the app to get your overlay link.</Note>;
  }
  return <ProductionOverlay token={token} cfg={cfg} lang={lang} legacy={legacy} view={view} inn={inn} />;
}

// PRODUCTION: reads only overlayFeed/<token>, which the server keeps filled while
// the owner has a valid plan for the match, and removes the moment it ends.
function ProductionOverlay({ token, cfg, lang, legacy, view, inn }) {
  const [record, setRecord] = useState(null); // overlays/<token>: look + on/off
  const [recordStatus, setRecordStatus] = useState('loading');
  const [feed, setFeed] = useState(null);
  const [feedStatus, setFeedStatus] = useState('connecting'); // connecting | ok | locked | disconnected
  const [connected, setConnected] = useState(true);
  const everConnectedRef = useRef(false);
  const [authed, setAuthed] = useState(false);
  const [authFailed, setAuthFailed] = useState(false);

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

  // `.info/connected` is the documented way to see the real connection state.
  useEffect(() => {
    if (!authed) return;
    return onValue(ref(db, '.info/connected'), (snap) => {
      const isConnected = snap.val() === true;
      if (isConnected) everConnectedRef.current = true;
      setConnected(isConnected);
    });
  }, [authed]);

  useEffect(() => {
    if (!authed) return;
    return onValue(
      ref(db, 'overlays/' + token),
      (snap) => { const v = snap.val(); setRecord(v); setRecordStatus(v ? 'ok' : 'missing'); },
      () => setRecordStatus('missing')
    );
  }, [token, authed]);

  useEffect(() => {
    if (!authed) return;
    return onValue(
      ref(db, 'overlayFeed/' + token),
      (snap) => {
        const v = snap.val();
        // An empty feed means the server ended access (plan over, refunded, match
        // finished, link off). Show nothing — never the last score.
        if (v) { setFeed(v); setFeedStatus('ok'); } else { setFeed(null); setFeedStatus('locked'); }
      },
      // A read error is a connection problem: keep the last good score on screen.
      () => setFeedStatus((cur) => (cur === 'ok' ? 'disconnected' : 'locked'))
    );
  }, [token, authed]);

  const lastGood = useRef(null);
  if (feed) lastGood.current = feed;

  if (recordStatus === 'missing') return <Note>Overlay link not found.</Note>;
  if (record?.active === false) return null; // owner switched this overlay off
  if (!authed) return authFailed ? <Note>Connecting…</Note> : null;
  if (recordStatus === 'loading' || feedStatus === 'connecting') return null; // nothing on the broadcast while connecting
  if (feedStatus === 'locked') return null; // no plan / ended: the graphic simply is not drawn
  const shown = feed ?? (feedStatus === 'disconnected' ? lastGood.current : null);
  if (!shown) return null;

  const base = cfg ?? record?.config ?? legacy ?? DEFAULT_CONFIG;
  const config = mergeConfig(lang ? { ...base, lang } : base);
  return (
    <Ticker
      match={shown}
      config={config}
      tournamentName={shown.tournamentName || ''}
      view={view}
      inn={inn}
      connectionLost={feedStatus === 'disconnected' || (everConnectedRef.current && !connected)}
    />
  );
}
