/** Short text for a ball circle. Drops the dismissal note: "1W(RO)" -> "1W". */
export const ballLabel = (result?: string): string =>
  (result ?? '').replace(/\(.*\)$/, '').slice(0, 3);
