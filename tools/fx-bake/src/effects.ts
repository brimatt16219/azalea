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
  /** A stock pixelfx effect, as "category/name". */
  source?: string;
  /**
   * One of our own effect files (D-317), as "category/name" under
   * tools/fx-bake/effects, drawn at our scale on pixelfx's core.
   */
  effect?: string;
  /** Handed to the effect beside its colors (a radius, a count, a seed). */
  options?: Record<string, unknown>;
  /**
   * How much of pixelfx's light to keep, 0 to 1. A small effect wants a
   * little of the halo; the game's own light map does the rest. 1 by default.
   */
  lightK?: number;
  /** Fainter pixels kept on a checkerboard rather than dropped. */
  dither?: boolean;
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
/**
 * Our own effects (D-317). Each is drawn once in the metal ramp with a white
 * glow; the "element" look set in looks.json recolors it per element.
 */
const METAL = {
  palette: ["metal_2", "metal_3", "metal_4", "metal_5", "glow_3"],
  sparks: ["glow_3", "metal_5", "metal_4", "metal_3"],
};

/** One of ours, baked small at 12 frames a second with a little of its halo. */
const ours = (id: string, effect: string, extra: Partial<EffectSpec> = {}): EffectSpec => ({
  id,
  effect,
  fps: 12,
  alphaCut: 0.5,
  lightK: 0.35,
  dither: true,
  colors: {},
  ...extra,
});

/** Each boss's calm: its id, the ramp it glows in and the motif it scatters. */
const BOSS_CALMS: readonly (readonly [string, string, string])[] = [
  ["old_prickle", "grass", "leaves"],
  ["great_puffbun", "petal", "petals"],
  ["old_mossback", "leaf", "spores"],
  ["mycelial_mother", "petal", "spores"],
  ["dune_warden", "wood", "sand"],
  ["ruin_sentinel", "stone", "sparks"],
  ["rime_stag_king", "water", "snow"],
  ["old_smolder", "warm", "embers"],
  ["squall_matron", "sky", "feathers"],
  ["overseer", "metal", "gears"],
  ["unraveled", "petal", "stars"],
  ["hive_mother", "wood", "honey"],
];

/** A ramp of the locked palette as five names, dark to light (a short ramp repeats its ends). */
function rampOf(ramp: string): string[] {
  const sizes: Record<string, number> = {
    grass: 5,
    leaf: 4,
    wood: 5,
    stone: 5,
    soil: 4,
    water: 4,
    sky: 4,
    metal: 5,
    warm: 5,
    petal: 5,
    skin: 6,
    ink: 3,
    glow: 3,
  };
  const n = sizes[ramp] ?? 5;
  return [0, 1, 2, 3, 4].map((i) => `${ramp}_${1 + Math.round((i * (n - 1)) / 4)}`);
}

const SAND = ["wood_2", "wood_4", "warm_4", "warm_5", "glow_3"];
const SNOW = ["sky_2", "sky_3", "stone_5", "sky_4", "sky_4"];

/** Each family's break: the drawing it uses and its ramp. */
const BREAKS: readonly (readonly [string, string, string[]])[] = [
  ["earth", "chunks", rampOf("soil")],
  ["sand", "chunks", SAND],
  ["stone", "chunks", rampOf("stone")],
  ["ore", "chunks", ["stone_2", "stone_3", "stone_4", "metal_4", "glow_3"]],
  ["wood", "chunks", rampOf("wood")],
  ["leaves", "leaves", rampOf("leaf")],
  ["glass", "shards", ["sky_1", "sky_2", "sky_3", "sky_4", "glow_3"]],
  ["metal", "chunks", rampOf("metal")],
  ["crystal", "shards", ["water_2", "water_3", "petal_4", "sky_4", "glow_3"]],
  ["magic", "shards", rampOf("petal")],
];

