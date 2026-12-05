/**
 * Leaves in the wind (D-068). Drawing only: a swaying face leans one pixel to
 * the east now and then, as a gust passes over the island from the north
 * west. Cells close together lean at nearly the same moment, so a canopy
 * moves as one.
 */

/** How long one gust takes to come round again. */
export const GUST_MS = 4200;
/** How much later a gust reaches the next cell east or south. */
const GUST_TRAVEL_MS = 140;
/** The part of each round that leaves lean: from, to. */
const LEAN: readonly [number, number] = [0.62, 0.86];

/** How many pixels east a swaying face in cell (x, y) leans at this moment: 0 or 1. */
export function swayAt(timeMs: number, x: number, y: number): 0 | 1 {
  const at = timeMs - (x + y) * GUST_TRAVEL_MS;
  const share = (((at % GUST_MS) + GUST_MS) % GUST_MS) / GUST_MS;
  return share >= LEAN[0] && share < LEAN[1] ? 1 : 0;
}
