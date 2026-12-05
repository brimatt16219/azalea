import { balance } from "../balance";
import {
  defineBlock,
  defineItem,
  defineMutation,
  definePodOutcome,
  defineRecipe,
  defineSpecies,
  defineStructure,
  defineTileEntity,
} from "../define";
import { FOOD } from "./food";

/**
 * v0.3 stage B, Fields in Season (docs/24-milestone-v0.3-spec.md, 5.1 to
 * 5.5): seven new crops with seasons, three fruit trees, mushroom logs,
 * speed feed and rich loam, two sprinklers and the mutations a harvest can
 * roll. The rules that use them arrive in the next PR.
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;
const FARMING = { skill: "skill.farming", amount: 6 } as const;
const { farming } = balance;
/** A calendar day in seconds: 20 game hours of one real minute each. */
const DAY_SEC = balance.time.hoursPerDay * 60;

const SPRING = "season.spring";
const SUMMER = "season.summer";
const AUTUMN = "season.autumn";
const WINTER = "season.winter";

/** Tags as plain strings, so a family's tag lists stay one type. */
const tagged = (...tags: string[]): string[] => tags;

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const roll = (item: string, min: number, max: number, chance = 1) => ({ item, min, max, chance });

// Crops (5.4)

interface CropSpec {
  seasons: readonly string[];
  /** Days of growth in the table of 5.4, each `farming.growthDaySec` long. */
  days: number;
  /** Days for a regrowing crop to ripen again after a harvest. */
  regrowDays?: number;
  produce: readonly [number, number];
  /** The chance of seeds back. A crop that regrows gives fewer. */
  seeds: readonly [number, number, number];
  qualityBonus?: number;
}

const CROPS = {
  wheat: { seasons: [SUMMER, AUTUMN], days: 4, produce: [1, 2], seeds: [1, 2, 1] },
  tomato: {
    seasons: [SUMMER],
    days: 6,
    regrowDays: 3,
    produce: [2, 3],
    seeds: [1, 1, 0.5],
  },
  onion: { seasons: [SPRING, AUTUMN], days: 5, produce: [1, 2], seeds: [1, 2, 1] },
  pepper: {
    seasons: [SUMMER, AUTUMN],
    days: 5,
    regrowDays: 3,
    produce: [2, 3],
    seeds: [1, 1, 0.5],
  },
  pumpkin: {
    seasons: [AUTUMN],
    days: 9,
    produce: [1, 1],
    seeds: [1, 2, 1],
    qualityBonus: 10,
  },
  strawberry: {
    seasons: [SPRING],
    days: 6,
    regrowDays: 4,
    produce: [2, 4],
    seeds: [1, 1, 0.5],
  },
  sugar_beet: { seasons: [AUTUMN, WINTER], days: 6, produce: [1, 2], seeds: [1, 2, 1] },
} as const satisfies Record<string, CropSpec>;

export type FieldCrop = keyof typeof CROPS;
const CROP_NAMES = Object.keys(CROPS) as FieldCrop[];

/** Seeds for each crop that grows in this season, for the sieve tables (5.13). */
export const cropsIn = (season: string): FieldCrop[] =>
  CROP_NAMES.filter((name) => (CROPS[name].seasons as readonly string[]).includes(season));

const STAGES = 4;

const fieldSpecies = CROP_NAMES.map((name) => {
  const crop: CropSpec = CROPS[name];
  const [min, max] = crop.produce;
  const [seedMin, seedMax, seedChance] = crop.seeds;
  return defineSpecies({
    id: `species.${name}`,
    kind: "crop",
    stages: STAGES,
    stageSec: (crop.days * farming.growthDaySec) / STAGES,
    needsWater: true,
    seasons: [...crop.seasons],
    ...(crop.regrowDays !== undefined ? { regrowSec: crop.regrowDays * farming.growthDaySec } : {}),
    ...(crop.qualityBonus !== undefined ? { qualityBonus: crop.qualityBonus } : {}),
    harvest: {
      rolls: [
        roll(`item.${name}`, min, max),
        roll(`item.${name}_seeds`, seedMin, seedMax, seedChance),
      ],
    },
    unripeDrops: one(`item.${name}_seeds`),
    xp: FARMING,
  });
});

