import { balance } from "../balance";
import type { Cross, FLOWER_TYPES, RARITIES } from "../schema";
import { defineItem, defineSpecies, defineTileEntity } from "../define";

/**
 * The islands' crops and flowers (v0.5, 5.6 and 5.11, D-191): found on the
 * biome islands, grown at home in their season, and a quarter faster while
 * home (or the island they grow on) lies in their own region. Mushroom
 * Hollow's glowcap and puffball are the mushroom logs of v0.3; the date palm
 * is a tree and comes with the islands' woods.
 *
 * Every look is a ramp swap of a crop or flower already drawn, named after
 * the plant (`crop.pepper.stage4@cactuspear`), as the Rootcellar's are (D-138).
 */

const { farming } = balance;
const SPRING = "season.spring";
const SUMMER = "season.summer";
const AUTUMN = "season.autumn";
const WINTER = "season.winter";
const STAGES = 4;
const FARMING = { skill: "skill.farming", amount: 6 } as const;
const tagged = (...tags: string[]): string[] => tags;
const roll = (item: string, min: number, max: number, chance = 1) => ({ item, min, max, chance });

interface IslandCrop {
  region: string;
  seasons: readonly string[];
  days: number;
  regrowDays?: number;
  produce: readonly [number, number];
  seeds: readonly [number, number, number];
  /** The crop drawn under it, and the look its ripe stage and its produce take. */
  base: "pepper" | "pumpkin" | "bean" | "strawberry";
  look: string;
  /** Drawn for itself (v0.9 row 6e): its produce, seeds and ripe stage are its own sprites. */
  drawn?: true;
  food: { group: "veg" | "fruit"; flavors: Record<string, number>; heal: number };
  /** Home crops it is also bred from (v0.8, 5.1). */
  crosses?: readonly Cross[];
}

