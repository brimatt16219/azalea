import { balance } from "../balance";
import { BEE_SPECIES, WILD_HIVES } from "../bees";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import { essenceOf } from "./brewing";

/**
 * Bees (docs/29-milestone-v0.8-spec.md, 5.3, D-275, D-292): princesses,
 * drones and queens carry their genes as instance data, so one item of each
 * serves every species. Wild hives, the scoop, the bee house, the apiary,
 * frames, combs, honey, wax, flakes and the hand centrifuge.
 *
 * A comb, a hive and a flake are ramp swaps of one drawing each, named after
 * the species or the metal (`item.comb@copper`).
 */

const tagged = (...tags: string[]): string[] => tags;
const roll = (item: string, min: number, max: number, chance = 1) => ({ item, min, max, chance });
const input = (item: string, count: number) => ({ ref: { item }, count });
const AFTER_BUD = { flag: "bud.1" } as const;
const name = (id: string) => id.slice("bee.".length);

/** The four metals a bee's comb carries as flakes, 8 to a nugget. */
export const FLAKE_METALS = ["copper", "tin", "iron", "skysilver"] as const;

const bees = [
  defineItem({
    id: "item.princess",
    name: "item.princess.name",
    description: "item.princess.desc",
    sprite: "item.princess",
    maxStack: 1,
    tags: tagged("bee", "princess"),
  }),
  defineItem({
    id: "item.drone",
    name: "item.drone.name",
    description: "item.drone.desc",
    sprite: "item.drone",
    maxStack: 16,
    tags: tagged("bee", "drone"),
  }),
  defineItem({
    id: "item.queen",
    name: "item.queen.name",
    description: "item.queen.desc",
    sprite: "item.queen",
    maxStack: 1,
    tags: tagged("bee", "queen"),
  }),
];

const combs = BEE_SPECIES.map((species) =>
  defineItem({
    id: `item.comb_${name(species.id)}`,
    name: `item.comb_${name(species.id)}.name`,
    description: "item.comb.desc",
    sprite: species.id === "bee.meadow" ? "item.comb" : `item.comb@${name(species.id)}`,
    maxStack: 64,
    tags: tagged("comb"),
    sellPrice: 12,
  }),
);

const goods = [
  defineItem({
    id: "item.honey",
    name: "item.honey.name",
    description: "item.honey.desc",
    sprite: "item.honey",
    maxStack: 64,
    tags: tagged("sweet", "honey"),
    sellPrice: 20,
    // v0.8 (5.6): honey cooks into cakes, glazes and drinks.
    food: { group: "sweet", flavors: { sweet: 3 }, heal: 6 },
  }),
  defineItem({
    id: "item.beeswax",
    name: "item.beeswax.name",
    description: "item.beeswax.desc",
    sprite: "item.beeswax",
    maxStack: 64,
    tags: tagged("wax"),
    sellPrice: 8,
  }),
  ...FLAKE_METALS.map((metal) =>
    defineItem({
      id: `item.${metal}_flake`,
      name: `item.${metal}_flake.name`,
      description: "item.flake.desc",
      sprite: metal === "copper" ? "item.flake" : `item.flake@${metal}`,
      maxStack: 64,
      tags: tagged("flake"),
      sellPrice: 4,
    }),
  ),
];

/** Frames (5.3): plain, proven and mutation, each with the cycles it lasts as charges. */
export const FRAMES = {
  plain: { cycles: 80 },
  proven: { cycles: 120 },
  mutation: { cycles: 40 },
} as const;

const frames = (Object.keys(FRAMES) as (keyof typeof FRAMES)[]).map((kind) =>
  defineItem({
    id: `item.frame_${kind}`,
    name: `item.frame_${kind}.name`,
    description: `item.frame_${kind}.desc`,
    sprite: kind === "plain" ? "item.frame" : `item.frame@${kind}`,
    maxStack: 1,
    tags: tagged("frame", `frame_${kind}`),
    // A worn frame breaks into its wood.
    charges: { max: FRAMES[kind].cycles, emptyItem: "item.heartwood_planks" },
  }),
);

const tools = [
  defineItem({
    id: "item.bee_scoop",
    name: "item.bee_scoop.name",
    description: "item.bee_scoop.desc",
    sprite: "item.bee_scoop",
    maxStack: 1,
    tags: tagged("scoop"),
  }),
  defineItem({
    id: "item.apiary",
    name: "item.apiary.name",
    description: "item.apiary.desc",
    sprite: "te.apiary.idle",
    maxStack: 16,
    tags: tagged(),
    places: "te.apiary",
  }),
  defineItem({
    id: "item.bee_house",
    name: "item.bee_house.name",
    description: "item.bee_house.desc",
    sprite: "te.apiary.idle@house",
    maxStack: 16,
    tags: tagged(),
    places: "te.bee_house",
  }),
  defineItem({
    id: "item.hand_centrifuge",
    name: "item.hand_centrifuge.name",
    description: "item.hand_centrifuge.desc",
    sprite: "te.hand_centrifuge.idle",
    maxStack: 16,
    tags: tagged(),
    places: "te.hand_centrifuge",
  }),
];

const keepsakes = [
  defineItem({
    id: "item.tender_hive_journal",
    name: "item.tender_hive_journal.name",
    description: "item.tender_hive_journal.desc",
    sprite: "item.chart@hivejournal",
    maxStack: 1,
    tags: tagged("keepsake"),
    sellPrice: balance.economy.prices.keepsake,
  }),
];

