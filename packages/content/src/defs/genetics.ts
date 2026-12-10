import { balance } from "../balance";
import type { Cross, FLOWER_TYPES, RARITIES } from "../schema";
import { defineItem, defineRecipe, defineSpecies, defineTileEntity } from "../define";

/**
 * Crop genetics (docs/29-milestone-v0.8-spec.md, 5.1, D-276): crop sticks
 * that breed a child between two ripe parents, the Analyzer that reads a
 * seed's genome, and the crops and flowers that come only from a cross of
 * two home ones. Their looks are ramp swaps of the crops they come from.
 */

const { farming } = balance;
const SPRING = "season.spring";
const SUMMER = "season.summer";
const AUTUMN = "season.autumn";
const STAGES = 4;
const FARMING = { skill: "skill.farming", amount: 8 } as const;
const tagged = (...tags: string[]): string[] => tags;
const roll = (item: string, min: number, max: number, chance = 1) => ({ item, min, max, chance });
const AFTER_BUD = { flag: "bud.1" } as const;

interface CrossedCrop {
  seasons: readonly string[];
  days: number;
  regrowDays?: number;
  produce: readonly [number, number];
  seeds: readonly [number, number, number];
  /** The crop drawn under it; its ripe stage, produce and seeds take the look. */
  base: "turnip" | "wheat" | "pepper" | "carrot";
  look: string;
  /** Its own produce sprite when the base's is named differently. */
  food: { group: "veg" | "fruit" | "grain"; flavors: Record<string, number>; heal: number };
  crosses: readonly Cross[];
}

const CROPS = {
  // Turnip x potato: a pale blue radish, crisp as a cold morning.
  sky_radish: {
    seasons: [SPRING, AUTUMN],
    days: 3,
    produce: [1, 2],
    seeds: [1, 2, 1],
    base: "turnip",
    look: "skyradish",
    food: { group: "veg", flavors: { fresh: 2, spicy: 1 }, heal: 12 },
    crosses: [{ a: "species.turnip", b: "species.potato", chance: 0.25 }],
  },
  // Wheat x flax: barley with golden ears, for bread and the brewer.
  amber_barley: {
    seasons: [SUMMER, AUTUMN],
    days: 4,
    produce: [1, 3],
    seeds: [1, 2, 1],
    base: "wheat",
    look: "amberbarley",
    food: { group: "grain", flavors: { earthy: 2, sweet: 1 }, heal: 8 },
    crosses: [{ a: "species.wheat", b: "species.flax", chance: 0.2 }],
  },
  // Tomato x pepper in summer: a round golden pepper, sweet and warm.
  sun_pepper: {
    seasons: [SUMMER],
    days: 5,
    regrowDays: 3,
    produce: [2, 3],
    seeds: [1, 1, 0.5],
    base: "pepper",
    look: "sunpepper",
    food: { group: "veg", flavors: { spicy: 1, sweet: 2 }, heal: 14 },
    crosses: [
      { a: "species.tomato", b: "species.pepper", chance: 0.2, condition: { season: SUMMER } },
    ],
  },
  // Carrot x sugar beet: a carrot as sweet as honey.
  honey_carrot: {
    seasons: [SPRING, AUTUMN],
    days: 4,
    produce: [1, 2],
    seeds: [1, 2, 1],
    base: "carrot",
    look: "honeycarrot",
    food: { group: "veg", flavors: { sweet: 3 }, heal: 14 },
    crosses: [{ a: "species.carrot", b: "species.sugar_beet", chance: 0.2 }],
  },
} as const satisfies Record<string, CrossedCrop>;

type CropName = keyof typeof CROPS;
const CROP_NAMES = Object.keys(CROPS) as CropName[];

interface CrossedFlower {
  type: (typeof FLOWER_TYPES)[number];
  rarity: (typeof RARITIES)[number];
  base: "bluebell" | "poppy";
  look: string;
  crosses: readonly Cross[];
}

