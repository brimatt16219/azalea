/**
 * The sky behind the islands (call 35, D-144). It is one flat color while
 * the Azalea has a petal or none, and each Blooming from the second lays one
 * more band of the sky ramp toward the horizon, so a world that has bloomed
 * looks wider and brighter. Drawing only: nothing in the rules reads it.
 */
export interface SkyBand {
  /** Where the band starts and ends, as a share of the view's height from the top. */
  readonly from: number;
  readonly to: number;
  /** A color of the locked palette. */
  readonly color: string;
}

/** Bands each petal adds, from the second on. The base color under them is `sky_2`. */
const LAYERS: readonly SkyBand[] = [
  { from: 0.66, to: 1, color: "sky_3" },
  { from: 0.86, to: 1, color: "sky_4" },
  { from: 0, to: 0.16, color: "sky_1" },
  { from: 0.92, to: 1, color: "petal_4" },
];

export function skyBands(blooms: number): readonly SkyBand[] {
  return LAYERS.slice(0, Math.max(0, Math.min(5, blooms) - 1));
}