/** Each ground's footstep: the drawing it uses and its ramp. */
const STEPS: readonly (readonly [string, string, string[]])[] = [
  ["grass", "grass", rampOf("grass")],
  ["dirt", "dust", rampOf("soil")],
  ["sand", "dust", SAND],
  ["stone", "dust", rampOf("stone")],
  ["wood", "dust", rampOf("wood")],
  ["snow", "dust", SNOW],
  ["water", "splash", rampOf("water")],
];

/** Each ambient: the drawing it uses and, when not the drawing's own, its ramp. */
const AMBIENTS: readonly (readonly [string, string, string[]?])[] = [
  ["glint", "glint"],
  ["shimmer", "glint", ["petal_3", "petal_4", "sky_4", "water_4", "sky_4"]],
  ["ripple", "ripple"],
  ["drip", "drip"],
  ["leaf", "leaf"],
  ["petal", "leaf", rampOf("petal")],
  ["sparkle", "sparkle"],
  ["moss", "sparkle", ["leaf_3", "leaf_4", "grass_5", "glow_2", "glow_3"]],
  ["smoke", "smoke"],
  ["bubble", "bubble"],
];

/** Each machine family's finish puff, in its ramp. */
const MACHINE_DONE: readonly (readonly [string, string[]])[] = [
  ["heat", ["warm_2", "warm_3", "stone_3", "stone_4", "warm_5"]],
  ["torque", rampOf("wood")],
  ["spark", ["sky_2", "sky_3", "sky_4", "glow_2", "glow_3"]],
  ["liquid", rampOf("water")],
  ["magic", rampOf("petal")],
  ["cook", ["stone_3", "stone_4", "stone_5", "warm_4", "glow_3"]],
  ["plain", rampOf("stone")],
];

/** Each celebration burst, in its colors. */
const EVENT_BURSTS: readonly (readonly [string, string[]])[] = [
  ["quest", ["grass_3", "grass_4", "glow_2", "glow_3", "grass_5"]],
  ["festival", ["petal_2", "petal_3", "petal_4", "glow_3", "petal_5"]],
  ["minigame", ["warm_2", "warm_3", "warm_4", "glow_3", "warm_5"]],
  ["boon", ["sky_2", "sky_3", "sky_4", "glow_3", "petal_5"]],
  ["wake", ["glow_1", "glow_2", "glow_3", "sky_4", "sky_4"]],
];

/** The calling set pieces (v0.7 10.3), one bake per calling in its own colors and motif. */
const CALLING_LOOKS: readonly (readonly [string, string, string])[] = [
  ["engineer", "metal", "sparks"],
  ["florist", "petal", "petals"],
  ["arcanist", "water", "runes"],
  ["heartwright", "warm", "stars"],
  ["rancher", "grass", "leaves"],
  ["chef", "wood", "bubbles"],
  ["wayfarer", "sky", "stars"],
  ["mason", "stone", "sparks"],
];

/** The other owed set pieces (v0.7 and v0.8 10.3): ramp, motif, emblem, pillar. */
const SET_PIECES: readonly (readonly [string, string, string, string, number])[] = [
  ["nectar_bloom", "petal", "petals", "none", 1],
  ["brew_done", "water", "bubbles", "pot", 0],
  ["ritual_rise", "glow", "runes", "none", 1],
  ["infusion_done", "petal", "runes", "none", 1],
  ["enchant_take", "water", "runes", "book", 0],
  ["research_solved", "sky", "pages", "book", 0],
  ["bookwyrm_rise", "wood", "pages", "none", 0],
  ["unravel", "petal", "threads", "none", 1],
  ["bud_open", "petal", "petals", "sprout", 1],
  ["species_bred", "leaf", "leaves", "sprout", 0],
  ["queen_crowned", "glow", "bees", "crown", 0],
  ["workshop_open", "warm", "sparks", "key", 0],
  ["district_formed", "glow", "stars", "banner", 1],
  ["museum_set", "glow", "stars", "eye", 0],
  ["hive_mother_calm", "wood", "bees", "crown", 1],
  // Heartcraft (v0.9, 10.4): warm rose.
  ["font_tier", "petal", "runes", "none", 1],
  ["vitality_give", "petal", "petals", "heart", 0],
  ["rite_begin", "warm", "runes", "none", 1],
  // The rest of v0.9's 10.4 (D-371): Stargazing, Spellweaving, golems, familiars, the Fallen
  // Star, the second bud and the two festivals.
  ["attune", "sky", "stars", "none", 1],
  ["trace_done", "sky", "stars", "eye", 0],
  ["starmetal", "metal", "sparks", "none", 0],
  ["glyph_learn", "water", "runes", "book", 0],
  ["spell_burst", "petal", "runes", "none", 0],
  ["golem_wake", "metal", "sparks", "key", 0],
  ["familiar_bind", "petal", "threads", "heart", 0],
  ["fallen_star_rise", "glow", "stars", "none", 1],
  ["bud_open_2", "petal", "petals", "sprout", 1],
  ["starfall", "sky", "stars", "none", 1],
  ["hollow_lantern", "warm", "sparks", "none", 0],
];