const CROPS = {
  // Dune Atoll's cactus pear: a prickly bush with pink fruit, picked again and again.
  cactus_pear: {
    region: "region.trade_winds",
    seasons: [SUMMER, AUTUMN],
    days: 6,
    regrowDays: 3,
    produce: [2, 3],
    seeds: [1, 1, 0.5],
    base: "pepper",
    look: "cactuspear",
    crosses: [
      { a: "species.pepper", b: "species.strawberry", chance: 0.15, condition: { season: SUMMER } },
    ],
    food: { group: "fruit", flavors: { sweet: 2, fresh: 1 }, heal: 14 },
  },
  // The Ruins' ivy melon: a big green melon on a creeping vine.
  ivy_melon: {
    region: "region.trade_winds",
    seasons: [SUMMER],
    days: 8,
    produce: [1, 1],
    seeds: [1, 2, 1],
    base: "pumpkin",
    look: "ivymelon",
    food: { group: "fruit", flavors: { sweet: 2, fresh: 2 }, heal: 30 },
  },
  // Frost Spire's snow pea: pale pods that like the cold.
  snow_pea: {
    region: "region.shallows",
    seasons: [WINTER, SPRING],
    days: 4,
    regrowDays: 2,
    produce: [2, 4],
    seeds: [1, 1, 0.5],
    base: "bean",
    look: "snowpea",
    crosses: [
      { a: "species.bean", b: "species.onion", chance: 0.15, condition: { season: WINTER } },
    ],
    food: { group: "veg", flavors: { fresh: 2, sweet: 1 }, heal: 10 },
  },
  // Frost Spire's frost berry: blue berries with a rime of white.
  frost_berry: {
    region: "region.shallows",
    seasons: [WINTER],
    days: 6,
    regrowDays: 4,
    produce: [2, 4],
    seeds: [1, 1, 0.5],
    base: "strawberry",
    look: "frostberry",
    food: { group: "fruit", flavors: { sweet: 1, fresh: 2 }, heal: 12 },
  },
  // Ember Crag's fire pepper: a pepper so hot it glows a little.
  fire_pepper: {
    region: "region.storm_belt",
    seasons: [SUMMER, AUTUMN],
    days: 6,
    regrowDays: 3,
    produce: [2, 3],
    seeds: [1, 1, 0.5],
    base: "pepper",
    look: "firepepper",
    food: { group: "veg", flavors: { spicy: 3 }, heal: 12 },
  },
  // The Silent Foundry's lamp pear (5.8): a pear that glows faintly at dusk.
  lamp_pear: {
    region: "region.home_skies",
    seasons: [SUMMER, AUTUMN],
    days: 7,
    regrowDays: 3,
    produce: [1, 2],
    seeds: [1, 1, 0.5],
    base: "strawberry",
    look: "lamppear",
    food: { group: "fruit", flavors: { sweet: 2, fresh: 1 }, heal: 16 },
  },
  // Its cog bean: a bean with ridged pods, round as a gear.
  cog_bean: {
    region: "region.home_skies",
    seasons: [SPRING, SUMMER],
    days: 4,
    regrowDays: 2,
    produce: [2, 4],
    seeds: [1, 1, 0.5],
    base: "bean",
    look: "cogbean",
    food: { group: "veg", flavors: { savory: 2 }, heal: 10 },
  },
  // Wisteria Reach's ink berry (v0.7, 5.9): dark berries that stain the fingers blue.
  ink_berry: {
    region: "region.home_skies",
    seasons: [SUMMER, AUTUMN],
    days: 6,
    regrowDays: 3,
    produce: [2, 3],
    seeds: [1, 1, 0.5],
    base: "strawberry",
    look: "inkberry",
    drawn: true,
    food: { group: "fruit", flavors: { sweet: 2, earthy: 1 }, heal: 14 },
  },
  // Its prism pea: pods that catch the light in every color.
  prism_pea: {
    region: "region.home_skies",
    seasons: [SPRING, SUMMER],
    days: 4,
    regrowDays: 2,
    produce: [2, 4],
    seeds: [1, 1, 0.5],
    base: "bean",
    look: "prismpea",
    drawn: true,
    food: { group: "veg", flavors: { fresh: 2, sweet: 1 }, heal: 10 },
  },
  // The Overgrown Ark's five (v0.8, 5.15): the Tender's kitchen garden, gone wild on deck.
  sky_rice: {
    region: "region.home_skies",
    seasons: [SPRING, SUMMER],
    days: 5,
    produce: [2, 4],
    seeds: [1, 2, 1],
    base: "bean",
    look: "skyrice",
    drawn: true,
    food: { group: "veg", flavors: { savory: 1, fresh: 1 }, heal: 10 },
  },
  tea_leaf: {
    region: "region.home_skies",
    seasons: [SPRING, SUMMER, AUTUMN],
    days: 4,
    regrowDays: 2,
    produce: [2, 3],
    seeds: [1, 1, 0.5],
    base: "bean",
    look: "tealeaf",
    drawn: true,
    food: { group: "veg", flavors: { fresh: 2 }, heal: 6 },
  },
  cocoa: {
    region: "region.home_skies",
    seasons: [SUMMER],
    days: 7,
    regrowDays: 3,
    produce: [1, 3],
    seeds: [1, 1, 0.5],
    base: "pepper",
    look: "cocoa",
    drawn: true,
    food: { group: "fruit", flavors: { sweet: 2, earthy: 1 }, heal: 12 },
  },
  vanilla: {
    region: "region.home_skies",
    seasons: [SUMMER, AUTUMN],
    days: 8,
    regrowDays: 4,
    produce: [1, 2],
    seeds: [1, 1, 0.5],
    base: "bean",
    look: "vanilla",
    drawn: true,
    food: { group: "veg", flavors: { sweet: 2 }, heal: 8 },
  },
  olive: {
    region: "region.home_skies",
    seasons: [SUMMER, AUTUMN],
    days: 7,
    regrowDays: 3,
    produce: [2, 4],
    seeds: [1, 1, 0.5],
    base: "strawberry",
    look: "olive",
    drawn: true,
    food: { group: "fruit", flavors: { savory: 2, fresh: 1 }, heal: 10 },
  },
} as const satisfies Record<string, IslandCrop>;

