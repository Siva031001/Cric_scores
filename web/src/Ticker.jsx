import Overlay from './Overlay';
import Broadcast from './templates/Broadcast';
import Minimal from './templates/Minimal';
import Sidebar from './templates/Sidebar';
import Scorebug from './templates/Scorebug';
import { barStyleById } from './variants';
import { buildView, buildBattingCard, buildBowlingCard, buildSummary, pickInnings } from './view';
import { BattingCard, BowlingCard, SummaryCard } from './Cards';
import { makeT } from './i18n';
import { FONTS, hiddenList, logoList } from './config';
import { getTheme } from './theme';
import './templates/templates.css';
import './templates/scorebug.css';

/**
 * Picks the template and applies the saved look. Switching template, colours,
 * font, size or language only changes how the SAME match data is drawn.
 */
function TickerInner({ match, config, tournamentName, connectionLost, view: cardView = 'ticker', inn: forcedInn = null }) {
  const t = makeT(config.lang);

  if (cardView === 'batting' || cardView === 'bowling' || cardView === 'summary') {
    const theme = { ...getTheme(config.themeId), ...(config.colors ?? {}) };
    const vars = {
      '--ov-primary': theme.primary, '--ov-secondary': theme.secondary, '--ov-text': theme.text, '--ov-accent': theme.accent,
      '--ov-font': FONTS[config.font], '--ov-scale': config.scale,
    };
    const no = pickInnings(match, forcedInn);
    let card = null;
    if (cardView === 'summary') card = <SummaryCard data={buildSummary(match, t)} t={t} connectionLost={connectionLost} />;
    else if (no) {
      const data = cardView === 'batting' ? buildBattingCard(match, no, t) : buildBowlingCard(match, no);
      if (data) card = cardView === 'batting' ? <BattingCard data={data} t={t} connectionLost={connectionLost} /> : <BowlingCard data={data} t={t} connectionLost={connectionLost} />;
    }
    return card ? <div style={vars}>{card}</div> : null;
  }

  if (config.template === 'classic' || config.template === 'bar') {
    return (
      <Overlay
        match={match}
        themeId={config.themeId}
        layout={config.template === 'bar' ? 'bar' : 'full'}
        hidden={hiddenList(config)}
        sponsorText={config.sponsor.text}
        sponsorLogos={logoList(config.sponsor.logos, config.sponsor.logo)}
        tournamentName={config.brand.tournamentName || tournamentName}
        connectionLost={connectionLost}
        config={config}
        t={t}
      />
    );
  }

  const view = buildView(match);
  if (!view) return null;
  const theme = { ...getTheme(config.themeId), ...(config.colors ?? {}) };
  const vars = {
    '--ov-primary': theme.primary, '--ov-secondary': theme.secondary, '--ov-text': theme.text, '--ov-accent': theme.accent,
    '--ov-font': FONTS[config.font], '--ov-scale': config.scale,
  };
  const isBar = !!barStyleById(config.template);
  const Template = isBar ? Scorebug : config.template === 'broadcast' ? Broadcast : config.template === 'minimal' ? Minimal : Sidebar;
  return (
    <div style={vars}>
      <Template match={match} view={view} config={config} t={t} tournamentName={tournamentName} connectionLost={connectionLost} />
    </div>
  );
}

// CRICSCORES mark on every overlay. It sits on the right edge, a little above the middle, as small
// vertical text: score bars run along the top and bottom and the player cards sit on the left, so this
// strip is free. Size follows the screen height, so it looks the same at 720p, 1080p and 4K.
const WATERMARK = {
  position: 'fixed', right: '0.9vh', top: '38%', transform: 'translateY(-50%)',
  writingMode: 'vertical-rl', fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: 700,
  fontSize: '1.5vh', letterSpacing: '0.45em', color: '#fff', opacity: 0.5,
  textShadow: '0 0 0.4vh rgba(0,0,0,0.85)', pointerEvents: 'none', userSelect: 'none', zIndex: 5,
};

export default function Ticker(props) {
  // TickerInner uses no hooks, so it can be called directly. When it has nothing to draw (the
  // innings has not opened yet) the page stays fully transparent: no watermark on an empty screen.
  const graphic = TickerInner(props);
  const { match, view = 'ticker' } = props;
  const inn = match?.currentInnings === 1 ? match?.innings1 : match?.innings2;
  const innsOpen = !!inn && inn.strikerId !== -1;
  if (!graphic || (view === 'ticker' && !innsOpen)) return graphic ?? null;
  return (
    <>
      {graphic}
      <div style={WATERMARK} aria-hidden="true">CRICSCORES</div>
    </>
  );
}
