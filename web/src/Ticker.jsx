import Overlay from './Overlay';
import Broadcast from './templates/Broadcast';
import Minimal from './templates/Minimal';
import Sidebar from './templates/Sidebar';
import Scorebug from './templates/Scorebug';
import { barStyleById } from './variants';
import { buildView, buildBattingCard, buildBowlingCard, buildSummary, pickInnings } from './view';
import { BattingCard, BowlingCard, SummaryCard } from './Cards';
import { makeT } from './i18n';
import { FONTS, hiddenList } from './config';
import { getTheme } from './theme';
import './templates/templates.css';
import './templates/scorebug.css';

/**
 * Picks the template and applies the saved look. Switching template, colours,
 * font, size or language only changes how the SAME match data is drawn.
 */
export default function Ticker({ match, config, tournamentName, connectionLost, view: cardView = 'ticker', inn: forcedInn = null }) {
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
        sponsorLogo={config.sponsor.logo}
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
