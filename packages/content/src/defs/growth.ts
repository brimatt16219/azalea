import { defineSpecies, defineStructure } from "../define";

const LOG = "block.heartwood_log";
const LEAVES = "block.heartwood_leaves";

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
    // 3 logs and 13 leaves, measured from the sapling's own cell.
    cells: [
      { dx: 0, dy: 0, dz: 0, block: LOG },
      { dx: 0, dy: 0, dz: 1, block: LOG },
      { dx: 0, dy: 0, dz: 2, block: LOG },
      ...ring.map((c) => ({ ...c, dz: 2, block: LEAVES })),
      ...plus.map((c) => ({ ...c, dz: 3, block: LEAVES })),
    ],
  }),
] as const;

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
    harvest: {
      rolls: [
        { item: "item.turnip", min: 1, max: 1, chance: 1 },
        { item: "item.turnip_seeds", min: 1, max: 2, chance: 1 },
      ],
    },
    unripeDrops: { rolls: [{ item: "item.turnip_seeds", min: 1, max: 1, chance: 1 }] },
    xp: { skill: "skill.farming", amount: 6 },
  }),
] as const;
