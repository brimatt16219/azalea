/**
 * What is baked from pixelfx (D-049, docs/23-milestone-v0.2-spec.md 11.3).
 * pixelfx is MIT, github.com/patch-gg/pixelfx. Its code never ships: this
 * tool runs it once, by hand, and the sprites it writes are committed.
 */

/** The commit the committed sprites were baked from. The tool refuses any other. */
export const PIXELFX_COMMIT = "5294518ce7c72e48b6100a744596e0acf57f2826";

export interface EffectSpec {
  /** Our sprite id. It is written to packages/art/pixel/<id with "/" for ".">.pixel.json. */
  id: string;
  /** The pixelfx effect, as "category/name". */
  source: string;
  /** Frames a second. pixelfx draws at 30. A pixel art effect reads well at 10 to 12. */
  fps: number;
  /** Only this much of the effect, in seconds from its start. Left out for all of it. */
  seconds?: number;
  /** A pixel this solid or more is kept, the rest is dropped: a sprite has no half alpha (D-048). */
  alphaCut: number;
  /** Handed to the effect. Colors are names from the locked palette and are turned into hex. */
  colors: Record<string, readonly string[]>;
}

/**
 * The trial (D-064) baked three. Only the Blooming burst stayed: pixelfx
 * draws for a 24x38 character and a 320x180 screen, so its smallest pickup
 * burst is four tiles wide and its rain fills the screen for 240 frames.
 * Small effects are engine particles instead.
 */
export const EFFECTS: readonly EffectSpec[] = [
  {
    id: "fx.bloom_burst",
    source: "nature/healing-bloom",
    fps: 10,
    alphaCut: 0.55,
    colors: {
      palette: [
        "leaf_1",
        "grass_1",
        "leaf_2",
        "grass_2",
        "grass_3",
        "grass_4",
        "grass_5",
        "glow_3",
      ],
      petal: ["petal_1", "petal_3", "petal_4", "petal_5"],
      heart: ["warm_3", "warm_4", "glow_2", "glow_3"],
    },
  },
];
