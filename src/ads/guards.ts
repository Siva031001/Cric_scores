// Duplicate and frequency protection, and the record of verified rewards.
// Pure (storage and the clock are passed in) so the rules can be tested.

/**
 * At most ONE interstitial per successful tournament creation, however many times the
 * callback fires (rotation, navigation, retries), and not again within `minGapMs`.
 */
export class InterstitialGuard {
  private shownFor = new Set<string>();
  private lastShownAt = -Infinity;
  constructor(private minGapMs = 120000) {}

  shouldShow(creationId: string, nowMs: number): boolean {
    if (!creationId || this.shownFor.has(creationId)) return false;
    if (nowMs - this.lastShownAt < this.minGapMs) return false;
    return true;
  }
  /** Call when the ad is actually displayed. */
  markShown(creationId: string, nowMs: number) { this.shownFor.add(creationId); this.lastShownAt = nowMs; }
  /** The creation was handled (shown or skipped): never offer an ad for it again. */
  markHandled(creationId: string) { this.shownFor.add(creationId); }
}

// Each feature has its own action id. Both use the same Rewarded ad unit, but a reward earned
// for one must never unlock the other.
export type RewardAction = 'historical_report_unlock' | 'enhanced_pdf_export_unlock';
export const REWARD_ACTIONS: RewardAction[] = ['historical_report_unlock', 'enhanced_pdf_export_unlock'];
export const REWARD_ACCESS_MS = 24 * 3600 * 1000; // an unlocked report stays unlocked for 24 hours

type Unlock = { grantedAtMs: number; expiresAtMs: number; rewardId: string };
export interface KeyValueStore { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void>; }

export class RewardLedger {
  private state: Record<string, Unlock> = {};
  private seen = new Set<string>();
  private loaded = false;
  constructor(private store: KeyValueStore, private storageKey = 'ad_reward_ledger_v1') {}

  private async load() {
    if (this.loaded) return;
    try {
      const raw = await this.store.getItem(this.storageKey);
      const parsed = raw ? JSON.parse(raw) : {};
      for (const [k, v] of Object.entries(parsed as Record<string, Unlock>)) {
        if (v && Number.isFinite(v.expiresAtMs)) { this.state[k] = v; this.seen.add(v.rewardId); }
      }
    } catch { this.state = {}; }
    this.loaded = true;
  }
  private async save() { try { await this.store.setItem(this.storageKey, JSON.stringify(this.state)); } catch { /* keep going in memory */ } }

  private static key(action: RewardAction, ref: string) { return `${action}::${ref}`; }

  /**
   * Records ONE reward. `rewardId` is a unique id for this earned reward (the server transaction id,
   * or a local id). Replaying the same id grants nothing. Returns true only when a NEW unlock was made.
   */
  async grant(action: RewardAction, ref: string, rewardId: string, nowMs: number): Promise<boolean> {
    await this.load();
    if (!REWARD_ACTIONS.includes(action) || !ref || !rewardId) return false;
    if (this.seen.has(rewardId)) return false;
    this.seen.add(rewardId);
    this.state[RewardLedger.key(action, ref)] = { grantedAtMs: nowMs, expiresAtMs: nowMs + REWARD_ACCESS_MS, rewardId };
    await this.save();
    return true;
  }

  /** Is this exact feature + report unlocked right now? A different feature or report is not. */
  async isUnlocked(action: RewardAction, ref: string, nowMs: number): Promise<boolean> {
    await this.load();
    const u = this.state[RewardLedger.key(action, ref)];
    return !!u && u.expiresAtMs > nowMs;
  }
}
