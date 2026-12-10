import { balance } from "../balance";
import { defineItem, defineRecipe, defineSpecies, defineTileEntity } from "../define";
import type { FLOWER_TYPES } from "../schema";
import { essenceOf } from "./brewing";

/**
 * Resource crops, the Seed Infuser, the Alchemy Bench, mutation vials and
 * Heirloom Charms (docs/29-milestone-v0.8-spec.md, 5.1 and 5.2, D-283,
 * D-284, D-291). A base seed infused with 8 of a material grows a crop of
 * that material's essence in every season; 8 essences make the material.
 * Nothing here needs Spark or magic (D-289).
 *
 * Every look is a ramp swap of the wheat, the turnip's seed pouch and the
 * dust pile, named after the material (`crop.wheat.stage4@rescopper`).
 */

const { farming } = balance;
const ALL_SEASONS = ["season.spring", "season.summer", "season.autumn", "season.winter"];
const STAGES = 4;
const tagged = (...tags: string[]): string[] => tags;
const roll = (item: string, min: number, max: number, chance = 1) => ({ item, min, max, chance });
const AFTER_BUD = { flag: "bud.1" } as const;
const input = (item: string, count: number) => ({ ref: { item }, count });

interface ResourceCrop {
  tier: 1 | 2 | 3 | 4;
  /** What is infused into the base seed, 8 of it. */
  from: string;
  /** What 8 essences make at the workbench. */
  makes: readonly [item: string, count: number];
}

const RESOURCES = {
  dirt: { tier: 1, from: "item.dirt", makes: ["item.dirt", 16] },
  wood: { tier: 1, from: "item.heartwood_log", makes: ["item.heartwood_log", 16] },
  stone: { tier: 1, from: "item.cobblestone", makes: ["item.cobblestone", 16] },
  copper: { tier: 2, from: "item.copper_ingot", makes: ["item.copper_ingot", 2] },
  tin: { tier: 2, from: "item.tin_ingot", makes: ["item.tin_ingot", 2] },
  clay: { tier: 2, from: "item.clay", makes: ["item.clay", 8] },
  iron: { tier: 3, from: "item.iron_ingot", makes: ["item.iron_ingot", 2] },
  skysilver: { tier: 4, from: "item.skysilver_ingot", makes: ["item.skysilver_ingot", 1] },
} as const satisfies Record<string, ResourceCrop>;

type Resource = keyof typeof RESOURCES;
export const RESOURCE_NAMES = Object.keys(RESOURCES) as Resource[];

/** Days to ripe and to ripen again, by tier (5.2). */
const TIER_DAYS: Record<1 | 2 | 3 | 4, readonly [number, number]> = {
  1: [3, 2],
  2: [5, 3],
  3: [7, 4],
  4: [10, 6],
};

const look = (name: Resource) => `res${name}`;
const seedOf = (name: Resource) => `item.${name}_seeds`;
const essence = (name: Resource) => `item.${name}_essence`;

const species = RESOURCE_NAMES.map((name) => {
  const crop: ResourceCrop = RESOURCES[name];
  const [days, regrow] = TIER_DAYS[crop.tier];
  return defineSpecies({
    id: `species.res_${name}`,
    kind: "crop",
    stages: STAGES,
    stageSec: (days * farming.growthDaySec) / STAGES,
    regrowSec: regrow * farming.growthDaySec,
    needsWater: true,
    seasons: ALL_SEASONS,
    harvest: { rolls: [roll(essence(name), 1, 2)] },
    unripeDrops: { rolls: [roll(seedOf(name), 1, 1)] },
    xp: { skill: "skill.farming", amount: 6 + 4 * crop.tier },
  });
});