const OURS: EffectSpec[] = [
  // Hits (row 0 and 1), in the metal ramp for the element looks.
  ours("fx.hit.spark", "hit/spark", { colors: METAL }),
  ours("fx.hit.slash", "hit/slash", { colors: METAL }),
  ours("fx.hit.pierce", "hit/pierce", { colors: METAL }),
  ours("fx.hit.thunk", "hit/thunk", { colors: METAL }),
  ours("fx.hit.magic", "hit/magic", { colors: METAL }),
  ours("fx.hit.crit", "hit/crit", { colors: METAL }),
  ours("fx.hit.block", "hit/block", { colors: METAL }),
  ours("fx.hit.heal", "hit/heal"),
  // Casts, one per group of patterns.
  ...["flash", "ring", "swirl", "sprout", "bubble", "arc", "smear"].map((name) =>
    ours(`fx.cast.${name}`, `cast/${name}`, { colors: { palette: METAL.palette } }),
  ),
  // Statuses, each in its own colors, played as loops on whoever holds them.
  ...[
    "singed",
    "poisoned",
    "chilled",
    "shocked",
    "slowed",
    "rooted",
    "soaked",
    "dazzled",
    "updraft",
  ].map((name) => ours(`fx.status.${name}`, `status/${name}`, { fps: 10, lightK: 0.25 })),
  // Creatures (row 2): wind-ups by the kind of attack, soothing, arriving and going.
  ...["gather", "aim", "stomp", "flap"].map((name) =>
    ours(`fx.creature.${name}`, `creature/${name}`, { fps: 10, lightK: 0.3 }),
  ),
  ours("fx.creature.soothe", "creature/soothe"),
  ours("fx.creature.spawn", "creature/spawn"),
  ours("fx.boss.phase", "boss/phase", { lightK: 0.4 }),
  // A set piece for each Keeper and mini-boss soothed, in its own colors and motif.
  ...BOSS_CALMS.map(([boss, ramp, motif]) =>
    ours(`fx.boss.calm_${boss}`, "boss/calm", {
      fps: 8,
      lightK: 0.4,
      options: { motif },
      colors: { palette: rampOf(ramp) },
    }),
  ),
  // Blocks (row 3): the three break drawings in each family's ramp, and a place puff.
  ...BREAKS.map(([family, effect, palette]) =>
    ours(`fx.block.break_${family}`, `block/${effect}`, { colors: { palette } }),
  ),
  ours("fx.block.place", "block/place"),
  // A footstep for each ground.
  ...STEPS.map(([ground, effect, palette]) =>
    ours(`fx.step.${ground}`, `step/${effect}`, { colors: { palette } }),
  ),
  // Blocks at rest, and weather on them (call 46).
  ...AMBIENTS.map(([name, effect, palette]) =>
    ours(`fx.ambient.${name}`, `ambient/${effect}`, {
      fps: 10,
      lightK: 0.25,
      ...(palette ? { colors: { palette } } : {}),
    }),
  ),
  ...["splash", "settle", "frost", "puddle", "flake"].map((name) =>
    ours(`fx.weather.${name}`, `weather/${name}`, { fps: 10, lightK: 0.2 }),
  ),
  // Machines and events (row 4).
  ...MACHINE_DONE.map(([family, palette]) =>
    ours(`fx.machine.done_${family}`, "machine/puff", { colors: { palette } }),
  ),
  ours("fx.machine.spin", "machine/spin", { fps: 10, lightK: 0.25 }),
  ours("fx.machine.sparks", "machine/sparks", { fps: 10, lightK: 0.35 }),
  ours("fx.machine.steam", "machine/steam", { fps: 10, lightK: 0.2 }),
  ours("fx.machine.bubble", "ambient/bubble", {
    fps: 10,
    lightK: 0.2,
    colors: { palette: rampOf("water") },
  }),
  ...EVENT_BURSTS.map(([name, palette]) =>
    ours(`fx.event.${name}`, "event/burst", { colors: { palette } }),
  ),
  ours("fx.event.levelup", "event/rise", { lightK: 0.35 }),
  ours("fx.event.wave", "event/ring", {
    lightK: 0.3,
    colors: { palette: ["sky_1", "sky_2", "sky_3", "sky_4", "sky_4"] },
  }),
  ours("fx.event.voyage", "event/cloud", { lightK: 0.2 }),
  ours("fx.player.down", "player/down", { lightK: 0.3 }),
  // The night sky (row 5): the moon's eight phases as frames, a shooting star and the winter aurora.
  ours("fx.sky.moon", "sky/moon", { fps: 10, lightK: 0, dither: false }),
  ours("fx.sky.meteor", "sky/meteor", { fps: 15, lightK: 0.3 }),
  ours("fx.sky.aurora", "sky/aurora", { fps: 8, lightK: 0, dither: false }),
  // The small motes v0.7 owed (v0.9 row 6c): kind and the three tones of its ramp.
  ...(
    [
      ["petal", ["petal_3", "petal_4", "petal_5"]],
      ["fleck", ["stone_3", "stone_4", "stone_5"]],
      ["sun", ["warm_3", "warm_4", "glow_3"]],
      ["drop", ["water_2", "water_3", "water_4"]],
      ["chime", ["sky_2", "sky_3", "sky_4"]],
      ["bubble", ["water_2", "water_3", "sky_4"]],
      ["steam", ["stone_4", "stone_5", "sky_4"]],
      ["page", ["wood_4", "metal_4", "metal_5"]],
    ] as const
  ).map(([kind, palette]) =>
    ours(`fx.mote.${kind}`, "particle/mote", {
      fps: 10,
      lightK: 0,
      dither: false,
      options: { kind },
      colors: { palette: [...palette] },
    }),
  ),
  // A bee for working hives (v0.8, 10.4).
  ours("fx.bee", "creature/bee", { fps: 10, lightK: 0, dither: false }),
  // The owed set pieces (v0.9 row 6).
  ...CALLING_LOOKS.flatMap(([calling, ramp, motif]) => [
    ours(`fx.calling_awaken_${calling}`, "set/piece", {
      fps: 10,
      lightK: 0.4,
      options: { motif, emblem: "none", pillar: 1 },
      colors: { palette: rampOf(ramp) },
    }),
    ours(`fx.capstone_burst_${calling}`, "set/piece", {
      fps: 10,
      lightK: 0.4,
      options: { motif, emblem: "none", pillar: 0, seed: 62 },
      colors: { palette: rampOf(ramp) },
    }),
  ]),
  ...SET_PIECES.map(([id, ramp, motif, emblem, pillar]) =>
    ours(`fx.${id}`, "set/piece", {
      fps: 10,
      lightK: 0.4,
      options: { motif, emblem, pillar },
      colors: { palette: rampOf(ramp) },
    }),
  ),
];

export const EFFECTS: readonly EffectSpec[] = [
  ...OURS,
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