/** The seed of every new crop is the same little pouch in its own colors. */
const seedsSprite = (name: FieldCrop) => `item.turnip_seeds@${name}`;

const cropItems = CROP_NAMES.flatMap((name) => [
  defineItem({
    id: `item.${name}`,
    name: `item.${name}.name`,
    description: `item.${name}.desc`,
    sprite: `item.${name}`,
    maxStack: 64,
    tags: name === "strawberry" ? tagged("plant", "crop", "berry") : tagged("plant", "crop"),
    hasQuality: true,
    food: FOOD[name],
  }),
  defineItem({
    id: `item.${name}_seeds`,
    name: `item.${name}_seeds.name`,
    description: `item.${name}_seeds.desc`,
    sprite: seedsSprite(name),
    maxStack: 64,
    tags: tagged("plant", "seed"),
    places: `te.crop_${name}`,
  }),
]);

const plant = { hardness: 0, tool: "any", minTier: 0 } as const;

const cropEntities = CROP_NAMES.map((name) =>
  defineTileEntity({
    id: `te.crop_${name}`,
    name: `te.crop_${name}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["farmland"],
    // What it gives depends on how grown it is, so the drops come from the species.
    breakable: { ...plant, drops: { rolls: [] } },
    components: [{ kind: "growable", species: `species.${name}` }],
    // Every sprout looks alike: the first stage is the turnip's.
    sprite: "crop.turnip.stage1",
    looks: {
      stage2: `crop.${name}.stage2`,
      stage3: `crop.${name}.stage3`,
      stage4: `crop.${name}.stage4`,
      thirsty: "te.thirsty_mark",
    },
    tags: tagged("plant", "crop"),
  }),
);

// Fruit trees (5.4, 6.6)

const FRUITS = {
  apple: { season: AUTUMN },
  pear: { season: SUMMER },
  cherry: { season: SPRING },
} as const;
type Fruit = keyof typeof FRUITS;
const FRUIT_NAMES = Object.keys(FRUITS) as Fruit[];

const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

/** The 8 cells around a trunk. */
const ring = [-1, 0, 1].flatMap((dy) =>
  [-1, 0, 1].filter((dx) => dx !== 0 || dy !== 0).map((dx) => ({ dx, dy })),
);
/** The trunk cell and its 4 sides. */
const plus = [
  { dx: 0, dy: 0 },
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

const FRUITWOOD = "block.fruitwood_log";

const fruitStructures = FRUIT_NAMES.map((fruit) =>
  defineStructure({
    id: `structure.${fruit}_tree`,
    cells: [
      { dx: 0, dy: 0, dz: 0, block: FRUITWOOD },
      { dx: 0, dy: 0, dz: 1, block: FRUITWOOD },
      { dx: 0, dy: 0, dz: 2, block: FRUITWOOD },
      ...ring.map((c) => ({ ...c, dz: 2, block: `block.${fruit}_leaves` })),
      ...plus.map((c) => ({ ...c, dz: 3, block: `block.${fruit}_leaves` })),
    ],
  }),
);

const fruitSpecies = FRUIT_NAMES.map((fruit) =>
  defineSpecies({
    id: `species.${fruit}`,
    kind: "tree",
    growSec: farming.fruitTreeDays * farming.growthDaySec,
    retrySec: 60,
    seasons: [FRUITS[fruit].season],
    structure: `structure.${fruit}_tree`,
    xp: { skill: "skill.foraging", amount: 20 },
    tags: tagged("fruit_tree"),
  }),
);

const leavesBase = (fruit: Fruit) => ({
  ...cube,
  hardness: 0.3,
  tool: "any" as const,
  drops: {
    rolls: [
      roll("item.leaves", 1, 1),
      roll("item.twig", 1, 1, 0.25),
      { ...roll(`item.sapling_${fruit}`, 1, 1, 0.05), pity: 20 },
    ],
  },
  xp: { skill: "skill.foraging", amount: 1 },
  // Leaves have holes, so what is behind them shows (D-068).
  cutout: true,
  sways: true,
  tags: tagged("leaves", "fruit_leaves"),
});

const fruitBlocks = [
  defineBlock({
    ...cube,
    id: FRUITWOOD,
    name: "block.fruitwood_log.name",
    hardness: 2,
    tool: "axe",
    drops: one("item.heartwood_log"),
    xp: { skill: "skill.foraging", amount: 6 },
    sprite: FRUITWOOD,
    tags: tagged("log", "wood"),
  }),
  ...FRUIT_NAMES.flatMap((fruit) => [
    defineBlock({
      ...leavesBase(fruit),
      id: `block.${fruit}_leaves`,
      name: `block.${fruit}_leaves.name`,
      sprite: `block.${fruit}_leaves`,
      // Fruit comes in its season, every few days, and waits out the rest of the year (6.6).
      becomes: {
        ripe: {
          block: `block.${fruit}_leaves_fruit`,
          minSec: (farming.fruitEveryDays - 1) * DAY_SEC,
          maxSec: (farming.fruitEveryDays + 1) * DAY_SEC,
          seasons: [FRUITS[fruit].season],
        },
      },
    }),
    defineBlock({
      ...leavesBase(fruit),
      id: `block.${fruit}_leaves_fruit`,
      name: `block.${fruit}_leaves_fruit.name`,
      sprite: `block.${fruit}_leaves_fruit`,
      harvest: {
        loot: { rolls: [roll(`item.${fruit}`, farming.fruitPerPick, farming.fruitPerPick)] },
        becomes: `block.${fruit}_leaves`,
        xp: { skill: "skill.foraging", amount: 3 },
      },
    }),
  ]),
];

const fruitItems = FRUIT_NAMES.flatMap((fruit) => [
  defineItem({
    id: `item.${fruit}`,
    name: `item.${fruit}.name`,
    description: `item.${fruit}.desc`,
    sprite: `item.${fruit}`,
    maxStack: 64,
    tags: fruit === "cherry" ? tagged("plant", "fruit", "berry") : tagged("plant", "fruit"),
    hasQuality: true,
    food: FOOD[fruit],
  }),
  defineItem({
    id: `item.sapling_${fruit}`,
    name: `item.sapling_${fruit}.name`,
    description: `item.sapling_${fruit}.desc`,
    sprite: `item.sapling@${fruit}`,
    maxStack: 64,
    tags: tagged("plant"),
    places: `te.sapling_${fruit}`,
  }),
]);

const fruitEntities = FRUIT_NAMES.map((fruit) =>
  defineTileEntity({
    id: `te.sapling_${fruit}`,
    name: `te.sapling_${fruit}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["soil"],
    breakable: { ...plant, drops: one(`item.sapling_${fruit}`) },
    components: [{ kind: "growable", species: `species.${fruit}` }],
    sprite: `te.sapling.idle@${fruit}`,
    tags: tagged("plant"),
  }),
);