type CropName = keyof typeof CROPS;
const CROP_NAMES = Object.keys(CROPS) as CropName[];

interface IslandFlower {
  region: string;
  type: (typeof FLOWER_TYPES)[number];
  rarity: (typeof RARITIES)[number];
  base: "daisy" | "bluebell" | "poppy";
  look: string;
  /** Drawn for itself (v0.9 row 6e): its item, seeds and bloom are its own sprites. */
  drawn?: true;
  /** Home flowers it is also bred from (v0.8, 5.1). */
  crosses?: readonly Cross[];
}

const FLOWERS = {
  moon_lily: {
    region: "region.home_skies",
    type: "lunar",
    rarity: "uncommon",
    base: "bluebell",
    look: "moonlily",
    crosses: [
      { a: "species.bluebell", b: "species.daisy", chance: 0.15, condition: { time: "night" } },
    ],
  },
  sun_daisy: {
    region: "region.trade_winds",
    type: "solar",
    rarity: "uncommon",
    base: "daisy",
    look: "sundaisy",
    crosses: [
      { a: "species.daisy", b: "species.buttercup", chance: 0.15, condition: { season: SUMMER } },
    ],
  },
  temple_rose: {
    region: "region.trade_winds",
    type: "arcane",
    rarity: "uncommon",
    base: "poppy",
    look: "templerose",
  },
  // Starwatch's starflower (v0.9, 5.8): it opens by night, star-white.
  starflower: {
    region: "region.home_skies",
    type: "stellar",
    rarity: "uncommon",
    base: "daisy",
    look: "starflower",
    crosses: [
      { a: "species.daisy", b: "species.moon_lily", chance: 0.1, condition: { time: "night" } },
    ],
  },
  star_edelweiss: {
    region: "region.shallows",
    type: "stellar",
    rarity: "rare",
    base: "daisy",
    look: "edelweiss",
  },
  // Ember Crag's ember bloom: a poppy that keeps a little of the crag's fire.
  ember_bloom: {
    region: "region.storm_belt",
    type: "blaze",
    rarity: "rare",
    base: "poppy",
    look: "emberbloom",
  },
  // The Silent Foundry's soldering lily (5.8): a silver lily that grows in the old chimneys.
  soldering_lily: {
    region: "region.home_skies",
    type: "arcane",
    rarity: "uncommon",
    base: "bluebell",
    look: "solderlily",
  },
  // Wisteria Reach's three (v0.7, 5.9): a moonbell, a shadowcap and an arcanum.
  moonbell: {
    region: "region.home_skies",
    type: "stellar",
    rarity: "uncommon",
    base: "bluebell",
    look: "moonbell",
    drawn: true,
  },
  shadowcap: {
    region: "region.home_skies",
    type: "shadow",
    rarity: "uncommon",
    base: "poppy",
    look: "shadowcap",
    drawn: true,
  },
  arcanum: {
    region: "region.home_skies",
    type: "arcane",
    rarity: "rare",
    base: "daisy",
    look: "arcanum",
    drawn: true,
  },
} as const satisfies Record<string, IslandFlower>;

type FlowerName = keyof typeof FLOWERS;
const FLOWER_NAMES = Object.keys(FLOWERS) as FlowerName[];

/** Every island crop's and flower's seeds, for the islands' chests and the caravan. */
export const ISLAND_SEEDS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  ["region.home_skies", "region.trade_winds", "region.shallows", "region.storm_belt"].map(
    (region) => [
      region,
      [
        ...CROP_NAMES.filter((name) => CROPS[name].region === region),
        ...FLOWER_NAMES.filter((name) => FLOWERS[name].region === region),
      ].map((name) => `item.${name}_seeds`),
    ],
  ),
);

const cropSpecies = CROP_NAMES.map((name) => {
  const crop: IslandCrop = CROPS[name];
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
    region: crop.region,
    ...(crop.crosses ? { crosses: [...crop.crosses] } : {}),
  });
});

