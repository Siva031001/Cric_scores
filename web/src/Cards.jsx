import { safeImageUrl } from './config';

// Full-screen-style cards (own link each, shown/hidden in OBS with the eye
// icon). Same colours, font, size and language as the ticker.

const Logo = ({ src }) => {
  const u = safeImageUrl(src);
  return u ? <img className="cd__logo" src={u} alt="" /> : null;
};

export function BattingCard({ data, t, connectionLost }) {
  return (
    <div className="cd cd--batting">
      {connectionLost && <div className="ov__connLost">{t('reconnecting')}</div>}
      <div className="cd__panel">
        <div className="cd__head"><Logo src={data.logo} /><span className="cd__team">{data.team}</span><span className="cd__score">{data.runs}/{data.wickets} <small>({data.oversText} {t('ov')})</small></span></div>
        <table className="cd__table">
          <thead><tr><th className="l">{t('batter')}</th><th>{t('runsH')}</th><th>{t('ballsH')}</th><th>4s</th><th>6s</th><th>{t('srH')}</th></tr></thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.id} className={r.out ? 'is-out' : 'is-in'}>
                <td className="l"><span className="cd__dot">{r.striker ? '▶' : ''}</span><b>{r.name}</b><div className="cd__sub">{r.how}</div></td>
                <td><b>{r.runs}</b></td><td>{r.balls}</td><td>{r.fours}</td><td>{r.sixes}</td><td>{r.sr}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="cd__foot"><span>{t('extras')}: {data.extrasTotal} ({data.extrasDetail})</span><span>{t('total')}: <b>{data.runs}/{data.wickets}</b></span></div>
        {data.yet.length > 0 && <div className="cd__small">{t('yetToBat')}: {data.yet.join(', ')}</div>}
        {data.fow.length > 0 && <div className="cd__small">{t('fow')}: {data.fow.map((w) => `${w.wicketNumber}-${w.retired ? 'ret' : w.score}`).join('  ')}</div>}
      </div>
    </div>
  );
}

export function BowlingCard({ data, t, connectionLost }) {
  return (
    <div className="cd cd--bowling">
      {connectionLost && <div className="ov__connLost">{t('reconnecting')}</div>}
      <div className="cd__panel">
        <div className="cd__head"><span className="cd__team">{data.team} — {t('bowling')}</span><span className="cd__score">{data.battingTeam} {data.runs}/{data.wickets} <small>({data.oversText})</small></span></div>
        <table className="cd__table">
          <thead><tr><th className="l">{t('bowlerH')}</th><th>{t('oversH')}</th><th>{t('maidensH')}</th><th>{t('runsH')}</th><th>{t('wicketsH')}</th><th>{t('ecoH')}</th></tr></thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.id} className={r.current ? 'is-in' : ''}>
                <td className="l"><span className="cd__dot">{r.current ? '▶' : ''}</span><b>{r.name}</b></td>
                <td>{r.overs}</td><td>{r.maidens}</td><td>{r.runs}</td><td><b>{r.wickets}</b></td><td>{r.eco}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SummaryCard({ data, t, connectionLost }) {
  const Side = ({ s }) => s ? (
    <div className="cd__side">
      <div className="cd__sideHead"><Logo src={s.logo} /><span className="cd__team">{s.team}</span></div>
      <div className="cd__bigScore">{s.score} <small>({s.overs} {t('ov')})</small></div>
      {s.top && <div className="cd__small">{t('topScorer')}: <b>{s.top.name}</b> {s.top.line}</div>}
      {s.best && <div className="cd__small">{t('bestBowler')}: <b>{s.best.name}</b> {s.best.line}</div>}
    </div>
  ) : null;
  return (
    <div className="cd cd--summary">
      {connectionLost && <div className="ov__connLost">{t('reconnecting')}</div>}
      <div className="cd__panel">
        <div className="cd__kicker">{t('summary')}</div>
        <div className="cd__title">{data.title}</div>
        <div className="cd__sides"><Side s={data.a} /><Side s={data.b} /></div>
        <div className="cd__status">{data.status}</div>
        {data.mom && <div className="cd__small">{t('mom')}: <b>{data.mom}</b></div>}
      </div>
    </div>
  );
}
