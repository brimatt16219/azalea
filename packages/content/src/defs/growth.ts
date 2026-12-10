import { resourceSpecies } from "./resourceCrops";
import { geneticsSpecies } from "./genetics";
import { defineSpecies, defineStructure } from "../define";
import type { FLOWER_TYPES, RARITIES } from "../schema";
import { fieldsSpecies, fieldsStructures } from "./fields";
import { islandSpecies } from "./islandCrops";
import { wildflowerSpecies } from "./florabinding";
import { townStructures } from "./town";

const LOG = "block.heartwood_log";
const LEAVES = "block.heartwood_leaves";

/** The shape every tree grows into: 3 logs and 13 leaves, measured from the sapling's own cell. */
const treeCells = (leaves: string) => [
  { dx: 0, dy: 0, dz: 0, block: LOG },
  { dx: 0, dy: 0, dz: 1, block: LOG },
  { dx: 0, dy: 0, dz: 2, block: LOG },
  ...ring.map((c) => ({ ...c, dz: 2, block: leaves })),
  ...plus.map((c) => ({ ...c, dz: 3, block: leaves })),
];

/**
 * A resource tree (5.4): a Heartwood trunk under leaves of its own, which
 * ripen into a material. It ripens faster with what it likes close by.
 */
function resourceTree<const Name extends string>(name: Name, near: string) {
  return defineSpecies({
    id: `species.${name}`,
    kind: "tree",
    growSec: 600,
    retrySec: 60,
    structure: `structure.${name}_tree`,
    xp: { skill: "skill.foraging", amount: 20 },
    tags: ["resource_tree"],
    likes: { near, within: 3, factor: 1.5 },
  });
}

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

/** v0.1 structures (docs/20-milestone-v0.1-spec.md, 5.4). */
export const structures = [
  defineStructure({
    id: "structure.heartwood_tree",
    cells: treeCells(LEAVES),
  }),
  defineStructure({
    id: "structure.claybark_tree",
    cells: treeCells("block.claybark_leaves"),
  }),
  defineStructure({
    id: "structure.flintthorn_tree",
    cells: treeCells("block.flintthorn_leaves"),
  }),
  defineStructure({
    id: "structure.sandwillow_tree",
    cells: treeCells("block.sandwillow_leaves"),
  }),
  ...fieldsStructures,
  // v0.4 stage C: the community projects and the house kits.
  ...townStructures,
] as const;

const FARMING = { skill: "skill.farming", amount: 6 } as const;
const SPRING = "season.spring";
const SUMMER = "season.summer";
const AUTUMN = "season.autumn";

/** A wildflower (5.4): 5 minutes to bloom, then a flower and, more often than not, seeds. */
function flower<const Name extends string>(
  name: Name,
  type: (typeof FLOWER_TYPES)[number],
  rarity: (typeof RARITIES)[number],
) {
  return defineSpecies({
    id: `species.${name}`,
    kind: "flower",
    type,
    rarity,
    growSec: 300,
    harvest: {
      rolls: [
        { item: `item.${name}`, min: 1, max: 1, chance: 1 },
        { item: `item.${name}_seeds`, min: 1, max: 1, chance: 0.6 },
      ],
    },
    xp: { skill: "skill.farming", amount: 4 },
  });
}

/** v0.1 species. */
export const species = [
  defineSpecies({
    id: "species.heartwood",
    kind: "tree",
    // 4 minutes in v0.1, while a tree is all there is to wait for (D-047).
    growSec: 240,
    retrySec: 60,
    structure: "structure.heartwood_tree",
  }),
  defineSpecies({
    id: "species.turnip",
    kind: "crop",
    stages: 4,
    stageSec: 120,
    needsWater: true,
    seasons: [SPRING, AUTUMN],
    harvest: {
      rolls: [
        { item: "item.turnip", min: 1, max: 1, chance: 1 },
        { item: "item.turnip_seeds", min: 1, max: 2, chance: 1 },
      ],
    },
    unripeDrops: { rolls: [{ item: "item.turnip_seeds", min: 1, max: 1, chance: 1 }] },
    xp: { skill: "skill.farming", amount: 6 },
  }),
  // v0.2 stage D, the garden (docs/23-milestone-v0.2-spec.md, 5.4).
  defineSpecies({
    id: "species.carrot",
    kind: "crop",
    stages: 4,
    stageSec: 150,
    needsWater: true,
    seasons: [SPRING, SUMMER, AUTUMN],
    harvest: {
      rolls: [
        { item: "item.carrot", min: 1, max: 2, chance: 1 },
        { item: "item.carrot_seeds", min: 1, max: 2, chance: 1 },
      ],
    },
    unripeDrops: { rolls: [{ item: "item.carrot_seeds", min: 1, max: 1, chance: 1 }] },
    xp: FARMING,
  }),
  defineSpecies({
    id: "species.potato",
    kind: "crop",
    stages: 4,
    stageSec: 180,
    needsWater: true,
    seasons: [SPRING, AUTUMN],
    // A potato is its own seed.
    harvest: { rolls: [{ item: "item.potato", min: 2, max: 3, chance: 1 }] },
    unripeDrops: { rolls: [{ item: "item.potato", min: 1, max: 1, chance: 1 }] },
    xp: FARMING,
  }),
  defineSpecies({
    id: "species.bean",
    kind: "crop",
    stages: 4,
    stageSec: 120,
    needsWater: true,
    seasons: [SUMMER],
    harvest: {
      rolls: [
        { item: "item.bean", min: 2, max: 3, chance: 1 },
        { item: "item.bean_seeds", min: 1, max: 1, chance: 1 },
      ],
    },
    unripeDrops: { rolls: [{ item: "item.bean_seeds", min: 1, max: 1, chance: 1 }] },
    xp: FARMING,
  }),
  defineSpecies({
    id: "species.flax",
    kind: "crop",
    stages: 3,
    stageSec: 150,
    needsWater: false,
    seasons: [SPRING, SUMMER],
    harvest: {
      rolls: [
        { item: "item.fiber", min: 2, max: 4, chance: 1 },
        { item: "item.flax_seeds", min: 1, max: 2, chance: 1 },
      ],
    },
    unripeDrops: { rolls: [{ item: "item.flax_seeds", min: 1, max: 1, chance: 1 }] },
    xp: { skill: "skill.farming", amount: 5 },
  }),
  // The orchard (5.4). Claybark likes water (a rain barrel counts), flintthorn stone, sandwillow sand.
  resourceTree("claybark", "water"),
  resourceTree("flintthorn", "stone"),
  resourceTree("sandwillow", "sand"),
  flower("daisy", "solar", "common"),
  flower("clover", "grove", "common"),
  flower("bluebell", "tide", "uncommon"),
  flower("poppy", "blaze", "common"),
  flower("marigold", "fairy", "uncommon"),
  flower("buttercup", "solar", "common"),
  // v0.3 stage B, Fields in Season.
  ...fieldsSpecies,
  // v0.5, the islands' crops and flowers (D-191).
  ...islandSpecies,
  ...geneticsSpecies,
  ...resourceSpecies,
  ...wildflowerSpecies,
] as const;