// Mushrooms (5.1, 6.6)

const MUSHROOMS = ["button_cap", "chanterelle", "glowcap", "puffball"] as const;
/** The button cap is drawn; the others are ramp swaps of it. */
const mushroomLook = (base: string, kind: string) =>
  kind === "button_cap" ? base : `${base}@${kind}`;

const mushroomItems = MUSHROOMS.flatMap((kind) => [
  defineItem({
    id: `item.${kind}`,
    name: `item.${kind}.name`,
    description: `item.${kind}.desc`,
    sprite: mushroomLook("item.button_cap", kind),
    maxStack: 64,
    tags: tagged("plant", "mushroom"),
    hasQuality: true,
    food: FOOD[kind],
  }),
  defineItem({
    id: `item.${kind}_spore`,
    name: `item.${kind}_spore.name`,
    description: `item.${kind}_spore.desc`,
    sprite: mushroomLook("item.spore", kind),
    maxStack: 64,
    tags: tagged("spore"),
    use: { kind: "convert", block: "block.heartwood_log", into: `te.mushroom_log_${kind}` },
  }),
]);

const mushroomEntities = MUSHROOMS.map((kind) =>
  defineTileEntity({
    id: `te.mushroom_log_${kind}`,
    name: `te.mushroom_log_${kind}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    // The log comes back, and the spores in it with it.
    breakable: {
      hardness: 2,
      tool: "axe",
      minTier: 0,
      drops: { rolls: [roll("item.heartwood_log", 1, 1), roll(`item.${kind}_spore`, 1, 1)] },
    },
    components: [
      {
        kind: "generator",
        loot: one(`item.${kind}`),
        everySec: farming.mushroomEveryDays * DAY_SEC,
        max: farming.mushroomMax,
        // Mushrooms want shade: a block within 3 layers above.
        covered: 3,
        xp: { skill: "skill.foraging", amount: 3 },
      },
      { kind: "container", slots: 1, filter: ["mushroom"] },
    ],
    sprite: "te.mushroom_log.idle",
    looks: { ready: mushroomLook("te.mushroom_log.ready", kind) },
    tags: tagged("wood"),
  }),
);

// Sprinklers and fertilizer (5.2, 5.3, 6.4)

const SPRINKLERS = { copper: "sides", iron: "square" } as const;

const sprinklerEntities = (["copper", "iron"] as const).map((metal) =>
  defineTileEntity({
    id: `te.sprinkler_${metal}`,
    name: `te.sprinkler_${metal}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "any", minTier: 0, drops: one(`item.sprinkler_${metal}`) },
    components: [{ kind: "sprinkler", area: SPRINKLERS[metal] }],
    sprite: metal === "copper" ? "te.sprinkler.idle" : "te.sprinkler.idle@iron",
    tags: tagged("sprinkler"),
  }),
);