const items = [
  // The base seed: a plain seed waiting for a material.
  defineItem({
    id: "item.base_seed",
    name: "item.base_seed.name",
    description: "item.base_seed.desc",
    sprite: "item.turnip_seeds@baseseed",
    maxStack: 64,
    tags: tagged("plant"),
  }),
  ...RESOURCE_NAMES.flatMap((name) => {
    const crop: ResourceCrop = RESOURCES[name];
    return [
      defineItem({
        id: seedOf(name),
        name: `${seedOf(name)}.name`,
        description: `${seedOf(name)}.desc`,
        sprite: `item.turnip_seeds@${look(name)}`,
        maxStack: 64,
        tags: tagged("plant", "seed", "resource_seed"),
        places: `te.crop_res_${name}`,
      }),
      defineItem({
        id: essence(name),
        name: `${essence(name)}.name`,
        description: `${essence(name)}.desc`,
        sprite: `item.dust@${look(name)}`,
        maxStack: 99,
        tags: tagged("resource_essence", `resource_essence_${crop.tier}`),
      }),
    ];
  }),
];

const plant = { hardness: 0.2, tool: "any", minTier: 0 } as const;

const entities = RESOURCE_NAMES.map((name) =>
  defineTileEntity({
    id: `te.crop_res_${name}`,
    name: `te.crop_res_${name}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["farmland"],
    breakable: { ...plant, drops: { rolls: [] } },
    components: [{ kind: "growable", species: `species.res_${name}` }],
    sprite: "crop.turnip.stage1",
    looks: {
      stage2: "crop.wheat.stage2",
      stage3: "crop.wheat.stage3",
      stage4: `crop.wheat.stage4@${look(name)}`,
      thirsty: "te.thirsty_mark",
    },
    tags: tagged("plant", "crop", "resource_crop"),
  }),
);

const recipes = RESOURCE_NAMES.flatMap((name) => {
  const crop: ResourceCrop = RESOURCES[name];
  const lower =
    crop.tier > 1 ? [{ ref: { tag: `resource_essence_${crop.tier - 1}` }, count: 4 }] : [];
  return [
    defineRecipe({
      id: `recipe.infuse_${name}`,
      station: "station.seed_infuser",
      inputs: [input("item.base_seed", 1), input(crop.from, 8), ...lower],
      outputs: [{ item: seedOf(name), count: 1 }],
      timeSec: 4,
      requires: AFTER_BUD,
    }),
    defineRecipe({
      id: `recipe.essence_${name}`,
      station: "station.workbench",
      inputs: [input(essence(name), 8)],
      outputs: [{ item: crop.makes[0], count: crop.makes[1] }],
      timeSec: 2,
      requires: AFTER_BUD,
    }),
  ];
});

// Mutation vials (5.1): one per mutation, made from an essence of its flower type.

type FlowerType = (typeof FLOWER_TYPES)[number];

/** The flower type whose essence makes each mutation's vial. */
export const VIAL_TYPES: Readonly<Record<string, FlowerType>> = {
  "mutation.wet": "tide",
  "mutation.windstruck": "zephyr",
  "mutation.moonlit": "lunar",
  "mutation.frozen": "frost",
  "mutation.scorched": "blaze",
  "mutation.giant": "grove",
  "mutation.golden": "solar",
  "mutation.rainbow": "stellar",
};

const vialName = (mutation: string) => mutation.slice("mutation.".length);

const vialItems = Object.keys(VIAL_TYPES).map((mutation) =>
  defineItem({
    id: `item.vial_${vialName(mutation)}`,
    name: `item.vial_${vialName(mutation)}.name`,
    description: "item.vial.desc",
    sprite: `item.poison_flask@vial${vialName(mutation)}`,
    maxStack: 1,
    tags: tagged("vial"),
    charges: { max: balance.alchemy.vialCharges, emptyItem: "item.bottle" },
    places: `te.vial_${vialName(mutation)}`,
  }),
);

const vialEntities = Object.keys(VIAL_TYPES).map((mutation) =>
  defineTileEntity({
    id: `te.vial_${vialName(mutation)}`,
    name: `item.vial_${vialName(mutation)}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    keepsItem: true,
    breakable: {
      hardness: 0.2,
      tool: "any",
      minTier: 0,
      drops: { rolls: [roll(`item.vial_${vialName(mutation)}`, 1, 1)] },
    },
    components: [],
    sprite: `item.poison_flask@vial${vialName(mutation)}`,
    tags: tagged("vial", mutation),
  }),
);

