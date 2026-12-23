// Broadcast plans. Money is kept in paise (1 INR = 100 paise) as whole numbers.
// These are DEFAULTS. The live prices are read from the database node
// `config/broadcastPlans`, so the owner can change them without a new APK.
// A price change never touches old purchases: each purchase keeps its own
// price snapshot (see handlers.createOrder).

const HOUR_MS = 60 * 60 * 1000;

const DEFAULT_PLANS = {
  ONE_MATCH: { id: 'ONE_MATCH', name: 'One Match', hours: null, pricePaise: 9900 },
  ONE_DAY: { id: 'ONE_DAY', name: 'One Day', hours: 24, pricePaise: 29900 },
  ONE_WEEK: { id: 'ONE_WEEK', name: 'One Week', hours: 168, pricePaise: 69900 },
  ONE_MONTH: { id: 'ONE_MONTH', name: 'One Month', hours: 720, pricePaise: 149900 },
  ONE_YEAR: { id: 'ONE_YEAR', name: 'One Year', hours: 8760, pricePaise: 999900 },
};
const PLAN_IDS = Object.keys(DEFAULT_PLANS);

/** Applies owner-set prices on top of the defaults. A bad price is rejected, never silently replaced. */
function resolvePlans(overrides) {
  const out = {};
  for (const id of PLAN_IDS) {
    const base = DEFAULT_PLANS[id];
    const o = (overrides && overrides[id]) || {};
    const pricePaise = o.pricePaise === undefined ? base.pricePaise : o.pricePaise;
    if (!Number.isInteger(pricePaise) || pricePaise <= 0 || pricePaise > 10000000) {
      throw new Error(`Invalid price for ${id}`);
    }
    out[id] = { ...base, pricePaise };
  }
  return out;
}

/** No GSTIN or tax rate is assumed. Until the owner confirms them, nothing is added to the price. */
const DEFAULT_TAX = { mode: 'RECEIPT', gstin: null, ratePercent: 0 };

/** The total the user pays (shown before checkout). Tax is added only for a configured tax invoice. */
function priceBreakdown(plan, tax = DEFAULT_TAX) {
  const base = plan.pricePaise;
  const rate = tax.mode === 'TAX_INVOICE' && Number.isFinite(tax.ratePercent) && tax.ratePercent > 0 ? tax.ratePercent : 0;
  const taxPaise = Math.round((base * rate) / 100);
  return { basePaise: base, taxPaise, totalPaise: base + taxPaise, currency: 'INR', taxMode: tax.mode };
}

module.exports = { HOUR_MS, DEFAULT_PLANS, PLAN_IDS, resolvePlans, DEFAULT_TAX, priceBreakdown };