const FLOWERS = {
  // Rimebell x moon lily at night: a bell of white lace that frosts the air.
  frostlace: {
    type: "frost",
    rarity: "rare",
    base: "bluebell",
    look: "frostlace",
    crosses: [
      {
        a: "species.rimebell",
        b: "species.moon_lily",
        chance: 0.15,
        condition: { time: "night" },
      },
    ],
  },
  // Poppy x buttercup in spring: a poppy the pink of first light.
  dawn_poppy: {
    type: "solar",
    rarity: "rare",
    base: "poppy",
    look: "dawnpoppy",
    crosses: [
      {
        a: "species.poppy",
        b: "species.buttercup",
        chance: 0.2,
        condition: { season: SPRING },
      },
    ],
  },
} as const satisfies Record<string, CrossedFlower>;

type FlowerName = keyof typeof FLOWERS;
const FLOWER_NAMES = Object.keys(FLOWERS) as FlowerName[];

const cropSpecies = CROP_NAMES.map((name) => {
  const crop: CrossedCrop = CROPS[name];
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
    harvest: {
      rolls: [
        roll(`item.${name}`, min, max),
        roll(`item.${name}_seeds`, seedMin, seedMax, seedChance),
      ],
    },
    unripeDrops: { rolls: [roll(`item.${name}_seeds`, 1, 1)] },
    xp: FARMING,
    crosses: [...crop.crosses],
  });
});

const flowerSpecies = FLOWER_NAMES.map((name) => {
  const flower: CrossedFlower = FLOWERS[name];
  return defineSpecies({
    id: `species.${name}`,
    kind: "flower",
    type: flower.type,
    rarity: flower.rarity,
    growSec: 300,
    harvest: {
      rolls: [roll(`item.${name}`, 1, 1), roll(`item.${name}_seeds`, 1, 1, 0.6)],
    },
    xp: { skill: "skill.farming", amount: 6 },
    crosses: [...flower.crosses],
  });
});

const cropItems = CROP_NAMES.flatMap((name) => {
  const crop: CrossedCrop = CROPS[name];
  return [
    defineItem({
      id: `item.${name}`,
      name: `item.${name}.name`,
      description: `item.${name}.desc`,
      sprite: `item.${crop.base}@${crop.look}`,
      maxStack: 64,
      tags:
        crop.food.group === "grain" ? tagged("plant", "crop", "grain") : tagged("plant", "crop"),
      hasQuality: true,
      food: { ...crop.food, group: crop.food.group === "grain" ? "veg" : crop.food.group },
    }),
    defineItem({
      id: `item.${name}_seeds`,
      name: `item.${name}_seeds.name`,
      description: `item.${name}_seeds.desc`,
      sprite: `item.turnip_seeds@${crop.look}`,
      maxStack: 64,
      tags: tagged("plant", "seed"),
      places: `te.crop_${name}`,
    }),
  ];
});

const flowerItems = FLOWER_NAMES.flatMap((name) => {
  const flower: CrossedFlower = FLOWERS[name];
  return [
    defineItem({
      id: `item.${name}`,
      name: `item.${name}.name`,
      description: `item.${name}.desc`,
      sprite: `item.${flower.base}@${flower.look}`,
      maxStack: 64,
      tags: tagged("plant", "flower"),
      hasQuality: true,
      food: { group: "flower", flavors: { fresh: 1, sweet: 1 }, heal: 6 },
    }),
    defineItem({
      id: `item.${name}_seeds`,
      name: `item.${name}_seeds.name`,
      description: `item.${name}_seeds.desc`,
      sprite: `item.${flower.base}_seeds@${flower.look}`,
      maxStack: 64,
      tags: tagged("plant", "seed"),
      places: `te.flower_${name}`,
    }),
  ];
});

