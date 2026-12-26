import { ballLabel, ballClass } from '../view';
import { safeImageUrl, logoList } from '../config';
import EventGraphic from '../EventGraphic';
import { useMatchEvents } from '../useMatchEvents';

// TV-style lower third: team + score on the left, batters and bowler in the
// middle, this-over balls and chase info on the right.
export default function Broadcast({ match, view, config, t, tournamentName, connectionLost }) {
  const event = useMatchEvents(match);
  const show = (k) => config.show[k];
  const logo = safeImageUrl(view.battingLogo);
  const tName = config.brand.tournamentName || tournamentName;
  const tLogos = logoList(config.brand.tournamentLogos, config.brand.tournamentLogo);
  return (
    <div className={`tp tp--broadcast tp--${config.position}`}>
      {connectionLost && <div className="ov__connLost">{t('reconnecting')}</div>}
      {show('tournament') && (tName || tLogos.length > 0) && (
        <div className="tp__tag">{tLogos.map((u) => <img key={u} src={u} alt="" />)}<span>{tName}</span><span className="tp__live">● {t('live')}</span></div>
      )}
      <div className="tp__row">
        <div className="tp__scoreBlock">
          {logo && <img className="tp__logo" src={logo} alt="" />}
          <div>
            <div className="tp__team">{view.battingTeam} <span className="tp__code">{view.battingCode}</span></div>
            <div className="tp__score">{view.runs}/{view.wickets} <small>({view.oversText})</small></div>
          </div>
        </div>
        {show('batsmen') && (
          <div className="tp__mid">
            <div className="tp__line tp__line--on"><span className="tp__dot">▶</span><span className="tp__name">{view.striker.name}</span><b>{view.striker.runs}</b> ({view.striker.balls})</div>
            <div className="tp__line"><span className="tp__dot" /><span className="tp__name">{view.nonStriker.name}</span><b>{view.nonStriker.runs}</b> ({view.nonStriker.balls})</div>
          </div>
        )}
        {show('bowler') && (
          <div className="tp__mid">
            <div className="tp__line"><span className="tp__name">{view.bowler.name}</span></div>
            <div className="tp__line"><b>{view.bowler.overs}.{view.bowler.balls}-{view.bowler.maidens}-{view.bowler.runs}-{view.bowler.wickets}</b></div>
          </div>
        )}
        <div className="tp__right">
          {show('recent') && view.recent.length > 0 && (
            <div className="tp__balls">{view.recent.map((r, i) => <span key={i} className={`tp__ball ${ballClass(r)}`}>{ballLabel(r)}</span>)}</div>
          )}
          <div className="tp__info">
            <span>{t('crr')} {view.crr}</span>
            {view.projected != null && <span>{t('projected')} {view.projected}</span>}
            {view.toss && view.target == null && <span className="tp__toss">{view.toss.team} {t('optTo')} {view.toss.bat ? t('optBat') : t('optField')}</span>}
            {view.target != null && <span className="tp__hl">{t('need')} {view.need} · {view.ballsLeft} {t('balls')} · {t('rrr')} {view.rrr}</span>}
          </div>
        </div>
        {safeImageUrl(view.bowlingLogo) && <img className="tp__logo" src={safeImageUrl(view.bowlingLogo)} alt="" />}
      </div>
      {event && <EventGraphic event={event} t={t} />}
    </div>
  );
}