const vialRecipes = Object.entries(VIAL_TYPES).map(([mutation, type]) =>
  defineRecipe({
    id: `recipe.vial_${vialName(mutation)}`,
    station: "station.alchemy_bench",
    inputs: [input(essenceOf(type), 2), input("item.bottle", 1)],
    outputs: [{ item: `item.vial_${vialName(mutation)}`, count: 1 }],
    timeSec: 3,
    requires: AFTER_BUD,
  }),
);

const pieces = [
  defineItem({
    id: "item.seed_infuser",
    name: "item.seed_infuser.name",
    description: "item.seed_infuser.desc",
    sprite: "te.seed_infuser.idle",
    maxStack: 16,
    tags: tagged(),
    places: "te.seed_infuser",
  }),
  defineItem({
    id: "item.alchemy_bench",
    name: "item.alchemy_bench.name",
    description: "item.alchemy_bench.desc",
    sprite: "te.alchemy_bench.idle",
    maxStack: 16,
    tags: tagged(),
    places: "te.alchemy_bench",
  }),
  defineItem({
    id: "item.heirloom_charm",
    name: "item.heirloom_charm.name",
    description: "item.heirloom_charm.desc",
    sprite: "item.heirloom_charm",
    maxStack: 16,
    tags: tagged("charm"),
    use: { kind: "charm" },
  }),
];

const pieceEntities = [
  defineTileEntity({
    id: "te.seed_infuser",
    name: "te.seed_infuser.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "pickaxe",
      minTier: 0,
      drops: { rolls: [roll("item.seed_infuser", 1, 1)] },
    },
    components: [{ kind: "processor", station: "station.seed_infuser" }],
    sprite: "te.seed_infuser.idle",
    tags: tagged(),
  }),
  defineTileEntity({
    id: "te.alchemy_bench",
    name: "te.alchemy_bench.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "axe",
      minTier: 0,
      drops: { rolls: [roll("item.alchemy_bench", 1, 1)] },
    },
    components: [{ kind: "processor", station: "station.alchemy_bench" }],
    sprite: "te.alchemy_bench.idle",
    tags: tagged("alchemy_bench"),
  }),
];

const pieceRecipes = [
  defineRecipe({
    id: "recipe.heirloom_charm",
    station: "station.alchemy_bench",
    inputs: [
      input(essenceOf("fairy"), 1),
      input(essenceOf("grove"), 1),
      input("item.copper_ingot", 1),
    ],
    outputs: [{ item: "item.heirloom_charm", count: 1 }],
    timeSec: 3,
    requires: AFTER_BUD,
  }),
  defineRecipe({
    id: "recipe.seed_infuser",
    station: "station.workbench",
    inputs: [input("item.cobblestone", 8), input("item.copper_ingot", 2), input("item.dirt", 4)],
    outputs: [{ item: "item.seed_infuser", count: 1 }],
    timeSec: 4,
    requires: AFTER_BUD,
  }),
  defineRecipe({
    id: "recipe.alchemy_bench",
    station: "station.workbench",
    inputs: [input("item.heartwood_planks", 8), input("item.glass", 2), input("item.bottle", 2)],
    outputs: [{ item: "item.alchemy_bench", count: 1 }],
    timeSec: 4,
    requires: AFTER_BUD,
  }),
];

export const resourceSpecies = species;
export const resourceItems = [...items, ...vialItems, ...pieces];
export const resourceEntities = [...entities, ...vialEntities, ...pieceEntities];
export const resourceRecipes = [...recipes, ...vialRecipes, ...pieceRecipes];