const pieceItems = [
  defineItem({
    id: "item.crop_sticks",
    name: "item.crop_sticks.name",
    description: "item.crop_sticks.desc",
    sprite: "item.crop_sticks",
    maxStack: 64,
    tags: tagged("crop_sticks"),
    places: "te.crop_sticks",
  }),
  defineItem({
    id: "item.analyzer",
    name: "item.analyzer.name",
    description: "item.analyzer.desc",
    sprite: "item.analyzer",
    maxStack: 16,
    tags: tagged("analyzer"),
    places: "te.analyzer",
  }),
];

const plant = { hardness: 0.2, tool: "any", minTier: 0 } as const;

const entities = [
  ...CROP_NAMES.map((name) => {
    const crop: CrossedCrop = CROPS[name];
    return defineTileEntity({
      id: `te.crop_${name}`,
      name: `te.crop_${name}.name`,
      footprint: [1, 1],
      blocksMovement: false,
      placeOn: ["farmland"],
      breakable: { ...plant, drops: { rolls: [] } },
      components: [{ kind: "growable", species: `species.${name}` }],
      sprite: "crop.turnip.stage1",
      looks: {
        stage2: `crop.${crop.base}.stage2`,
        stage3: `crop.${crop.base}.stage3`,
        stage4: `crop.${crop.base}.stage4@${crop.look}`,
        thirsty: "te.thirsty_mark",
      },
      tags: tagged("plant", "crop"),
    });
  }),
  ...FLOWER_NAMES.map((name) => {
    const flower: CrossedFlower = FLOWERS[name];
    return defineTileEntity({
      id: `te.flower_${name}`,
      name: `te.flower_${name}.name`,
      footprint: [1, 1],
      blocksMovement: false,
      placeOn: ["grass", "soil"],
      breakable: { ...plant, drops: { rolls: [roll(`item.${name}_seeds`, 1, 1)] } },
      components: [{ kind: "growable", species: `species.${name}` }],
      sprite: `crop.${flower.base}.sprout`,
      looks: { bloom: `crop.${flower.base}.bloom@${flower.look}` },
      tags: tagged("plant", "decor"),
    });
  }),
  // Two stakes and a cross bar on farmland, waiting for a child between its neighbors.
  defineTileEntity({
    id: "te.crop_sticks",
    name: "te.crop_sticks.name",
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["farmland"],
    breakable: { ...plant, drops: { rolls: [roll("item.crop_sticks", 1, 1)] } },
    components: [],
    sprite: "te.crop_sticks.idle",
    tags: tagged("crop_sticks"),
  }),
  // A copper box with a lens on top that reads the seeds held to it.
  defineTileEntity({
    id: "te.analyzer",
    name: "te.analyzer.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "pickaxe",
      minTier: 0,
      drops: { rolls: [roll("item.analyzer", 1, 1)] },
    },
    components: [],
    sprite: "te.analyzer.idle",
    tags: tagged("analyzer"),
  }),
];

const keepsakes = [
  defineItem({
    id: "item.tender_seedbook",
    name: "item.tender_seedbook.name",
    description: "item.tender_seedbook.desc",
    sprite: "item.chart@seedbook",
    maxStack: 1,
    tags: tagged("keepsake"),
    sellPrice: balance.economy.prices.keepsake,
  }),
];

const recipes = [
  defineRecipe({
    id: "recipe.crop_sticks",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.twig" }, count: 2 },
      { ref: { item: "item.rope" }, count: 1 },
    ],
    outputs: [{ item: "item.crop_sticks", count: 2 }],
    timeSec: 2,
    requires: AFTER_BUD,
  }),
  defineRecipe({
    id: "recipe.analyzer",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.copper_ingot" }, count: 4 },
      { ref: { item: "item.glass" }, count: 2 },
      { ref: { item: "item.glass_lens" }, count: 1 },
    ],
    outputs: [{ item: "item.analyzer", count: 1 }],
    timeSec: 4,
    requires: AFTER_BUD,
  }),
];

export const geneticsSpecies = [...cropSpecies, ...flowerSpecies];
export const geneticsItems = [...cropItems, ...flowerItems, ...pieceItems, ...keepsakes];
export const geneticsEntities = entities;
export const geneticsRecipes = recipes;
