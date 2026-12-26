import { ballLabel, ballClass } from '../view';
import { safeImageUrl, logoList } from '../config';
import EventGraphic from '../EventGraphic';
import { useMatchEvents } from '../useMatchEvents';

// Tall panel on the left: everything about the match in one column.
export default function Sidebar({ match, view, config, t, tournamentName, connectionLost }) {
  const event = useMatchEvents(match);
  const show = (k) => config.show[k];
  const logo = safeImageUrl(view.battingLogo);
  const tName = config.brand.tournamentName || tournamentName;
  const tLogos = logoList(config.brand.tournamentLogos, config.brand.tournamentLogo);
  const spLogos = logoList(config.sponsor.logos, config.sponsor.logo);
  return (
    <div className="tp tp--sidebar">
      {connectionLost && <div className="ov__connLost">{t('reconnecting')}</div>}
      <div className="tp__panel">
        {show('tournament') && (tName || tLogos.length > 0) && <div className="tp__tag">{tLogos.map((u) => <img key={u} src={u} alt="" />)}<span>{tName}</span></div>}
        <div className="tp__small">{match.team1} {t('vs')} {match.team2} · {view.inningsNo === 1 ? t('innings1') : t('innings2')}</div>
        <div className="tp__scoreBlock">
          {logo && <img className="tp__logo" src={logo} alt="" />}
          <div>
            <div className="tp__team">{view.battingTeam}</div>
            <div className="tp__score tp__score--xl">{view.runs}/{view.wickets} <small>({view.oversText})</small></div>
          </div>
        </div>
        <div className="tp__info"><span>{t('crr')} {view.crr}</span>{view.projected != null && <span>{t('projected')} {view.projected}</span>}</div>
        {view.toss && view.target == null && <div className="tp__small">{view.toss.team} {t('optTo')} {view.toss.bat ? t('optBat') : t('optField')}</div>}
        {view.target != null && (
          <div className="tp__chase">{t('target')} {view.target} · {t('need')} {view.need} {t('toWin')}<br />{view.ballsLeft} {t('balls')} · {t('rrr')} {view.rrr}</div>
        )}
        {show('batsmen') && (
          <div className="tp__block"><div className="tp__h">{t('batting')}</div>
            <div className="tp__line tp__line--on"><span className="tp__dot">▶</span><span className="tp__name">{view.striker.name}</span><b>{view.striker.runs}</b> ({view.striker.balls})</div>
            <div className="tp__line"><span className="tp__dot" /><span className="tp__name">{view.nonStriker.name}</span><b>{view.nonStriker.runs}</b> ({view.nonStriker.balls})</div>
          </div>
        )}
        {show('bowler') && (
          <div className="tp__block"><div className="tp__h">{t('bowling')}</div>
            <div className="tp__line"><span className="tp__name">{view.bowler.name}</span><b>{view.bowler.overs}.{view.bowler.balls}-{view.bowler.maidens}-{view.bowler.runs}-{view.bowler.wickets}</b></div>
          </div>
        )}
        {show('recent') && view.recent.length > 0 && (
          <div className="tp__block"><div className="tp__h">{t('thisOver')}</div>
            <div className="tp__balls">{view.recent.map((r, i) => <span key={i} className={`tp__ball ${ballClass(r)}`}>{ballLabel(r)}</span>)}</div>
          </div>
        )}
        {show('partnership') && view.partnership.balls > 0 && (
          <div className="tp__small">{t('partnership')}: {view.partnership.approximate ? '~' : ''}{view.partnership.runs} ({view.partnership.balls})</div>
        )}
        {show('fow') && view.fow.length > 0 && (
          <div className="tp__small">{t('fow')}: {view.fow.map((w) => `${w.wicketNumber}-${w.retired ? 'ret' : w.score}`).join('  ')}</div>
        )}
        {show('sponsor') && (config.sponsor.text || spLogos.length > 0) && (
          <div className="tp__sponsor">{spLogos.map((u) => <img key={u} src={u} alt="" />)}<span>{config.sponsor.text}</span></div>
        )}
      </div>
      {event && <EventGraphic event={event} t={t} />}
    </div>
  );
}
