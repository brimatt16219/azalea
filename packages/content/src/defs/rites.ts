import { ORBS } from "./heartcraft";
import { metalToolRecipes, metalTools } from "./magicGear";
import { defineBlock, defineItem, defineModifier, defineRecipe, defineTileEntity } from "../define";

/**
 * Heartcraft's lasting rites (docs/30-milestone-v0.9-spec.md, 5.2, D-322,
 * D-352): a pattern of ritual stones round a Master Stone, started with an
 * activation crystal from the starter's Wellspring, drawing upkeep each game
 * hour of play and pausing while it cannot. And the circle rituals that use
 * Vitality: the ritual stones themselves and an orb bound anew.
 */

const CANOPY = { flag: "bloom.3" } as const;
const tagged = (...tags: string[]): string[] => tags;
const roll = (item: string) => ({ item, min: 1, max: 1, chance: 1 });

/** The five kinds of ritual stone (5.2), each with the ramp its look takes. */
export const RITE_STONES = ["water", "fire", "earth", "air", "dusk"] as const;
export type RiteStone = (typeof RITE_STONES)[number];

export type RiteEffect =
  "plenty" | "deep_well" | "kiln_heart" | "gathering" | "mending" | "fair_weather" | "open_sky";

export interface RiteDef {
  readonly id: string;
  readonly effect: RiteEffect;
  /** Its stones, by their place from the Master Stone on its layer. */
  readonly stones: readonly {
    readonly dx: number;
    readonly dy: number;
    readonly stone: RiteStone;
  }[];
  /** VT from the starter's Wellspring to begin it, and each game hour after (a day for Fair Weather). */
  readonly start: number;
  readonly upkeep: number;
  /** Tiles from the Master Stone its effect reaches. */
  readonly radius: number;
}

type Place = { dx: number; dy: number; stone: RiteStone };
const orth = (r: number, stone: RiteStone): Place[] => [
  { dx: r, dy: 0, stone },
  { dx: -r, dy: 0, stone },
  { dx: 0, dy: r, stone },
  { dx: 0, dy: -r, stone },
];
const diag = (r: number, stone: RiteStone): Place[] => [
  { dx: r, dy: r, stone },
  { dx: -r, dy: r, stone },
  { dx: r, dy: -r, stone },
  { dx: -r, dy: -r, stone },
];
const knight = (stone: RiteStone): Place[] =>
  [
    [1, 3],
    [-1, 3],
    [1, -3],
    [-1, -3],
    [3, 1],
    [-3, 1],
    [3, -1],
    [-3, -1],
  ].map(([dx, dy]) => ({ dx: dx ?? 0, dy: dy ?? 0, stone }));

/** Every rite of 5.2: the patterns grow with the rite, 4 stones up to 24. */
export const RITES: readonly RiteDef[] = [
  {
    id: "rite.deep_well",
    effect: "deep_well",
    stones: orth(2, "water"),
    start: 2000,
    upkeep: 20,
    radius: 1,
  },
  {
    id: "rite.gathering",
    effect: "gathering",
    stones: diag(1, "air"),
    start: 3000,
    upkeep: 40,
    radius: 8,
  },
  {
    id: "rite.plenty",
    effect: "plenty",
    stones: [...orth(2, "earth"), ...diag(2, "water")],
    start: 5000,
    upkeep: 100,
    radius: 7,
  },
  {
    id: "rite.kiln_heart",
    effect: "kiln_heart",
    stones: [...orth(2, "fire"), ...diag(2, "fire")],
    start: 10000,
    upkeep: 150,
    radius: 1,
  },
  {
    id: "rite.mending",
    effect: "mending",
    stones: [...orth(2, "earth"), ...diag(2, "water"), ...orth(3, "dusk")],
    start: 8000,
    upkeep: 120,
    radius: 6,
  },
  {
    id: "rite.fair_weather",
    effect: "fair_weather",
    stones: [...orth(2, "air"), ...diag(2, "air"), ...orth(3, "water"), ...diag(3, "air")],
    start: 20000,
    upkeep: 400,
    radius: 0,
  },
  {
    id: "rite.open_sky",
    effect: "open_sky",
    stones: [
      ...orth(2, "air"),
      ...diag(2, "air"),
      ...orth(3, "air"),
      ...diag(3, "dusk"),
      ...knight("air"),
    ],
    start: 50000,
    upkeep: 600,
    radius: 12,
  },
];

export const riteDef = (id: string): RiteDef | undefined => RITES.find((one) => one.id === id);

const STONE_LOOK: Record<RiteStone, string> = {
  water: "water",
  fire: "fire",
  earth: "earth",
  air: "air",
  dusk: "dusk",
};

export const riteBlocks = RITE_STONES.map((stone) =>
  defineBlock({
    solid: true,
    walkableTop: true,
    shape: "cube",
    minTier: 0,
    id: `block.ritual_stone_${stone}`,
    name: `block.ritual_stone_${stone}.name`,
    hardness: 2,
    tool: "pickaxe",
    drops: { rolls: [roll(`item.ritual_stone_${stone}`)] },
    sprite: "block.heart_rune_blank",
    faces: {
      top: `block.heart_rune.top@${STONE_LOOK[stone]}`,
      front: `block.heart_rune.front@${STONE_LOOK[stone]}`,
    },
    tags: tagged("stone", "ritual_stone", `ritual_stone_${stone}`),
  }),
);

