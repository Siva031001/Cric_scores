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
    const hasFigures = payload.runs != null && payload.balls != null;
    return (
      <div key={key} className="ov__event ov__event--wicket ov__event--long">
        <div className="ov__eventTitle">{t('wicket')}!</div>
        <div className="ov__eventName">{payload.name} — {t('out')}</div>
        {hasFigures && (
          <div className="ov__eventStat">
            <b>{payload.runs}</b> ({payload.balls})
            <span>4s {payload.fours} · 6s {payload.sixes} · {t('srH')} {payload.sr}</span>
          </div>
        )}
        {payload.how ? (
          <div className="ov__eventSub">{payload.how}</div>
        ) : (
          <>
            {payload.dismissalType && (
              <div className="ov__eventSub">{DISMISSAL_LABELS[payload.dismissalType] ? t(payload.dismissalType) : payload.dismissalType}</div>
            )}
            {payload.fielderName && <div className="ov__eventSub">{t('by')} {payload.fielderName}</div>}
          </>
        )}
        {payload.fow && <div className="ov__eventSub ov__eventFow">{t('fow')} {payload.fow}</div>}
      </div>
    );
  }

  if (type === 'NEW_BATTER') {
    return (
      <div key={key} className="ov__event ov__event--newbat">
        <div className="ov__eventTitle">{t('newBatter')}</div>
        <div className="ov__eventName">{payload.name}</div>
        <div className="ov__eventSub">{payload.score}</div>
      </div>
    );
  }

  if (type === 'BOWLER_MILESTONE') {
    return (
      <div key={key} className="ov__event ov__event--bowler">
        <div className="ov__eventTitle">{payload.wickets >= 5 ? t('fiveFor') : `${payload.wickets} ${t('wicketsWord')}`}</div>
        <div className="ov__eventName">{payload.name}</div>
        <div className="ov__eventStat"><b>{payload.figures}</b></div>
      </div>
    );
  }

  if (type === 'HAT_TRICK') {
    return (
      <div key={key} className="ov__event ov__event--hattrick ov__event--long">
        <div className="ov__eventTitle">{t('hatTrick')}</div>
        <div className="ov__eventName">{payload.name}</div>
      </div>
    );
  }

  if (type === 'PARTNERSHIP') {
    return (
      <div key={key} className="ov__event ov__event--partnership">
        <div className="ov__eventTitle">{payload.runs} · {t('partnership')}</div>
        <div className="ov__eventName">{payload.names}</div>
        <div className="ov__eventSub">{payload.runs} ({payload.balls})</div>
      </div>
    );
  }

  if (type === 'FREE_HIT') {
    return <div key={key} className="ov__event ov__event--tag"><div className="ov__eventTitle">{t('freeHit')}</div></div>;
  }

  if (type === 'FINAL_OVER') {
    return (
      <div key={key} className="ov__event ov__event--tag">
        <div className="ov__eventTitle">{t('finalOver')}</div>
        {payload.need != null && <div className="ov__eventSub">{t('need')} {payload.need} · {payload.balls} {t('balls')}</div>}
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
