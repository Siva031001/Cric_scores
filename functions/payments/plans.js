// Broadcast plans. Prices live HERE (backend), never in the Android app.
// Amounts are in paise (INR x 100). Change a price only after owner approval.
const PLANS = {
  one_match: { id: 'one_match', name: 'One Match', amount: 9900, currency: 'INR', hours: null, scope: 'match' },
  one_day: { id: 'one_day', name: 'One Day', amount: 49900, currency: 'INR', hours: 24, scope: 'time' },
  one_week: { id: 'one_week', name: 'One Week', amount: 89900, currency: 'INR', hours: 168, scope: 'time' },
  one_month: { id: 'one_month', name: 'One Month', amount: 149900, currency: 'INR', hours: 720, scope: 'time' },
  one_year: { id: 'one_year', name: 'One Year', amount: 999900, currency: 'INR', hours: 8760, scope: 'time' },
};

// ASSUMPTION awaiting owner confirmation: a One Match pass stops working this
// many days after purchase even if the match was never played.
const ONE_MATCH_MAX_DAYS = 30;

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

const getPlan = (id) => PLANS[id] || null;
const listPlans = () => Object.values(PLANS);

/** Server-time activation window for a plan bought at `now`. */
const computeWindow = (plan, now) => ({
  activatedAt: now,
  expiresAt: plan.scope === 'match' ? now + ONE_MATCH_MAX_DAYS * DAY : now + plan.hours * HOUR,
});

module.exports = { PLANS, ONE_MATCH_MAX_DAYS, getPlan, listPlans, computeWindow };
