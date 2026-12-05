/**
 * A plot that rises is drawn rising (11.4): its new blocks and tile entities
 * come up from below and fade in. Drawing only. The blocks are already where
 * the host put them.
 */
export const RISE = {
  /** How long the rise takes. */
  ms: 1500,
  /** How far below its place a block starts, in world pixels. */
  fromPx: 24,
  /**
   * How long after `plotRaised` the block changes still count as the rise.
   * They come in the same tick, right after it.
   */
  windowMs: 500,
} as const;

/** How far below its place a rising thing is, and how solid, a while after the rise began. */
export function riseAt(ageMs: number): { dy: number; alpha: number } {
  const u = Math.min(1, Math.max(0, ageMs / RISE.ms));
  // Quick at first, settling softly at the end.
  const eased = 1 - (1 - u) ** 3;
  return { dy: Math.round(RISE.fromPx * (1 - eased)), alpha: Math.min(1, 0.2 + eased) };
}
