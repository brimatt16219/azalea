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

/**
 * A region's sky (v0.5, 11.2, D-192): the sky ramp's four tones, top to
 * horizon, as the region's own ramp names them. Home Skies keeps the plain
 * sky, so a world that never sails looks as it always did.
 */
const REGION_TONES: Readonly<Record<string, readonly [string, string, string, string]>> = {
  sky: ["sky_1", "sky_2", "sky_3", "sky_4"],
  warm: ["glow_1", "glow_2", "glow_3", "sky_4"],
  water: ["water_3", "water_4", "sky_3", "sky_4"],
  stone: ["stone_2", "stone_3", "stone_4", "stone_5"],
  // Wisteria Reach's dusk (v0.7, 10.2, D-269): violet overhead, pale pink at the horizon.
  petal: ["petal_2", "petal_3", "petal_4", "petal_5"],
};

const SKY_TONES = ["sky_1", "sky_2", "sky_3", "sky_4"];

/** A color of the plain sky as the region's ramp has it. */
export function inRegion(color: string, ramp: string): string {
  const tones = REGION_TONES[ramp] ?? REGION_TONES["sky"];
  const at = SKY_TONES.indexOf(color);
  return at >= 0 && tones ? (tones[at] ?? color) : color;
}

/**
 * The bands over the view for a world that has bloomed `blooms` times, in a
 * region whose sky is the ramp `ramp`. Outside the plain sky the region's base
 * color is laid first, over the whole view, with its low band from the start.
 */
export function skyBands(blooms: number, ramp = "sky"): readonly SkyBand[] {
  const petals = LAYERS.slice(0, Math.max(0, Math.min(5, blooms) - 1));
  if (ramp === "sky" || !REGION_TONES[ramp]) return petals;
  // A region's sky always fades toward its horizon, so it reads as a sky and not a wall.
  const first = LAYERS[0];
  const bands = petals.length > 0 || !first ? petals : [first];
  return [
    { from: 0, to: 1, color: inRegion("sky_2", ramp) },
    ...bands.map((band) => ({ ...band, color: inRegion(band.color, ramp) })),
  ];
}