const growingItems = [
  ...(["copper", "iron"] as const).map((metal) =>
    defineItem({
      id: `item.sprinkler_${metal}`,
      name: `item.sprinkler_${metal}.name`,
      description: `item.sprinkler_${metal}.desc`,
      sprite: metal === "copper" ? "item.sprinkler" : "item.sprinkler@iron",
      maxStack: 64,
      tags: tagged("sprinkler"),
      places: `te.sprinkler_${metal}`,
    }),
  ),
  defineItem({
    id: "item.speed_feed",
    name: "item.speed_feed.name",
    description: "item.speed_feed.desc",
    sprite: "item.speed_feed",
    maxStack: 64,
    tags: tagged("fertilizer"),
    use: { kind: "enrich", effect: "speed" },
  }),
  defineItem({
    id: "item.rich_loam",
    name: "item.rich_loam.name",
    description: "item.rich_loam.desc",
    sprite: "item.rich_loam",
    maxStack: 64,
    tags: tagged("fertilizer"),
    use: { kind: "enrich", effect: "loam" },
  }),
];

const input = (item: string, count: number) => ({ ref: { item }, count });

const fieldRecipes = [
  defineRecipe({
    id: "recipe.sprinkler_copper",
    station: "station.workbench",
    inputs: [input("item.copper_ingot", 2), input("item.glass", 1)],
    outputs: [{ item: "item.sprinkler_copper", count: 1 }],
    timeSec: 3,
    requires: AFTER_BLOOM,
  }),
  defineRecipe({
    id: "recipe.sprinkler_iron",
    station: "station.workbench",
    inputs: [input("item.iron_ingot", 2), input("item.sprinkler_copper", 1)],
    outputs: [{ item: "item.sprinkler_iron", count: 1 }],
    timeSec: 3,
    requires: AFTER_BLOOM,
  }),
  defineRecipe({
    id: "recipe.speed_feed",
    station: "station.workbench",
    inputs: [input("item.bone_meal", 2), { ref: { tag: "flower" }, count: 1 }],
    outputs: [{ item: "item.speed_feed", count: 1 }],
    timeSec: 2,
    requires: AFTER_BLOOM,
  }),
  defineRecipe({
    id: "recipe.rich_loam",
    station: "station.workbench",
    inputs: [input("item.dirt", 1), input("item.bone_meal", 2), input("item.tin_nugget", 1)],
    outputs: [{ item: "item.rich_loam", count: 1 }],
    timeSec: 2,
    requires: AFTER_BLOOM,
  }),
];

