import { InterstitialGuard, RewardLedger, REWARD_ACCESS_MS, KeyValueStore } from '../guards';

const memStore = (): KeyValueStore & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: async (k) => (k in data ? data[k] : null), setItem: async (k, v) => { data[k] = v; } };
};

describe('interstitial after tournament creation', () => {
  it('shows once for a creation, however many times the callback repeats', () => {
    const g = new InterstitialGuard();
    expect(g.shouldShow('T1', 0)).toBe(true);
    g.markShown('T1', 0);
    for (let i = 0; i < 5; i++) expect(g.shouldShow('T1', 1000 * i)).toBe(false);
  });
  it('does not show again straight away for another tournament (frequency limit), but does later', () => {
    const g = new InterstitialGuard(120000);
    g.markShown('T1', 0);
    expect(g.shouldShow('T2', 60000)).toBe(false);
    expect(g.shouldShow('T2', 120000)).toBe(true);
  });
  it('a creation that was skipped (ad not ready) is never offered an ad later', () => {
    const g = new InterstitialGuard();
    g.markHandled('T1');
    expect(g.shouldShow('T1', 9999999)).toBe(false);
  });
  it('an empty creation id never shows', () => {
    expect(new InterstitialGuard().shouldShow('', 0)).toBe(false);
  });
});

describe('verified rewards', () => {
  it('a granted reward unlocks that report only, for 24 hours', async () => {
    const l = new RewardLedger(memStore());
    expect(await l.grant('historical_report_unlock', 'lifetime', 'r1', 1000)).toBe(true);
    expect(await l.isUnlocked('historical_report_unlock', 'lifetime', 2000)).toBe(true);
    expect(await l.isUnlocked('historical_report_unlock', 'custom', 2000)).toBe(false);
    expect(await l.isUnlocked('historical_report_unlock', 'lifetime', 1000 + REWARD_ACCESS_MS)).toBe(false);
  });
  it('a reward for one feature never unlocks the other, though they share one ad unit', async () => {
    const l = new RewardLedger(memStore());
    await l.grant('enhanced_pdf_export_unlock', 'M1', 'r1', 0);
    expect(await l.isUnlocked('enhanced_pdf_export_unlock', 'M1', 1)).toBe(true);
    expect(await l.isUnlocked('historical_report_unlock', 'M1', 1)).toBe(false);
  });
  it('the same reward id replayed grants nothing the second time', async () => {
    const l = new RewardLedger(memStore());
    expect(await l.grant('enhanced_pdf_export_unlock', 'M1', 'dup', 0)).toBe(true);
    expect(await l.grant('enhanced_pdf_export_unlock', 'M1', 'dup', 5)).toBe(false);
    expect(await l.grant('enhanced_pdf_export_unlock', 'M2', 'dup', 5)).toBe(false); // same id cannot be reused elsewhere
  });
  it('an unknown action, empty reference or empty id is refused', async () => {
    const l = new RewardLedger(memStore());
    expect(await l.grant('something_else' as any, 'M1', 'r', 0)).toBe(false);
    expect(await l.grant('enhanced_pdf_export_unlock', '', 'r', 0)).toBe(false);
    expect(await l.grant('enhanced_pdf_export_unlock', 'M1', '', 0)).toBe(false);
  });
  it('survives an app restart (reads what was saved) and still blocks a replay', async () => {
    const store = memStore();
    await new RewardLedger(store).grant('historical_report_unlock', 'lifetime', 'r1', 100);
    const after = new RewardLedger(store);
    expect(await after.isUnlocked('historical_report_unlock', 'lifetime', 200)).toBe(true);
    expect(await after.grant('historical_report_unlock', 'lifetime', 'r1', 300)).toBe(false);
  });
  it('damaged saved data is ignored, not a crash', async () => {
    const store = memStore();
    store.data['ad_reward_ledger_v1'] = '{not json';
    const l = new RewardLedger(store);
    expect(await l.isUnlocked('historical_report_unlock', 'x', 0)).toBe(false);
    expect(await l.grant('historical_report_unlock', 'x', 'r', 0)).toBe(true);
  });
  it('a storage failure does not break granting', async () => {
    const broken: KeyValueStore = { getItem: async () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); } };
    const l = new RewardLedger(broken);
    expect(await l.grant('enhanced_pdf_export_unlock', 'M1', 'r', 0)).toBe(true);
    expect(await l.isUnlocked('enhanced_pdf_export_unlock', 'M1', 1)).toBe(true);
  });
});
