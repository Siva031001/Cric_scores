import { ballLabel, ballClass } from '../view';
import { safeImageUrl } from '../config';
import { barStyleById } from '../variants';
import EventGraphic from '../EventGraphic';
import { useMatchEvents } from '../useMatchEvents';

// One wide bar, drawn in any of the BAR_STYLES. Left to right: logo, batting
// team code, score plate, batters, target (when chasing), bowler + this-over
// balls, bowling team code, logo. A small row sits under the bar.
export default function Scorebug({ match, view, config, t, connectionLost }) {
  const event = useMatchEvents(match);
  const style = barStyleById(config.template);
  const show = (k) => config.show[k];
  const c = config.colors ?? {};
  // The user's own colours (if any) replace the style's defaults.
  const vars = {
    '--sb-bg': c.secondary ?? style.bg,
    '--sb-text': c.text ?? style.text,
    '--sb-plate': c.primary ?? style.plate,
    '--sb-plate-text': c.primary || c.text ? (c.text ?? style.plateText) : style.plateText,
    '--sb-accent': c.accent ?? style.accent,
    '--sb-tag': style.tag,
    '--sb-tag-text': style.tagText,
    '--sb-sub-bg': style.subBg,
    '--sb-sub-text': c.text ?? style.subText,
    '--sb-radius': style.radius + 'px',
    '--sb-border': style.border ?? 'none',
  };
  const logoL = show('logo') ? safeImageUrl(view.battingLogo) : '';
  const logoR = show('logo') ? safeImageUrl(view.bowlingLogo) : '';
  const chasing = view.target != null;
  const bw = view.bowler;
  const toss = view.toss && !chasing ? `${view.toss.team} ${t('optTo')} ${view.toss.bat ? t('optBat') : t('optField')}` : '';

  return (
    <div className={`sb sb--${style.shape} sb--${config.position} ${style.glass ? 'sb--glass' : ''}`} style={vars} data-style={style.id}>
      {connectionLost && <div className="ov__connLost">{t('reconnecting')}</div>}

      {style.top && (
        <div className="sb__top">
          <span>{view.battingTeam}</span><i>{t('vs')}</i><span>{view.bowlingTeam}</span>
        </div>
      )}

      <div className="sb__main">
        {logoL && <img className="sb__logo" src={logoL} alt="" />}
        <div className="sb__code">{view.battingCode}</div>
        <div className="sb__plate">
          <div className="sb__score">{view.runs}-{view.wickets}</div>
          <div className="sb__overs">{view.oversText} ({view.totalOvers})</div>
        </div>
        {show('batsmen') && (
          <div className="sb__batters">
            <div className="sb__row sb__row--on"><span className="sb__mark">▶</span><span className="sb__name">{view.striker.name}</span><b>{view.striker.runs}</b><span>({view.striker.balls})</span></div>
            <div className="sb__row"><span className="sb__mark" /><span className="sb__name">{view.nonStriker.name}</span><b>{view.nonStriker.runs}</b><span>({view.nonStriker.balls})</span></div>
          </div>
        )}
        {chasing && (
          <div className="sb__target"><small>{t('target')}</small><b>{view.target}</b></div>
        )}
        {show('bowler') && (
          <div className="sb__bowler">
            <div className="sb__row"><span className="sb__mark sb__mark--ball">●</span><span className="sb__name">{bw.name}</span><b>{bw.runs}-{bw.wickets}</b><span>({bw.overs}.{bw.balls})</span></div>
            {show('recent') && view.recent.length > 0 && (
              <div className="sb__balls">{view.recent.map((r, i) => <span key={i} className={`sb__ball ${ballClass(r)}`}>{ballLabel(r)}</span>)}</div>
            )}
          </div>
        )}
        <div className="sb__code sb__code--bowl">{view.bowlingCode}</div>
        {logoR && <img className="sb__logo" src={logoR} alt="" />}
      </div>

      <div className="sb__sub">
        <span className="sb__subLeft">
          {chasing
            ? <span className="sb__need"><b>{view.need}</b> {t('need')} · <b>{view.ballsLeft}</b> {t('balls')}</span>
            : toss}
        </span>
        <span className="sb__subRight">
          <span>{t('crr')} <b>{view.crr}</b></span>
          {chasing ? <span>{t('rrr')} <b>{view.rrr}</b></span> : view.projected != null && <span>{t('projected')} <b>{view.projected}</b></span>}
        </span>
      </div>

      {event && <EventGraphic event={event} t={t} />}
    </div>
  );
}