// A mystery pod can drop a fruit sapling once the world has bloomed (5.4).
const fruitPods = FRUIT_NAMES.map((fruit) =>
  definePodOutcome({
    id: `pod.sapling_${fruit}`,
    name: `pod.sapling_${fruit}.name`,
    weight: 1,
    minBloom: 1,
    effect: { kind: "items", loot: one(`item.sapling_${fruit}`) },
  }),
);

// Mutations (5.4). The looks are ramp swaps, drawn with the client in PR 8.

export const mutations = [
  defineMutation({
    id: "mutation.wet",
    name: "mutation.wet.name",
    chance: 0.08,
    weather: "weather.rain",
    priceMul: 1.2,
    variant: "wet",
  }),
  defineMutation({
    id: "mutation.windstruck",
    name: "mutation.windstruck.name",
    chance: 0.08,
    weather: "weather.windy",
    priceMul: 1.2,
    variant: "windstruck",
  }),
  defineMutation({
    id: "mutation.moonlit",
    name: "mutation.moonlit.name",
    chance: 0.06,
    hours: [20, 2],
    priceMul: 1.5,
    variant: "moonlit",
  }),
  defineMutation({
    id: "mutation.frozen",
    name: "mutation.frozen.name",
    chance: 0.06,
    seasons: [WINTER],
    priceMul: 1.5,
    variant: "frozen",
  }),
  defineMutation({
    id: "mutation.scorched",
    name: "mutation.scorched.name",
    chance: 0.06,
    nearHeat: 2,
    priceMul: 1.5,
    variant: "scorched",
  }),
  defineMutation({
    id: "mutation.giant",
    name: "mutation.giant.name",
    chance: 0.02,
    boosts: [{ when: "speedFeed", factor: 2 }],
    countMul: 2,
    priceMul: 2,
    variant: "giant",
  }),
  defineMutation({
    id: "mutation.golden",
    name: "mutation.golden.name",
    chance: 0.005,
    boosts: [{ when: "stars3", factor: 2 }],
    priceMul: 3,
    variant: "golden",
  }),
  defineMutation({
    id: "mutation.rainbow",
    name: "mutation.rainbow.name",
    chance: 0.001,
    priceMul: 5,
    variant: "rainbow",
  }),
] as const;

export const fieldsSpecies = [...fieldSpecies, ...fruitSpecies] as const;
export const fieldsStructures = fruitStructures;
export const fieldsBlocks = fruitBlocks;
export const fieldsItems = [
  ...cropItems,
  ...fruitItems,
  ...mushroomItems,
  ...growingItems,
] as const;
export const fieldsTileEntities = [
  ...cropEntities,
  ...fruitEntities,
  ...mushroomEntities,
  ...sprinklerEntities,
] as const;
export const fieldsRecipes = fieldRecipes;
export const fieldsPods = fruitPods;
export { CROP_NAMES as FIELD_CROPS, FRUIT_NAMES as FRUITS, MUSHROOMS };
