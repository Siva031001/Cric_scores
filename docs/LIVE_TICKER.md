# Live score ticker overlay

Shows the live score on top of a live stream (OBS, vMix, PRISM, Wirecast, CameraFi).

## How it works (in short)
1. The scorer opens **Settings → Live Score Ticker** (or the match's Streaming dashboard).
2. They pick a template, colours, font, size, language and branding, and see a live preview.
3. **Generate link** makes ONE permanent link for the match: `https://<site>/?t=<token>`.
4. They paste the link into the streaming software as a Browser Source (1920 x 1080).
5. Later changes (template, colours, language…) are saved to `overlays/<token>/config` and the
   running overlay updates by itself. The link never changes.

## Data
| Path | What | Who can write |
|---|---|---|
| `overlays/{token}` | `matchId`, `ownerUid`, `active`, `config` | the match's scorer only |
| `overlaysByMatch/{matchId}` | `token` — so a match always reuses its link | the match's scorer only |
| `matches/{matchId}` | the live score (unchanged, single source of truth) | existing rules |

The overlay page (`web/`) is read-only. It signs in anonymously, listens to the token record and the
match, and draws. There is no second scoring engine.

## Deploy
```
firebase deploy --only hosting,database,storage   # builds web/ first (predeploy in firebase.json)
```
Then check `OVERLAY_BASE_URL` in `src/utils/firebase.ts` matches the hosted address.

## Known limits (be honest with users)
- The overlay reads the whole `matches/{id}` record (as the app does today). Anyone who has the link
  can see the score data of that match. A Cloud Function that copies only the ticker fields to a
  separate node would remove this; not built yet.
- Translations cover fixed labels only. Team/player names are shown as typed (no transliteration).
- CameraFi may not support web overlays in every version.
- Not tested against each streaming program from this repo; test with a real stream before a match.
- Overlay links are unguessable but not secret; on devices without a secure random source the token falls back to a weaker generator.
- Only the match's CURRENT scorer can change an existing overlay (rules check `scorerId`).

## Update: plans and the production link
The production overlay link (`?t=<token>`) and live data now need a paid plan, checked on the server. The free preview uses sample data only. The old `?m=<match id>` links are retired. See `docs/BROADCAST_PAYMENTS.md`.