export const riteItems = [
  defineItem({
    id: "item.sapsteel_ingot",
    name: "item.sapsteel_ingot.name",
    description: "item.sapsteel_ingot.desc",
    maxStack: 99,
    sprite: "item.ingot@sapsteel",
    tags: ["ingot", "magic"] as string[],
  }),
  ...metalTools("sapsteel", ["magic"]),
  ...RITE_STONES.map((stone) =>
    defineItem({
      id: `item.ritual_stone_${stone}`,
      name: `block.ritual_stone_${stone}.name`,
      description: "item.ritual_stone.desc",
      sprite: `item.heart_rune@${STONE_LOOK[stone]}`,
      maxStack: 64,
      places: `block.ritual_stone_${stone}`,
      sellPrice: 30,
      tags: tagged("ritual_stone"),
    }),
  ),
  defineItem({
    id: "item.master_stone",
    name: "item.master_stone.name",
    description: "item.master_stone.desc",
    sprite: "item.master_stone",
    maxStack: 1,
    places: "te.master_stone",
    sellPrice: 400,
    tags: tagged("magic"),
  }),
  defineItem({
    id: "item.activation_crystal",
    name: "item.activation_crystal.name",
    description: "item.activation_crystal.desc",
    sprite: "item.activation_crystal",
    maxStack: 1,
    sellPrice: 200,
    tags: tagged("magic", "activation_crystal"),
  }),
];

export const riteEntities = [
  defineTileEntity({
    id: "te.master_stone",
    name: "item.master_stone.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 2,
      tool: "pickaxe",
      minTier: 0,
      drops: { rolls: [roll("item.master_stone")] },
    },
    components: [{ kind: "masterStone" }, { kind: "light", value: 1, color: "petal" }],
    sprite: "te.master_stone.idle",
    looks: { working: "te.master_stone.working" },
    tags: tagged("magic", "master_stone"),
  }),
];

/** What each ritual stone is made with, in the order of `RITE_STONES`. */
const RITE_TOKEN = [
  "item.wood_bucket_water",
  "item.charcoal",
  "item.dirt",
  "item.gust_feather",
  "item.glow_moss",
] as const;

const FONT = "station.font";
const ALTAR = "station.ritual_altar";

export const riteRecipes = [
  // The Master Stone and the crystal are made at the Font (5.2).
  defineRecipe({
    id: "recipe.master_stone",
    station: FONT,
    inputs: [
      { ref: { item: "item.tablet_reinforced" }, count: 1 },
      { ref: { item: "item.livingstone" }, count: 4 },
    ],
    outputs: [{ item: "item.master_stone", count: 1 }],
    timeSec: 6,
    font: { vt: 5000, tier: 2 },
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.activation_crystal",
    station: FONT,
    inputs: [
      { ref: { item: "item.tablet_blank" }, count: 1 },
      { ref: { item: "item.glass" }, count: 2 },
    ],
    outputs: [{ item: "item.activation_crystal", count: 1 }],
    timeSec: 4,
    font: { vt: 3000, tier: 2 },
    requires: CANOPY,
  }),
  // The ritual stones are a circle ritual that uses Vitality (5.2: the ward stones).
  ...RITE_STONES.map((stone, i) =>
    defineRecipe({
      id: `recipe.ritual_stone_${stone}`,
      station: ALTAR,
      inputs: [
        { ref: { item: "item.tablet_blank" }, count: 1 },
        { ref: { item: "item.livingstone" }, count: 4 },
        // A bucket of water comes back empty.
        RITE_TOKEN[i] === "item.wood_bucket_water"
          ? { ref: { tag: "bucket_water" }, count: 1, emptied: true }
          : { ref: { item: RITE_TOKEN[i] ?? "item.cobblestone" }, count: 1 },
      ],
      outputs: [{ item: `item.ritual_stone_${stone}`, count: 4 }],
      timeSec: 8,
      ritual: { vitality: 1000 },
      requires: CANOPY,
    }),
  ),
  // Sapsteel: iron on the altar, imbued tablets on the pedestals (5.2, D-353).
  defineRecipe({
    id: "recipe.ritual_sapsteel",
    station: ALTAR,
    inputs: [
      { ref: { item: "item.iron_ingot" }, count: 1 },
      { ref: { item: "item.tablet_imbued" }, count: 2 },
    ],
    outputs: [{ item: "item.sapsteel_ingot", count: 1 }],
    timeSec: 8,
    ritual: { vitality: 800 },
    requires: CANOPY,
  }),
  ...metalToolRecipes("sapsteel", CANOPY),
  // An orb bound anew: its new binder is whoever begins the ritual (5.2).
  ...ORBS.map((tier) =>
    defineRecipe({
      id: `recipe.ritual_rebind_${tier}`,
      station: ALTAR,
      inputs: [
        { ref: { item: `item.orb_${tier}` }, count: 1 },
        { ref: { item: "item.tablet_blank" }, count: 1 },
      ],
      outputs: [{ item: `item.orb_${tier}`, count: 1 }],
      timeSec: 6,
      ritual: { vitality: 500, effect: "rebind" },
      requires: CANOPY,
    }),
  ),
];

export const riteModifiers = [
  defineModifier({
    id: "modifier.rite_open_sky",
    name: "modifier.rite_open_sky.name",
    effects: [
      { stat: "glide", op: "add", value: 4 },
      { stat: "glideDrop", op: "add", value: 3 },
    ],
  }),
];
