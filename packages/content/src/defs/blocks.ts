import { defineBlock } from "../define";

/** The usual shape of a block: a full cube you can stand on. */
const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

/** How long empty farmland lasts before it settles back into dirt. */
const FARMLAND_IDLE_SEC = 300;

/** v0.1 blocks (docs/20-milestone-v0.1-spec.md, 5.1). */
export const blocks = [
  defineBlock({
    ...cube,
    id: "block.grass",
    name: "block.grass.name",
    hardness: 0.6,
    tool: "shovel",
    drops: one("item.dirt"),
    sprite: "block.grass",
    topVariants: 3,
    tags: ["soil", "grass"],
    becomes: { hoe: "block.farmland" },
    sprouts: "te.tall_grass",
  }),
  defineBlock({
    ...cube,
    id: "block.dirt",
    name: "block.dirt.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.dirt"),
    sprite: "block.dirt",
    tags: ["soil"],
    becomes: { hoe: "block.farmland", spread: "block.grass" },
  }),
  defineBlock({
    ...cube,
    id: "block.farmland",
    name: "block.farmland.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.dirt"),
    sprite: "block.farmland",
    faces: { front: "block.dirt.front" },
    tags: ["farmland"],
    becomes: {
      water: "block.farmland_wet",
      idle: { block: "block.dirt", sec: FARMLAND_IDLE_SEC },
    },
  }),
  defineBlock({
    ...cube,
    id: "block.farmland_wet",
    name: "block.farmland_wet.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.dirt"),
    sprite: "block.farmland_wet",
    faces: { front: "block.dirt.front" },
    tags: ["farmland", "wet"],
    becomes: {
      dry: "block.farmland",
      idle: { block: "block.dirt", sec: FARMLAND_IDLE_SEC },
    },
  }),
  defineBlock({
    ...cube,
    id: "block.heartwood_log",
    name: "block.heartwood_log.name",
    hardness: 2,
    tool: "axe",
    drops: one("item.heartwood_log"),
    xp: { skill: "skill.foraging", amount: 6 },
    sprite: "block.heartwood_log",
    tags: ["log", "wood"],
  }),
  defineBlock({
    ...cube,
    id: "block.heartwood_leaves",
    name: "block.heartwood_leaves.name",
    hardness: 0.3,
    tool: "any",
    drops: {
      rolls: [
        { item: "item.leaves", min: 1, max: 1, chance: 1 },
        { item: "item.twig", min: 1, max: 1, chance: 0.25 },
        // Sure after 10 misses, so every tree gives at least one sapling (D-045).
        { item: "item.sapling", min: 1, max: 1, chance: 0.12, pity: 10 },
      ],
    },
    xp: { skill: "skill.foraging", amount: 1 },
    sprite: "block.heartwood_leaves",
    topVariants: 2,
    tags: ["leaves"],
  }),
  defineBlock({
    ...cube,
    id: "block.heartwood_planks",
    name: "block.heartwood_planks.name",
    hardness: 1.5,
    tool: "axe",
    drops: one("item.heartwood_planks"),
    sprite: "block.heartwood_planks",
    tags: ["wood"],
  }),
  defineBlock({
    ...cube,
    id: "block.plank_slab",
    name: "block.plank_slab.name",
    shape: "slab",
    hardness: 1,
    tool: "axe",
    drops: one("item.plank_slab"),
    sprite: "block.plank_slab",
    tags: ["wood"],
  }),
  defineBlock({
    ...cube,
    id: "block.bedrock_root",
    name: "block.bedrock_root.name",
    hardness: 0,
    tool: "any",
    drops: { rolls: [] },
    unbreakable: true,
    sprite: "block.bedrock_root",
    tags: [],
  }),
] as const;