const flowerSpecies = FLOWER_NAMES.map((name) => {
  const flower: IslandFlower = FLOWERS[name];
  return defineSpecies({
    id: `species.${name}`,
    kind: "flower",
    type: flower.type,
    rarity: flower.rarity,
    growSec: 300,
    harvest: {
      rolls: [roll(`item.${name}`, 1, 1), roll(`item.${name}_seeds`, 1, 1, 0.6)],
    },
    xp: { skill: "skill.farming", amount: 5 },
    region: flower.region,
    ...(flower.crosses ? { crosses: [...flower.crosses] } : {}),
  });
});

const items = [
  ...CROP_NAMES.flatMap((name) => {
    const crop: IslandCrop = CROPS[name];
    return [
      defineItem({
        id: `item.${name}`,
        name: `item.${name}.name`,
        description: `item.${name}.desc`,
        sprite: crop.drawn ? `item.${name}` : `item.${crop.base}@${crop.look}`,
        maxStack: 64,
        tags:
          crop.food.group === "fruit" ? tagged("plant", "crop", "fruit") : tagged("plant", "crop"),
        hasQuality: true,
        food: crop.food,
      }),
      defineItem({
        id: `item.${name}_seeds`,
        name: `item.${name}_seeds.name`,
        description: `item.${name}_seeds.desc`,
        sprite: crop.drawn ? `item.${name}_seeds` : `item.turnip_seeds@${crop.look}`,
        maxStack: 64,
        tags: tagged("plant", "seed"),
        places: `te.crop_${name}`,
      }),
    ];
  }),
  ...FLOWER_NAMES.flatMap((name) => {
    const flower: IslandFlower = FLOWERS[name];
    return [
      defineItem({
        id: `item.${name}`,
        name: `item.${name}.name`,
        description: `item.${name}.desc`,
        sprite: flower.drawn ? `item.${name}` : `item.${flower.base}@${flower.look}`,
        maxStack: 64,
        tags: tagged("plant", "flower"),
        hasQuality: true,
        food: { group: "flower", flavors: { fresh: 1, sweet: 1 }, heal: 6 },
      }),
      defineItem({
        id: `item.${name}_seeds`,
        name: `item.${name}_seeds.name`,
        description: `item.${name}_seeds.desc`,
        sprite: flower.drawn ? `item.${name}_seeds` : `item.${flower.base}_seeds@${flower.look}`,
        maxStack: 64,
        tags: tagged("plant", "seed"),
        places: `te.flower_${name}`,
      }),
    ];
  }),
];

const plant = { hardness: 0.2, tool: "any", minTier: 0 } as const;

const entities = [
  ...CROP_NAMES.map((name) => {
    const crop: IslandCrop = CROPS[name];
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
        stage4: crop.drawn ? `crop.${name}.stage4` : `crop.${crop.base}.stage4@${crop.look}`,
        thirsty: "te.thirsty_mark",
      },
      tags: tagged("plant", "crop"),
    });
  }),
  ...FLOWER_NAMES.map((name) => {
    const flower: IslandFlower = FLOWERS[name];
    return defineTileEntity({
      id: `te.flower_${name}`,
      name: `te.flower_${name}.name`,
      footprint: [1, 1],
      blocksMovement: false,
      placeOn: ["grass", "soil"],
      breakable: { ...plant, drops: { rolls: [roll(`item.${name}_seeds`, 1, 1)] } },
      components: [{ kind: "growable", species: `species.${name}` }],
      sprite: `crop.${flower.base}.sprout`,
      looks: {
        bloom: flower.drawn ? `crop.${name}.bloom` : `crop.${flower.base}.bloom@${flower.look}`,
      },
      tags: tagged("plant", "decor"),
    });
  }),
];

export const islandSpecies = [...cropSpecies, ...flowerSpecies];
export const islandCropItems = items;
export const islandCropEntities = entities;
