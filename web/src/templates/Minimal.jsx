import { safeImageUrl } from '../config';
import EventGraphic from '../EventGraphic';
import { useMatchEvents } from '../useMatchEvents';

// Smallest option: one rounded pill in the corner — score, overs, chase need.
export default function Minimal({ match, view, config, t, connectionLost }) {
  const event = useMatchEvents(match);
  const logo = safeImageUrl(view.battingLogo);
  return (
    <div className={`tp tp--minimal tp--${config.position}`}>
      {connectionLost && <div className="ov__connLost">{t('reconnecting')}</div>}
      <div className="tp__pill">
        {logo && <img className="tp__logo tp__logo--sm" src={logo} alt="" />}
        <span className="tp__team">{view.battingTeam}</span>
        <span className="tp__score">{view.runs}/{view.wickets}</span>
        <small>({view.oversText})</small>
        {view.target != null && <span className="tp__hl">{t('need')} {view.need}</span>}
      </div>
      {event && <EventGraphic event={event} t={t} />}
    </div>
  );
}
