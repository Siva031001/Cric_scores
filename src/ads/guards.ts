// Rules that stop ads from being shown too often. Pure, so they can be tested.

export interface AdGuardState { showing: boolean; lastShownAt: number; seen: Set<string> }
export const newGuardState = (): AdGuardState => ({ showing: false, lastShownAt: 0, seen: new Set() });

export const MIN_GAP_MS = 45_000;

/** Returns null when an ad may show, or the reason it may not. */
export function blockReason(st: AdGuardState, now: number, key?: string): string | null {
  if (st.showing) return 'another-ad-showing';
  if (now - st.lastShownAt < MIN_GAP_MS) return 'too-soon';
  if (key && st.seen.has(key)) return 'already-shown-for-this-view';
  return null;
}
export const markShown = (st: AdGuardState, now: number, key?: string) => {
  st.lastShownAt = now; if (key) st.seen.add(key);
};
