const DISMISSAL_LABELS = {
  BOWLED: 'Bowled',
  CAUGHT: 'Caught',
  CAUGHT_AND_BOWLED: 'Caught & Bowled',
  LBW: 'LBW',
  RUN_OUT: 'Run Out',
  STUMPED: 'Stumped',
  HIT_WICKET: 'Hit Wicket',
  HIT_BALL_TWICE: 'Hit the Ball Twice',
  OBSTRUCTING_FIELD: 'Obstructing the Field',
  TIMED_OUT: 'Timed Out',
  RETIRED_OUT: 'Retired Out',
};

import { makeT } from './i18n';

const milestoneText = (payload, t) =>
  /^50|half/i.test(payload?.text ?? '') ? t('fifty') : /^100|century|💯/i.test(payload?.text ?? '') ? t('hundred') : payload?.text;

export default function EventGraphic({ event, t = makeT('en') }) {
  const { type, payload, key } = event;

  if (type === 'FOUR' || type === 'SIX') {
    return (
      <div key={key} className={`ov__event ov__event--${type.toLowerCase()}`}>
        <div className="ov__eventTitle">{type === 'SIX' ? t('six') : t('four')}!</div>
        <div className="ov__eventName">{payload.name}</div>
      </div>
    );
  }

  if (type === 'WICKET') {
    return (
      <div key={key} className="ov__event ov__event--wicket">
        <div className="ov__eventTitle">{t('wicket')}!</div>
        <div className="ov__eventName">{payload.name} — {t('out')}</div>
        {payload.dismissalType && (
          <div className="ov__eventSub">{DISMISSAL_LABELS[payload.dismissalType] ? t(payload.dismissalType) : payload.dismissalType}</div>
        )}
        {payload.fielderName && <div className="ov__eventSub">{t('by')} {payload.fielderName}</div>}
      </div>
    );
  }

  if (type === 'OVER_COMPLETE') {
    return (
      <div key={key} className="ov__event ov__event--over">
        <div className="ov__eventTitle">{t('over')} {payload.overs}</div>
      </div>
    );
  }

  if (type === 'MILESTONE') {
    return (
      <div key={key} className="ov__event ov__event--milestone">
        <div className="ov__eventTitle">{milestoneText(payload, t)}</div>
        {payload.playerName && <div className="ov__eventName">{payload.playerName}</div>}
      </div>
    );
  }

  if (type === 'RESULT') {
    return (
      <div key={key} className="ov__event ov__event--result ov__event--persistent">
        <div className="ov__eventTitle">{t('result')}</div>
        <div className="ov__eventName">{payload.result?.text}</div>
        {payload.mom?.name && (
          <div className="ov__eventSub">{t('mom')}: {payload.mom.name}</div>
        )}
      </div>
    );
  }

  return null;
}