export const beeItems = [...bees, ...combs, ...goods, ...frames, ...tools, ...keepsakes];

const wood = { hardness: 1, tool: "axe", minTier: 0 } as const;

const entities = [
  // A wild hive gives its bees only to the scoop (5.3); broken by hand it gives nothing.
  ...Object.keys(WILD_HIVES).map((species) =>
    defineTileEntity({
      id: `te.wild_hive_${name(species)}`,
      name: `te.wild_hive_${name(species)}.name`,
      footprint: [1, 1],
      blocksMovement: true,
      breakable: { hardness: 0.5, tool: "any", minTier: 0, drops: { rolls: [] } },
      components: [],
      sprite: species === "bee.meadow" ? "te.wild_hive.idle" : `te.wild_hive.idle@${name(species)}`,
      tags: tagged("wild_hive", "bee", species),
    }),
  ),
  // An apiary: the princess or queen, a drone, three frames and seven combs.
  defineTileEntity({
    id: "te.apiary",
    name: "te.apiary.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { ...wood, drops: { rolls: [roll("item.apiary", 1, 1)] } },
    components: [{ kind: "container", slots: 12 }],
    sprite: "te.apiary.idle",
    tags: tagged("apiary"),
  }),
  // A bee house: no frames, so two bees and seven combs.
  defineTileEntity({
    id: "te.bee_house",
    name: "te.bee_house.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { ...wood, drops: { rolls: [roll("item.bee_house", 1, 1)] } },
    components: [{ kind: "container", slots: 9 }],
    sprite: "te.apiary.idle@house",
    tags: tagged("apiary", "bee_house"),
  }),
  defineTileEntity({
    id: "te.hand_centrifuge",
    name: "te.hand_centrifuge.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "pickaxe",
      minTier: 0,
      drops: { rolls: [roll("item.hand_centrifuge", 1, 1)] },
    },
    components: [{ kind: "processor", station: "station.hand_centrifuge" }],
    sprite: "te.hand_centrifuge.idle",
    tags: tagged(),
  }),
];

export const beeEntities = entities;

const spins = BEE_SPECIES.map((species) =>
  defineRecipe({
    id: `recipe.spin_${name(species.id)}`,
    station: "station.hand_centrifuge",
    inputs: [input(`item.comb_${name(species.id)}`, 1)],
    outputs: [
      { item: "item.honey", count: species.honey ?? 1 },
      { item: "item.beeswax", count: 1 },
      ...(species.product ? [{ item: species.product, count: 1 }] : []),
    ],
    timeSec: 4,
  }),
);

export const beeRecipes = [
  ...spins,
  ...FLAKE_METALS.map((metal) =>
    defineRecipe({
      id: `recipe.${metal}_flakes`,
      station: "station.workbench",
      inputs: [input(`item.${metal}_flake`, 8)],
      // A piece of ore, so iron and skysilver still go through the Foundry (D-292).
      outputs: [{ item: `item.${metal}_piece`, count: 1 }],
      timeSec: 1,
    }),
  ),
  defineRecipe({
    id: "recipe.bee_scoop",
    station: "station.workbench",
    inputs: [input("item.twig", 2), input("item.rope", 1), input("item.linen", 1)],
    outputs: [{ item: "item.bee_scoop", count: 1 }],
    timeSec: 2,
    requires: AFTER_BUD,
  }),
  defineRecipe({
    id: "recipe.bee_house",
    station: "station.workbench",
    inputs: [input("item.heartwood_planks", 6), input("item.linen", 1)],
    outputs: [{ item: "item.bee_house", count: 1 }],
    timeSec: 3,
    requires: AFTER_BUD,
  }),
  defineRecipe({
    id: "recipe.apiary",
    station: "station.workbench",
    inputs: [
      input("item.heartwood_planks", 8),
      input("item.copper_ingot", 2),
      input("item.beeswax", 4),
    ],
    outputs: [{ item: "item.apiary", count: 1 }],
    timeSec: 4,
  }),
  defineRecipe({
    id: "recipe.hand_centrifuge",
    station: "station.workbench",
    inputs: [input("item.heartwood_planks", 4), input("item.copper_ingot", 3)],
    outputs: [{ item: "item.hand_centrifuge", count: 1 }],
    timeSec: 4,
    requires: AFTER_BUD,
  }),
  defineRecipe({
    id: "recipe.frame_plain",
    station: "station.workbench",
    inputs: [input("item.heartwood_planks", 2), input("item.beeswax", 1)],
    outputs: [{ item: "item.frame_plain", count: 1 }],
    timeSec: 2,
  }),
  defineRecipe({
    id: "recipe.frame_proven",
    station: "station.workbench",
    inputs: [input("item.frame_plain", 1), input("item.beeswax", 2), input("item.honey", 2)],
    outputs: [{ item: "item.frame_proven", count: 1 }],
    timeSec: 2,
  }),
  defineRecipe({
    id: "recipe.frame_mutation",
    station: "station.workbench",
    inputs: [input("item.frame_plain", 1), input(essenceOf("fairy"), 2)],
    outputs: [{ item: "item.frame_mutation", count: 1 }],
    timeSec: 2,
  }),
  defineRecipe({
    id: "recipe.wax_candles",
    station: "station.workbench",
    inputs: [input("item.beeswax", 2), input("item.linen", 1)],
    outputs: [{ item: "item.candle", count: 3 }],
    timeSec: 2,
  }),
];
